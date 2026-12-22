import { delay } from '../util.js';
import { USER_AGENT } from '../constants.js';
import { parseDoubanHtml } from './douban-parse.js';

/**
 * 解决豆瓣的 SHA-512 工作量证明挑战（若存在）。
 * @returns {Promise<boolean>} 是否可继续（无挑战或已解决）
 */
async function solveChallenge(page) {
  try {
    if (!(await page.$('#sec'))) return true; // 无挑战

    console.log('检测到豆瓣反爬挑战，正在解算...');
    const solved = await page.evaluate(async () => {
      const sha512 = (str) =>
        crypto.subtle
          .digest('SHA-512', new TextEncoder().encode(str).buffer)
          .then((buf) =>
            Array.from(new Uint8Array(buf))
              .map((c) => c.toString(16).padStart(2, '0'))
              .join(''),
          );

      const process = async (data, difficulty = 4) => {
        const target = '0'.repeat(difficulty);
        let nonce = 0;
        let hash;
        do {
          nonce += 1;
          hash = await sha512(data + nonce);
        } while (hash.slice(0, difficulty) !== target);
        return nonce;
      };

      const cha = document.querySelector('#cha').value;
      document.querySelector('#sol').value = await process(cha);
      return true;
    });

    if (!solved) return false;

    await page.evaluate(() => document.querySelector('#sec').requestSubmit());
    await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: 30000 });
    console.log('✓ 挑战已解决');
    return true;
  } catch (error) {
    console.error(`解决豆瓣挑战失败: ${error.message}`);
    return false;
  }
}

/**
 * 从豆瓣抓取电影/书籍/专辑数据。复用外部传入的 browser 实例。
 * @param {import('puppeteer').Browser} browser
 * @param {string} doubanId
 * @param {'movie'|'book'|'album'} type
 * @param {string} [url] 原始链接（优先作为抓取地址，缺省时按类型回退拼装）
 * @returns {Promise<object|null>}
 */
export async function getDoubanData(browser, doubanId, type, url) {
  const page = await browser.newPage();
  try {
    await page.setUserAgent(USER_AGENT);
    await page.setViewport({ width: 1920, height: 1080 });
    await page.setExtraHTTPHeaders({
      'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
      'Upgrade-Insecure-Requests': '1',
      'Cache-Control': 'max-age=0',
    });
    await page.setCookie({ name: 'll', value: '1082896593', domain: '.douban.com', path: '/' });

    const host = type === 'album' ? 'music' : type;
    const pageUrl = url || `https://${host}.douban.com/subject/${doubanId}/`;

    await delay(Math.random() * 2000 + 1000);
    await page.goto(pageUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });

    if (!(await solveChallenge(page))) {
      console.error('无法解决豆瓣挑战');
      return null;
    }

    await page
      .waitForSelector('#content', { timeout: 10000 })
      .catch(() => console.log('页面加载超时，仍尝试提取'));

    const pageTitle = await page.title();
    if (pageTitle.includes('访问太频繁') || pageTitle.includes('验证码')) {
      console.error(`豆瓣反爬检测: ${pageTitle}`);
      return null;
    }

    const data = parseDoubanHtml(await page.content(), type);
    if (!data.title) return null;

    // 只填充当前类型的领域字段，避免生成数据里塞满无关的 [] 占位
    const domainFields = {
      movie: { director: data.director || [] },
      book: { author: data.author || [], publisher: data.publisher || [] },
      album: { artist: data.artist || [], publisher: data.publisher || [] },
    }[type] || {};

    return {
      id: doubanId,
      title: data.title,
      ...domainFields,
      releaseDate: data.releaseDate,
      description: data.description,
      coverUrl: data.coverUrl,
      type,
      platform: 'douban',
      url: url || pageUrl,
    };
  } catch (error) {
    console.error(`获取豆瓣${type}数据失败 ${doubanId}: ${error.message}`);
    return null;
  } finally {
    await page.close().catch(() => {});
  }
}
