/**
 * 入場系統自動更新的時段：兩間店營業時間 12:00–20:00（台北時間）。
 * 下班後（20:00–隔天 12:00）畫面不再定時向伺服器詢問，節省 Vercel 用量；
 * 打開或重新整理頁面時仍會讀一次最新資料。
 */
const OPEN_HOUR = 12;
const CLOSE_HOUR = 20;

export function isOpenHours(now = new Date()): boolean {
  const h = Number(
    new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Taipei", hour: "2-digit", hourCycle: "h23" }).format(now),
  );
  return h >= OPEN_HOUR && h < CLOSE_HOUR;
}

/** 定時更新前的檢查：畫面正在顯示，而且在營業時間內 */
export function shouldPoll(): boolean {
  return document.visibilityState === "visible" && isOpenHours();
}
