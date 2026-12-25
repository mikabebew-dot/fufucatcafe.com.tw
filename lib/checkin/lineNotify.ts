import "server-only";
import { type BrandId } from "@/lib/constants";

/**
 * 同意 LINE 預約後，請 LINE AI 客服（fufu-line-bot）傳「預約成功」給客人。
 * 入場系統不直接拿 LINE token，由 AI 客服發送（會用到 LINE 每月推播則數）。
 * 需要 Vercel 環境變數：LINE_BOT_URL（AI 客服網址）、RESV_BOT_SECRET（兩邊共用的密語）。
 */
const SHOP: Record<BrandId, string> = { fufu: "FUFU CAT CAFE", nukunuku: "NUKUNUKU CAT CAFE" };
const WEEK = ["日", "一", "二", "三", "四", "五", "六"];

export function approvedText(brand: BrandId, r: { date: string; time: string; size: number; name: string }) {
  const d = new Date(`${r.date}T00:00:00+08:00`);
  const md = `${Number(r.date.slice(5, 7))}/${Number(r.date.slice(8, 10))}（${WEEK[new Date(d.getTime() + 8 * 3600_000).getUTCDay()]}）`;
  // 貓咪口吻（撒嬌版，2026-12-26 Mika 選定）
  return [
    "喵～預約成功囉！",
    "本喵已經幫你記好了🐾",
    `📅 ${md} ${r.time}`,
    `👥 ${r.size} 位・${r.name}`,
    `📍 ${SHOP[brand]}`,
    "小提醒：本喵只等 5 分鐘喔！超過時間位子就要讓給其他客人，得重新排隊喵～準時來陪我們玩吧！",
  ].join("\n");
}

export async function notifyApproved(brand: BrandId, userId: string | undefined, text: string) {
  const url = process.env.LINE_BOT_URL;
  const secret = process.env.RESV_BOT_SECRET;
  if (!userId || !url || !secret) return { sent: false, reason: "not-configured" as const };
  try {
    const res = await fetch(`${url.replace(/\/$/, "")}/api/notify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-bot-secret": secret },
      body: JSON.stringify({ brand, userId, text }),
    });
    return { sent: res.ok, reason: res.ok ? undefined : (`status-${res.status}` as const) };
  } catch {
    return { sent: false, reason: "network" as const };
  }
}
