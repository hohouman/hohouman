import * as cheerio from 'cheerio';

/** 出版方中需要排除的非出版社字段 */
const BOOK_INVALID_PUBLISHER = ['出品方', '原作名', 'ISBN', '统一书号', '定价', '页数', '装帧'];

const extractText = ($, selector) => $(selector).first().text().trim() || '';

/** 在 label 之后的文本节点里取值，支持清洗回调 */
function textAfterLabel($, labelEl, cleaner = (t) => t) {
  let node = labelEl.next;
  while (node) {
    if (node.type === 'text') {
      const text = cleaner(node.data);
      if (text) return text;
    }
    node = node.next;
  }
  return '';
}

/** 读取 label 后的值：优先取紧邻的 <a>，否则取后续文本节点 */
function valueAfterLabel($, labelEl, cleaner = (t) => t) {
  const next = $(labelEl).next();
  if (next.is('a')) return next.text().trim();
  return textAfterLabel($, labelEl, (s) => cleaner(s.trim().replace(/^[:：]\s*/, '')));
}

function extractTitle($) {
  return extractText($, 'h1 span[property="v:itemreviewed"]') || extractText($, 'h1');
}

function extractCoverUrl($) {
  const coverSelectors = [
    '#mainpic img',
    '#mainpic a img',
    'a.nbg img',
    '.nbg img',
    'img[alt*="封面"]',
    'img[src*="doubanio.com"]',
    'img[src*="douban.com"]',
    '#s-lnk-img img',
    '#sync-adaptor-cover img',
  ];
  let coverUrl = '';
  for (const selector of coverSelectors) {
    const img = $(selector).first();
    if (!img.length) continue;
    const src = img.attr('src') || img.attr('data-lazy') || img.attr('data-src');
    if (src && !src.includes('default')) {
      coverUrl = src;
      break;
    }
  }
  if (!coverUrl || coverUrl.includes('default')) {
    const href = $('#mainpic a').first().attr('href');
    if (href) coverUrl = href;
  }
  if (!coverUrl || coverUrl.includes('default')) {
    const ld = $('script[type="application/ld+json"]').first().text();
    try {
      const json = JSON.parse(ld);
      if (json.image) coverUrl = json.image;
    } catch {
      /* 忽略非法 JSON-LD */
    }
  }
  if (coverUrl) {
    try {
      const { hostname } = new URL(coverUrl);
      if (/(^|\.)douban(io)?\.com$/.test(hostname)) {
        coverUrl = coverUrl.replace(/\?.*$/, '').replace(/^http:/, 'https:');
      }
    } catch {
      /* 忽略非法 URL */
    }
  }
  return coverUrl;
}

function extractMovie($) {
  return {
    releaseDate: extractText($, '[property="v:initialReleaseDate"]'),
    director: $('[rel="v:directedBy"]')
      .toArray()
      .map((el) => $(el).text().trim())
      .filter(Boolean),
    actors: $('[rel="v:starring"]')
      .toArray()
      .map((el) => $(el).text().trim())
      .filter(Boolean),
  };
}

function extractBook($) {
  let releaseDate = '';
  const author = [];
  const publisher = [];

  for (const labelEl of $('#info span.pl').toArray()) {
    const text = $(labelEl).text().trim();

    if (text.includes('出版年')) {
      const m = textAfterLabel($, labelEl).match(/(\d{4}(-\d{1,2}(-\d{1,2})?)?)/);
      if (m) releaseDate = m[0];
    } else if (text === '作者' || text === '作者:') {
      const value = valueAfterLabel($, labelEl);
      if (value) author.push(value);
    } else if (text === '出版社' || text === '出版社:') {
      const value = valueAfterLabel($, labelEl, (s) => s.replace(/\s+/g, ' '));
      if (value && !BOOK_INVALID_PUBLISHER.some((k) => value.includes(k))) publisher.push(value);
    } else if (text === '出品方' || text === '出品方:') {
      const value = valueAfterLabel($, labelEl);
      if (value && !publisher.includes(value)) publisher.push(value);
    }
  }
  return { releaseDate, author, publisher };
}

function extractAlbum($) {
  let releaseDate = '';
  const artist = [];
  const publisher = [];

  for (const spanEl of $('#info span.pl').toArray()) {
    const span = $(spanEl);
    const text = span.text().trim();

    if (text.includes('发行时间')) {
      const raw = textAfterLabel($, spanEl, (t) => t.replace(/\u00a0/g, ' '));
      const m = raw.match(/(\d{4}-\d{2}-\d{2}|\d{4}-\d{2}|\d{4})/);
      if (m) releaseDate = m[0];
    } else if (text.includes('表演者')) {
      artist.push(
        ...span
          .parent()
          .find('a')
          .toArray()
          .map((a) => $(a).text().trim())
          .filter(Boolean),
      );
    } else if (text.includes('出版者')) {
      const t = textAfterLabel($, spanEl, (s) => s.replace(/\u00a0/g, ' ').trim());
      if (t && !t.includes('<') && !t.includes('\n')) publisher.push(t);
    }
  }
  return { releaseDate, artist, publisher };
}

function extractDescription($, type) {
  let desc = '';
  if (type === 'movie') {
    desc =
      extractText($, '[property="v:summary"]') ||
      extractText($, '#link-report-intra') ||
      extractText($, '.related-info .indent');
    if (!desc) {
      const h2 = $('h2').toArray().find((el) => $(el).text().includes('剧情简介'));
      if (h2) {
        const parent = $(h2).closest('.related-info, .indent');
        if (parent.length) desc = parent.text().trim();
      }
    }
  } else if (type === 'book') {
    const intro = $('.intro, #link-report .intro, .indent .intro').first();
    if (intro.length) {
      const paragraphs = intro.find('p').toArray().map((p) => $(p).text().trim());
      desc = paragraphs.length ? paragraphs.join('\n\n') : intro.text().trim();
    } else {
      desc = extractText($, '.related-info .all.hidden, .summary .all.hidden');
    }
  } else if (type === 'album') {
    desc = extractText($, '[property="v:summary"]') || extractText($, '.related-info');
  }

  if (desc) {
    desc = desc.replace(/\s+/g, ' ').trim();
    if (desc.length > 500) desc = desc.slice(0, 500) + '...';
  }
  return desc;
}

/**
 * 从豆瓣页面 HTML 解析电影/书籍/专辑数据（纯函数，不依赖浏览器环境）。
 * @param {string} html
 * @param {'movie'|'book'|'album'} type
 */
export function parseDoubanHtml(html, type) {
  const $ = cheerio.load(html);
  const fields = type === 'movie' ? extractMovie($) : type === 'book' ? extractBook($) : extractAlbum($);

  // 备用：正则兜底提取书籍出版社
  let publisher = fields.publisher;
  if (type === 'book' && (!publisher || publisher.length === 0)) {
    const match =
      html.match(/<span\s+class="pl">出版社:<\/span>\s*([^<\n]+)/) ||
      html.match(/出版社[:：]\s*([^<\n]+)/);
    if (match?.[1]?.trim()) publisher = [match[1].trim()];
  }

  return {
    title: extractTitle($),
    coverUrl: extractCoverUrl($),
    ...fields,
    ...(publisher ? { publisher } : {}),
    description: extractDescription($, type),
  };
}
