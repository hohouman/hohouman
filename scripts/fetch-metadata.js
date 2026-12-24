import fs from 'fs/promises';
import path from 'path';
import puppeteer from 'puppeteer';

import { CONFIG_DIR, GENERATED_DIR, ensureDirs, listConfigFiles } from './lib/paths.js';
import { delay } from './lib/util.js';
import { parseUrl } from './lib/url.js';
import { shouldRefreshItem, needsImageOnlyRetry } from './lib/refresh.js';
import { downloadAndConvertImage } from './lib/image.js';
import { getSteamData } from './lib/providers/steam.js';
import { getDoubanData } from './lib/providers/douban.js';
import { getMusicBrainzAlbumData } from './lib/providers/musicbrainz.js';

const BROWSER_ARGS = [
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-dev-shm-usage',
  '--disable-accelerated-2d-canvas',
  '--disable-gpu',
  '--window-size=1920,1080',
];
const THROTTLE_MS = 1000;

/** 数据条目的唯一键（parseUrl 与生成数据同形） */
const dataKey = ({ platform, id }) => `${platform}_${id}`;

/** 懒加载的 Puppeteer 浏览器单例（整轮抓取复用） */
let browserPromise = null;
const getBrowser = () => (browserPromise ??= puppeteer.launch({ headless: true, args: BROWSER_ARGS }));
async function closeBrowser() {
  if (!browserPromise) return;
  const browser = await browserPromise.catch(() => null);
  await browser?.close().catch(() => {});
  browserPromise = null;
}

/** 按平台抓取原始数据 */
async function fetchByPlatform(parsed) {
  switch (parsed.platform) {
    case 'steam':
      return getSteamData(parsed.id, parsed.url);
    case 'douban':
      return getDoubanData(await getBrowser(), parsed.id, parsed.type, parsed.url);
    case 'musicbrainz':
      return getMusicBrainzAlbumData(parsed.id, parsed.url);
    default:
      return null;
  }
}

/** 归一化 URL，用于按配置顺序排序（忽略末尾斜杠与大小写） */
function normalizeUrl(url) {
  return (url || '').replace(/\/+$/, '').toLowerCase();
}

/** 补齐缺失的本地图片（幂等；单张图片失败不影响其它图片） */
async function downloadImages(data) {
  if (data.coverUrl && !data.localCoverPath) {
    data.localCoverPath = await downloadAndConvertImage(data.coverUrl, `${data.type}_${data.id}_cover.webp`);
  }
  if (data.posterUrl && !data.localPosterPath) {
    data.localPosterPath = await downloadAndConvertImage(
      data.posterUrl,
      `${data.type}_${data.id}_poster.webp`,
      { width: 600, height: 900 },
    );
  }
  return data;
}

/**
 * 处理一条已解析的 URL：命中缓存则跳过，否则抓取并补齐封面。
 * @returns {Promise<{data: object|null, networkUsed: boolean}>}
 */
async function processUrl(parsed, existingDataMap) {
  const cached = existingDataMap[dataKey(parsed)];
  // 元数据已完整但必需图片缺失：只补图片，避免重新抓页面触发豆瓣限流
  if (cached && needsImageOnlyRetry(parsed, cached)) {
    return { data: await downloadImages(cached), networkUsed: true };
  }
  if (cached && !shouldRefreshItem(parsed, cached)) {
    return { data: cached, networkUsed: false };
  }

  const data = await fetchByPlatform(parsed);
  if (!data) {
    console.log(`无法获取数据: ${parsed.url}`);
    return { data: null, networkUsed: true };
  }

  // 远程图片地址未变时复用已下载的本地文件，避免重抓元数据时重复下载
  if (cached?.coverUrl === data.coverUrl) data.localCoverPath = cached.localCoverPath;
  if (cached?.posterUrl === data.posterUrl) data.localPosterPath = cached.localPosterPath;
  return { data: await downloadImages(data), networkUsed: true };
}

/** 读取 JSON 文件，失败返回 fallback */
async function readJson(filePath, fallback) {
  try {
    return JSON.parse(await fs.readFile(filePath, 'utf-8'));
  } catch {
    return fallback;
  }
}

/** 处理一个配置文件（URL 列表）→ 生成数据文件 */
async function processConfigFile(configFile) {
  // configFile 来自 listConfigFiles() 的目录扫描，文件必然存在，无需再判空创建。
  const configPath = path.join(CONFIG_DIR, configFile);
  const urls = await readJson(configPath, null);
  if (!Array.isArray(urls)) {
    console.error(`${configFile} 格式错误，应为 URL 数组`);
    return;
  }

  const generatedFile = path.join(GENERATED_DIR, configFile);
  const existingRaw = await readJson(generatedFile, []);
  const existingData = Array.isArray(existingRaw) ? existingRaw : [];
  const existingDataMap = Object.fromEntries(existingData.map((item) => [dataKey(item), item]));

  console.log(`处理 ${configFile}，共 ${urls.length} 个链接`);

  const parsedUrls = urls.map((url) => parseUrl(url));
  const results = [];
  for (const [index, parsed] of parsedUrls.entries()) {
    if (!parsed) {
      console.error(`无法解析 URL: ${urls[index]}`);
      continue;
    }
    const { data, networkUsed } = await processUrl(parsed, existingDataMap);
    if (data) results.push(data);
    if (networkUsed) await delay(THROTTLE_MS); // 仅对实际发出的网络请求控频
  }

  // 配置是唯一真源：仅保留本轮结果 + 仍在配置中但本轮抓取失败的旧条目
  const configuredKeys = new Set(parsedUrls.filter(Boolean).map(dataKey));
  const resultKeys = new Set(results.map(dataKey));
  const merged = [
    ...results,
    ...existingData.filter((item) => configuredKeys.has(dataKey(item)) && !resultKeys.has(dataKey(item))),
  ];

  // 按配置文件中的 URL 顺序稳定排序（忽略末尾斜杠差异）
  const order = new Map(urls.map((url, index) => [normalizeUrl(url), index]));
  merged.sort((a, b) => {
    const ai = order.get(normalizeUrl(a.url)) ?? Number.MAX_SAFE_INTEGER;
    const bi = order.get(normalizeUrl(b.url)) ?? Number.MAX_SAFE_INTEGER;
    return ai - bi;
  });

  await fs.writeFile(generatedFile, JSON.stringify(merged, null, 2));
}

async function main() {
  await ensureDirs();
  try {
    const configFiles = await listConfigFiles();
    for (const configFile of configFiles) {
      await processConfigFile(configFile);
    }
    console.log('所有数据处理完成！');
  } catch (error) {
    console.error('处理过程中出现错误:', error);
    process.exitCode = 1;
  } finally {
    await closeBrowser();
  }
}

await main();
