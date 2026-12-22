/** 延迟指定毫秒 */
export const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** 指数退避 + 抖动：基础 2^attempt 秒 × [0.5, 1.5)，避免重试集中在同一时刻撞墙 */
export const backoff = (attempt) =>
  delay(Math.floor(2 ** attempt * 1000 * (0.5 + Math.random())));
