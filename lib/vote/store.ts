import "server-only";
import { randomInt } from "node:crypto";
import type { BrandId } from "@/lib/constants";
import { checkinClient, dayId, taipeiDate } from "@/lib/checkin/store";
import { seal, unseal } from "@/lib/academy/session";

/**
 * 店貓人氣王投票。
 *
 * 票的來源：
 * - online：用 LINE 登入，每個帳號每天 1 票
 * - visit：入場確認完成時拿到的票（QR 票券 7 天內有效；手動輸入 4 位確認碼限當天），按人數算
 * - merch：文創商品每滿 100 元 1 票，店員在櫃檯看板產生投票碼，7 天內有效
 *
 * 資料都存在 Sanity，文件 ID 含「.」所以不會出現在公開 API：
 * - vote.tally.<活動>            各貓票數
 * - vote.ballot.<活動>.<來源>.<…>  每一張選票；用 create 建立，同一張票第二次建立會失敗＝不能重複投
 * - vote.merch.<投票碼>           文創投票碼
 * - vote.try.<日期>.<玩家>         手動輸入號碼的錯誤次數
 */

export type VoteSource = "online" | "visit" | "merch";
export type Campaign = { id: string; brand: BrandId; title: string; start?: string; end?: string };

/** 活動期間用 Vercel 環境變數設定（YYYY-MM-DD，台北時間，含頭尾）；沒設定就是一直開放 */
const CAMPAIGNS: Partial<Record<BrandId, Omit<Campaign, "start" | "end">>> = {
  fufu: { id: "fufu-2027", brand: "fufu", title: "FUFU 店貓人氣王" },
};

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const envDate = (k: string) => {
  const v = process.env[k]?.trim();
  return v && DATE.test(v) ? v : undefined;
};

export function campaignOf(brand: BrandId): Campaign | undefined {
  const c = CAMPAIGNS[brand];
  if (!c) return undefined;
  const B = brand.toUpperCase();
  return { ...c, start: envDate(`VOTE_${B}_START`), end: envDate(`VOTE_${B}_END`) };
}

export type Phase = "before" | "open" | "after";
export function phaseOf(c: Campaign, today = taipeiDate()): Phase {
  if (c.start && today < c.start) return "before";
  if (c.end && today > c.end) return "after";
  return "open";
}

export const voteSecret = () => {
  const s = process.env.VOTE_SECRET || process.env.ACADEMY_SESSION_SECRET;
  return s && s.length >= 32 ? s : undefined;
};

export const PER_MERCH = 100;
export const TICKET_DAYS = 7;
export const MAX_TRIES = 5;
const MAX_VOTES = 20;

/** 貓咪網址代稱轉成可以放進 Sanity 欄位路徑的 key */
export const catKey = (slug: string) => slug.replace(/[^a-z0-9]/gi, "_").slice(0, 60);

// ───────────────────────── 票券 ─────────────────────────

/** 票券：已驗證過、可以拿來投票的一組票。ref 決定「這張票」是誰，同一個 ref 只能投一次 */
export type Ticket = { v: 1; c: string; s: "visit" | "merch"; ref: string; n: number; exp: number };

export function makeTicket(t: Omit<Ticket, "v">) {
  const secret = voteSecret();
  return secret ? seal({ v: 1, ...t }, secret) : undefined;
}

export function readTicket(token: unknown): Ticket | undefined {
  const secret = voteSecret();
  if (!secret || typeof token !== "string" || token.length > 400) return undefined;
  const t = unseal<Ticket>(token, secret);
  if (!t || t.v !== 1 || (t.s !== "visit" && t.s !== "merch") || typeof t.ref !== "string") return undefined;
  if (!Number.isInteger(t.n) || t.n < 1 || t.n > MAX_VOTES) return undefined;
  return t;
}

const DAY = 86_400_000;

/** 入場確認完成時發的票（給 /api/checkin 用） */
export function visitTicket(brand: BrandId, entryKey: string, people: number, date = taipeiDate()) {
  const c = campaignOf(brand);
  if (!c || phaseOf(c) === "after") return undefined;
  return makeTicket({ c: c.id, s: "visit", ref: `${date}.${entryKey}`, n: Math.min(people, MAX_VOTES), exp: Date.now() + TICKET_DAYS * DAY });
}

const ballotId = (campaign: string, source: VoteSource, ref: string) => `vote.ballot.${campaign}.${source}.${ref}`;
const tallyId = (campaign: string) => `vote.tally.${campaign}`;
const tryId = (pid: string) => `vote.try.${taipeiDate()}.${pid}`;
const merchId = (code: string) => `vote.merch.${code}`;

export async function isUsed(campaign: string, source: VoteSource, ref: string) {
  const client = checkinClient();
  if (!client) return false;
  return (await client.fetch<number>(`count(*[_id == $id])`, { id: ballotId(campaign, source, ref) })) > 0;
}

// ───────────────────── 手動輸入號碼的錯誤上限 ─────────────────────

export async function triesLeft(pid: string) {
  const client = checkinClient();
  if (!client) return 0;
  const n = (await client.fetch<number | null>(`*[_id == $id][0].count`, { id: tryId(pid) })) ?? 0;
  return Math.max(0, MAX_TRIES - n);
}

async function addTry(pid: string) {
  const client = checkinClient();
  if (!client) return;
  const id = tryId(pid);
  await client.transaction().createIfNotExists({ _id: id, _type: "voteTry", count: 0 }).patch(id, (p) => p.inc({ count: 1 })).commit({ visibility: "sync" });
}

export type CheckResult =
  | { ok: true; ticket: string; source: "visit" | "merch"; n: number }
  | { ok: false; reason: "invalid" | "notfound" | "used" | "expired" | "locked" | "closed" | "unconfigured"; left?: number };

/** 驗證 QR 票券（已經有簽章，不算錯誤次數） */
export async function checkToken(brand: BrandId, token: string): Promise<CheckResult> {
  const c = campaignOf(brand);
  if (!c) return { ok: false, reason: "invalid" };
  const t = readTicket(token);
  if (!t || t.c !== c.id) return { ok: false, reason: "invalid" };
  if (t.exp < Date.now()) return { ok: false, reason: "expired" };
  if (await isUsed(c.id, t.s, t.ref)) return { ok: false, reason: "used" };
  return { ok: true, ticket: token, source: t.s, n: t.n };
}

/** 手動輸入：4 位數是今天的入場確認碼，8 碼英數是文創投票碼。輸錯會算次數 */
export async function checkCode(brand: BrandId, pid: string, raw: string): Promise<CheckResult> {
  const c = campaignOf(brand);
  const client = checkinClient();
  if (!c || !client) return { ok: false, reason: "unconfigured" };
  const left = await triesLeft(pid);
  if (left <= 0) return { ok: false, reason: "locked", left: 0 };

  const code = raw.toUpperCase().replace(/[\s-]/g, "");
  const miss = async (): Promise<CheckResult> => {
    await addTry(pid);
    return { ok: false, reason: "notfound", left: left - 1 };
  };

  if (/^\d{4}$/.test(code)) {
    const today = taipeiDate();
    const entry = await client.fetch<{ _key: string; short: number; long: number } | null>(
      `*[_id == $id][0].entries[code == $code][0]{ _key, short, long }`,
      { id: dayId(brand, today), code },
    );
    if (!entry) return miss();
    const ref = `${today}.${entry._key}`;
    if (await isUsed(c.id, "visit", ref)) return { ok: false, reason: "used" };
    const n = Math.min((entry.short ?? 0) + (entry.long ?? 0), MAX_VOTES);
    const ticket = makeTicket({ c: c.id, s: "visit", ref, n, exp: Date.now() + DAY });
    return ticket ? { ok: true, ticket, source: "visit", n } : { ok: false, reason: "unconfigured" };
  }

  if (/^[A-Z0-9]{8}$/.test(code)) {
    const m = await client.fetch<{ n: number; exp: string; campaign: string } | null>(`*[_id == $id][0]{ n, exp, campaign }`, { id: merchId(code) });
    if (!m || m.campaign !== c.id) return miss();
    if (new Date(m.exp).getTime() < Date.now()) return { ok: false, reason: "expired" };
    if (await isUsed(c.id, "merch", code)) return { ok: false, reason: "used" };
    const ticket = makeTicket({ c: c.id, s: "merch", ref: code, n: m.n, exp: new Date(m.exp).getTime() });
    return ticket ? { ok: true, ticket, source: "merch", n: m.n } : { ok: false, reason: "unconfigured" };
  }

  return miss();
}

// ───────────────────────── 投票 ─────────────────────────

export type Picks = Record<string, number>;

export function parsePicks(v: unknown, allowed: Set<string>): Picks | undefined {
  if (!v || typeof v !== "object") return undefined;
  const out: Picks = {};
  for (const [slug, n] of Object.entries(v as Record<string, unknown>)) {
    if (!allowed.has(slug) || typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > MAX_VOTES) return undefined;
    if (n > 0) out[slug] = n;
  }
  return Object.keys(out).length ? out : undefined;
}

const sum = (p: Picks) => Object.values(p).reduce((a, b) => a + b, 0);

export type CastResult = { ok: true; n: number } | { ok: false; reason: "used" | "invalid" | "expired" | "closed" | "unconfigured" | "count" };

/**
 * 投出一張選票：建立選票文件＋更新票數放在同一個交易。
 * 選票文件已存在（這張票投過了）整筆交易就會失敗，票數不會被加到。
 */
export async function cast(
  brand: BrandId,
  pid: string,
  input: { source: "online" } | { source: "ticket"; token: string },
  picks: Picks,
): Promise<CastResult> {
  const c = campaignOf(brand);
  const client = checkinClient();
  if (!c || !client) return { ok: false, reason: "unconfigured" };
  if (phaseOf(c) !== "open") return { ok: false, reason: "closed" };

  let source: VoteSource, ref: string, n: number;
  if (input.source === "online") {
    source = "online";
    ref = `${taipeiDate()}.${pid}`;
    n = 1;
  } else {
    const t = readTicket(input.token);
    if (!t || t.c !== c.id) return { ok: false, reason: "invalid" };
    if (t.exp < Date.now()) return { ok: false, reason: "expired" };
    source = t.s;
    ref = t.ref;
    n = t.n;
  }
  if (sum(picks) !== n) return { ok: false, reason: "count" };

  const at = new Date().toISOString();
  const id = tallyId(c.id);
  const inc: Record<string, number> = { total: n, [`bySource.${source}`]: n };
  const zero: Record<string, number> = { total: 0, [`bySource.${source}`]: 0 };
  for (const [slug, k] of Object.entries(picks)) {
    inc[`counts.${catKey(slug)}`] = k;
    zero[`counts.${catKey(slug)}`] = 0;
  }
  try {
    await client
      .transaction()
      .create({
        _id: ballotId(c.id, source, ref), _type: "voteBallot", campaign: c.id, brand, source, n, pid, at,
        picks: Object.entries(picks).map(([cat, k]) => ({ _key: catKey(cat), cat, n: k })),
      })
      .createIfNotExists({ _id: id, _type: "voteTally", campaign: c.id, brand, total: 0, counts: {}, bySource: {} })
      .patch(id, (p) => p.setIfMissing({ counts: {}, bySource: {} }).setIfMissing(zero).inc(inc))
      .commit({ visibility: "sync" });
  } catch (e) {
    const status = (e as { statusCode?: number }).statusCode;
    if (status === 409) return { ok: false, reason: "used" };
    throw e;
  }
  return { ok: true, n };
}

export async function onlineUsedToday(brand: BrandId, pid: string) {
  const c = campaignOf(brand);
  return c ? isUsed(c.id, "online", `${taipeiDate()}.${pid}`) : true;
}

export type Tally = { total: number; counts: Record<string, number>; bySource: Partial<Record<VoteSource, number>> };

export async function getTally(brand: BrandId): Promise<Tally | undefined> {
  const c = campaignOf(brand);
  const client = checkinClient();
  if (!c || !client) return undefined;
  const t = await client.fetch<Tally | null>(`*[_id == $id][0]{ total, counts, bySource }`, { id: tallyId(c.id) });
  return { total: t?.total ?? 0, counts: t?.counts ?? {}, bySource: t?.bySource ?? {} };
}

/** 櫃檯看板：今天哪些入場紀錄已經投過票（回傳入場紀錄的 _key） */
export async function votedVisitKeys(brand: BrandId, date = taipeiDate()) {
  const c = campaignOf(brand);
  const client = checkinClient();
  if (!c || !client) return [];
  const ids = await client.fetch<string[]>(`*[_type == "voteBallot" && campaign == $c && source == "visit" && _id in path($p)]._id`, {
    c: c.id,
    p: `vote.ballot.${c.id}.visit.${date}.*`,
  });
  return ids.map((id) => id.split(".").pop()!);
}

// ───────────────────────── 文創投票碼 ─────────────────────────

const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const newMerchCode = () => Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
export const showCode = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;

export type MerchCode = { code: string; amount: number; n: number; issuedAt: string; exp: string; used: boolean };

export async function issueMerch(brand: BrandId, amount: number) {
  const c = campaignOf(brand);
  const client = checkinClient();
  if (!c || !client) return undefined;
  const n = Math.min(Math.floor(amount / PER_MERCH), MAX_VOTES);
  if (n < 1) return null;
  const issuedAt = new Date().toISOString();
  const exp = new Date(Date.now() + TICKET_DAYS * DAY).toISOString();
  for (let i = 0; i < 5; i++) {
    const code = newMerchCode();
    try {
      await client.create({ _id: merchId(code), _type: "voteMerchCode", campaign: c.id, brand, amount, n, issuedAt, exp, date: taipeiDate() }, { visibility: "sync" });
      return { code, amount, n, issuedAt, exp, used: false } satisfies MerchCode;
    } catch (e) {
      if ((e as { statusCode?: number }).statusCode !== 409) throw e;
    }
  }
  return undefined;
}

export async function listMerch(brand: BrandId, date = taipeiDate()): Promise<MerchCode[]> {
  const c = campaignOf(brand);
  const client = checkinClient();
  if (!c || !client) return [];
  const rows = await client.fetch<(Omit<MerchCode, "code" | "used"> & { _id: string })[]>(
    `*[_type == "voteMerchCode" && campaign == $c && date == $date] | order(issuedAt desc){ _id, amount, n, issuedAt, exp }`,
    { c: c.id, date },
  );
  const used = new Set(
    await client.fetch<string[]>(`*[_type == "voteBallot" && campaign == $c && source == "merch" && _id in path($p)]._id`, {
      c: c.id,
      p: `vote.ballot.${c.id}.merch.*`,
    }),
  );
  return rows.map(({ _id, ...r }) => {
    const code = _id.split(".").pop()!;
    return { ...r, code, used: used.has(ballotId(c.id, "merch", code)) };
  });
}

