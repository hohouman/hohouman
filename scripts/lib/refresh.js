/**
 * 数据完整性判据，按「平台:类型」区分。
 * - meta：必需的元数据字段（`foo[]` 表示非空数组，其余要求非空值）
 * - images：必需的本地图片字段（其余图片视为可选，下载失败不应阻塞）
 *
 * 注意：不要把可选图片（如 Steam 的 localPosterPath）列入 images——
 * 部分 Steam app 没有 library_600x900.jpg，下载必然返回 null，
 * 若视为必需会导致条目永远“不完整”、每轮重复抓取。
 */
const COMPLETENESS_RULES = {
  steam: { meta: ['posterUrl'], images: ['localCoverPath'] },
  'douban:movie': { meta: ['director[]', 'description'], images: ['localCoverPath'] },
  'douban:book': { meta: ['author[]', 'publisher[]', 'description'], images: ['localCoverPath'] },
  'douban:album': { meta: ['artist[]', 'description'], images: ['localCoverPath'] },
  'musicbrainz:album': { meta: ['artist[]'], images: ['localCoverPath'] },
};

function getRule(parsed) {
  if (parsed.platform === 'steam') return COMPLETENESS_RULES.steam;
  return COMPLETENESS_RULES[`${parsed.platform}:${parsed.type}`];
}

function hasField(item, spec) {
  if (spec.endsWith('[]')) {
    const value = item[spec.slice(0, -2)];
    return Array.isArray(value) && value.length > 0;
  }
  const value = item[spec];
  return typeof value === 'string' ? value.trim().length > 0 : Boolean(value);
}

const isComplete = (item, fields) => (fields ?? []).every((spec) => hasField(item, spec));

/** 是否需要重新抓取：无数据、或任一必需元数据/图片缺失 */
export function shouldRefreshItem(parsed, item) {
  if (!item) return true;
  const rule = getRule(parsed);
  if (!rule) return false;
  return !isComplete(item, rule.meta) || !isComplete(item, rule.images);
}

/**
 * 仅重试图片下载（必需元数据完整，但必需封面尚未落地时）。
 * 避免重新抓页面触发豆瓣限流；可选海报在一次正常抓取中已获得下载机会，
 * 不会因 404 而每轮反复重试。
 */
export function needsImageOnlyRetry(parsed, item) {
  if (!item) return false;
  const rule = getRule(parsed);
  if (!rule) return false;
  return isComplete(item, rule.meta) && Boolean(item.coverUrl) && !item.localCoverPath;
}
