import "server-only";
import type { Locale } from "@/i18n/routing";
import { draftMode } from "next/headers";
import { notFound } from "next/navigation";
import { client } from "@/sanity/lib/client";
import { sanityFetch } from "@/sanity/lib/live";
import { CONTENT_KEY, isLocale } from "./locale";

/** 所有官網內容快取共用的標籤；Sanity 發布時一次清掉 */
export const SANITY_TAG = "sanity";

/** 台北今天的日期（YYYY-MM-DD），用來隱藏過期的特別營業日 */
export function todayTaipei() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
}

/**
 * 讀取已發布內容（管理員在預覽模式時讀草稿）。
 * 自動帶入 $lang 與 $today。
 */
export async function load<T>(
  query: string,
  locale: Locale,
  params: Record<string, unknown> = {},
  opts: { stega?: boolean } = {},
): Promise<T> {
  // 例如 /favicon.ico 這類不是語言代碼的網址 → 直接 404，不去查資料
  if (!isLocale(locale)) notFound();
  const p = { lang: CONTENT_KEY[locale], today: todayTaipei(), ...params };
  // 管理員預覽：走即時草稿
  if ((await draftMode()).isEnabled) {
    const { data } = await sanityFetch({ query, params: p, ...(opts.stega === false ? { stega: false } : {}) });
    return data as T;
  }
  // 一般訪客：已發布內容。結果在官網這端快取，貼上 "sanity" 標籤：
  // 後台發布時由 /api/revalidate 立即清除；平常最多 5 分鐘重新取一次
  return client.fetch<T>(query, p, { stega: false, next: { revalidate: 300, tags: [SANITY_TAG] } });
}
