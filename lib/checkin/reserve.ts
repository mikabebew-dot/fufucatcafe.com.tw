import "server-only";
import { type BrandId } from "@/lib/constants";
import { checkinClient, normPhone, taipeiDate } from "./store";

/**
 * 預約：每店每天一份文件 checkin.resv.<店>.<日期>（ID 含「.」，不會出現在公開 API）。
 * 姓名、電話只給櫃檯看板；入場頁只拿得到時間、姓氏、人數、電話後三碼。
 * 預約日過了以後，姓名與電話自動刪除，只留時間、人數、狀態做統計。
 */
/** pending：LINE AI 客服送來、等店員按同意；declined：店員不同意 */
export type ResvState = "pending" | "booked" | "arrived" | "noshow" | "cancelled" | "declined";
export type Resv = {
  _key: string; time: string; size: number; name?: string; phone?: string;
  state: ResvState; createdAt: string; doneAt?: string;
  /** 來源：counter（看板登記）或 line（LINE AI 客服） */
  source?: "counter" | "line";
  /** LINE 預約：客人的 LINE userId（按同意後回覆用）與客人原本的訊息 */
  lineUserId?: string; message?: string;
};

export const resvId = (brand: BrandId, date: string) => `checkin.resv.${brand}.${date}`;
export const isDate = (v: unknown): v is string => typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v);
export const isTime = (v: unknown): v is string => typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const STATES: ResvState[] = ["pending", "booked", "arrived", "noshow", "cancelled", "declined"];
export const isResvState = (v: unknown): v is ResvState => STATES.includes(v as ResvState);

/** 「2026-12-26」＋「14:30」→ 台北時間的毫秒 */
export const resvAt = (date: string, time: string) => new Date(`${date}T${time}:00+08:00`).getTime();

/** 過了預約日的姓名、電話刪掉（每次讀取時順便做，不另外排程） */
async function purgeOld(brand: BrandId) {
  const client = checkinClient();
  if (!client) return;
  const docs = await client.fetch<{ _id: string; keys: string[] }[]>(
    `*[_id in path($p) && date < $today && count(items[defined(name) || defined(phone) || defined(lineUserId) || defined(message)]) > 0]{ _id, "keys": items[defined(name) || defined(phone) || defined(lineUserId) || defined(message)]._key }`,
    { p: `checkin.resv.${brand}.*`, today: taipeiDate() },
  );
  for (const d of docs) {
    await client
      .patch(d._id)
      .unset(d.keys.flatMap((k) => ["name", "phone", "lineUserId", "message"].map((f) => `items[_key=="${k}"].${f}`)))
      .commit({ visibility: "async" });
  }
}

export async function listResv(brand: BrandId, date: string) {
  const client = checkinClient();
  if (!client) return undefined;
  purgeOld(brand).catch(() => {});
  const items = await client.fetch<Resv[] | null>(`*[_id == $id][0].items`, { id: resvId(brand, date) });
  return [...(items ?? [])].sort((a, b) => a.time.localeCompare(b.time));
}

export type ResvInput = { brand: BrandId; date: string; time: string; size: number; name: string; phone: string };

export function parseResv(body: unknown): ResvInput | undefined {
  if (!body || typeof body !== "object") return undefined;
  const b = body as Record<string, unknown>;
  const size = typeof b.size === "number" && Number.isInteger(b.size) ? b.size : 0;
  const name = typeof b.name === "string" ? b.name.trim().slice(0, 30) : "";
  const phone = normPhone(b.phone);
  if (typeof b.brand !== "string" || !isDate(b.date) || !isTime(b.time) || size < 1 || size > 30 || !name || !phone) return undefined;
  if (b.date < taipeiDate()) return undefined;
  return { brand: b.brand as BrandId, date: b.date, time: b.time, size, name, phone };
}

export async function addResv(input: ResvInput, extra: Partial<Pick<Resv, "state" | "source" | "lineUserId" | "message">> = {}) {
  const client = checkinClient();
  if (!client) return undefined;
  const id = resvId(input.brand, input.date);
  const r: Resv = {
    _key: crypto.randomUUID().replace(/-/g, "").slice(0, 12),
    time: input.time, size: input.size, name: input.name, phone: input.phone,
    state: "booked", createdAt: new Date().toISOString(), source: "counter",
    ...extra,
  };
  await client
    .transaction()
    .createIfNotExists({ _id: id, _type: "checkinResvDay", brand: input.brand, date: input.date, items: [] })
    .patch(id, (p) => p.setIfMissing({ items: [] }).append("items", [r]))
    .commit({ visibility: "sync" });
  return r;
}

export async function markResv(brand: BrandId, date: string, key: string, state: ResvState) {
  const client = checkinClient();
  if (!client || !/^[a-z0-9]{6,20}$/.test(key)) return false;
  const base = `items[_key=="${key}"]`;
  const p = client.patch(resvId(brand, date)).set({ [`${base}.state`]: state });
  if (state === "booked") p.unset([`${base}.doneAt`]);
  else p.set({ [`${base}.doneAt`]: new Date().toISOString() });
  await p.commit({ visibility: "sync" });
  return true;
}

/** 姓氏：中日韓文取第一個字；英文等取第一個字母加句點 */
export function surname(name = "") {
  const t = name.trim();
  if (!t) return "";
  const first = Array.from(t)[0];
  return /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(first) ? `${first}＊` : `${first.toUpperCase()}.`;
}

/** 店規：預約只保留 5 分鐘 */
export const HOLD_MIN = 5;

/** 入場頁用：接下來 1 小時內（含已過預約時間、還在 5 分鐘保留內、還沒到的）的預約，只有時間、姓氏、人數、後三碼 */
export async function upcomingPublic(brand: BrandId) {
  const today = taipeiDate();
  const items = (await listResv(brand, today)) ?? [];
  const now = Date.now();
  const list = items
    .filter((r) => r.state === "booked")
    // 接下來 1 小時內的預約；已過保留時間但還沒按已到店／未到／取消的也留著（標「已超過保留時間」）
    .filter((r) => resvAt(today, r.time) <= now + 60 * 60_000)
    .sort((a, b) => a.time.localeCompare(b.time))
    .map((r) => ({ key: r._key, late: resvAt(today, r.time) < now - HOLD_MIN * 60_000, time: r.time, surname: surname(r.name), size: r.size, last3: (r.phone ?? "").slice(-3) }));
  return { date: today, groups: list.length, guests: list.reduce((n, r) => n + r.size, 0), list };
}

/** 所有日期（今天以後）等待確認的 LINE 預約 */
export async function listPending(brand: BrandId) {
  const client = checkinClient();
  if (!client) return undefined;
  const rows = await client.fetch<{ date: string; items: Resv[] }[]>(
    `*[_id in path($p) && date >= $today && count(items[state == "pending"]) > 0] | order(date asc){ date, "items": items[state == "pending"] }`,
    { p: `checkin.resv.${brand}.*`, today: taipeiDate() },
  );
  return rows.flatMap((r) => r.items.map((i) => ({ ...i, date: r.date }))).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}

/** 讀一筆預約 */
export async function getResv(brand: BrandId, date: string, key: string) {
  const client = checkinClient();
  if (!client) return undefined;
  return client.fetch<Resv | null>(`*[_id == $id][0].items[_key == $k][0]`, { id: resvId(brand, date), k: key });
}

/**
 * 同意 LINE 預約（可先修改）：改了日期就移到新日期那份，否則在原地改成 booked。
 * 回傳同意後的預約內容（給 LINE 回覆用）。
 */
export async function approveResv(
  brand: BrandId, date: string, key: string,
  edit: { date: string; time: string; size: number; name: string; phone: string },
) {
  const client = checkinClient();
  if (!client) return undefined;
  const cur = await getResv(brand, date, key);
  if (!cur || cur.state !== "pending") return null;
  const now = new Date().toISOString();
  if (edit.date !== date) {
    const r = await addResv({ brand, ...edit }, { source: "line", lineUserId: cur.lineUserId, message: cur.message });
    await client.patch(resvId(brand, date)).set({ [`items[_key=="${key}"].state`]: "cancelled", [`items[_key=="${key}"].doneAt`]: now }).commit({ visibility: "sync" });
    return r ? { ...r, date: edit.date } : undefined;
  }
  const base = `items[_key=="${key}"]`;
  await client
    .patch(resvId(brand, date))
    .set({ [`${base}.state`]: "booked", [`${base}.time`]: edit.time, [`${base}.size`]: edit.size, [`${base}.name`]: edit.name, [`${base}.phone`]: edit.phone })
    .commit({ visibility: "sync" });
  return { ...cur, ...edit, state: "booked" as const };
}

/** 櫃檯修改已登記的預約（改時間、人數、姓名、手機，或改到別天） */
export async function editResv(
  brand: BrandId, date: string, key: string,
  edit: { date: string; time: string; size: number; name: string; phone: string },
) {
  const client = checkinClient();
  if (!client || !/^[a-z0-9]{6,20}$/.test(key)) return undefined;
  const cur = await getResv(brand, date, key);
  if (!cur || cur.state !== "booked") return null;
  const base = `items[_key=="${key}"]`;
  if (edit.date !== date) {
    // 改到別天：搬到那天，原本那天的這筆拿掉（不算取消）
    const r = await addResv({ brand, ...edit }, { source: cur.source ?? "counter", lineUserId: cur.lineUserId, message: cur.message });
    await client.patch(resvId(brand, date)).unset([base]).commit({ visibility: "sync" });
    return r ? { ...r, date: edit.date } : undefined;
  }
  await client
    .patch(resvId(brand, date))
    .set({ [`${base}.time`]: edit.time, [`${base}.size`]: edit.size, [`${base}.name`]: edit.name, [`${base}.phone`]: edit.phone })
    .commit({ visibility: "sync" });
  return { ...cur, ...edit };
}
