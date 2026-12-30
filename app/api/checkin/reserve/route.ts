/**
 * 預約 API
 * GET   ?brand=&date=YYYY-MM-DD   櫃檯看板：當天完整預約（含姓名、電話）
 * GET   ?brand=&upcoming=1        入場頁：接下來 1 小時內的預約（只有時間、姓氏、人數、電話後三碼）
 * POST  { brand, date, time, size, name, phone }   新增預約
 * PATCH { brand, date, key, state }                已到店／未到／取消／改回預約／不同意（declined）
 * PATCH { action: "approve", brand, date, key, edit } 同意 LINE 預約（可先修改），並請 AI 客服回覆客人
 * PATCH { action: "edit", brand, date, key, edit }    櫃檯修改已登記的預約（可改到別天）
 * GET   ?brand=&pending=1     看板：待確認的 LINE 預約（所有日期）
 */
import { NextResponse, type NextRequest } from "next/server";
import { isBrand } from "@/lib/constants";
import { taipeiDate } from "@/lib/checkin/store";
import { addResv, approveResv, editResv, isDate, isResvState, isTime, listPending, listResv, markResv, parseResv, upcomingPublic } from "@/lib/checkin/reserve";
import { approvedText, notifyApproved } from "@/lib/checkin/lineNotify";
import { normPhone } from "@/lib/checkin/store";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const bad = (status = 400) => NextResponse.json({ error: "invalid" }, { status });
const sameOrigin = (req: NextRequest) => {
  const origin = req.headers.get("origin");
  return !origin || origin === req.nextUrl.origin;
};

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const brand = q.get("brand") ?? "";
  if (!isBrand(brand)) return bad();
  try {
    if (q.get("upcoming") === "1") return NextResponse.json(await upcomingPublic(brand), { headers: NO_STORE });
    if (q.get("pending") === "1") return NextResponse.json({ list: (await listPending(brand)) ?? [] }, { headers: NO_STORE });
    const date = q.get("date") ?? taipeiDate();
    if (!isDate(date)) return bad();
    const list = await listResv(brand, date);
    if (!list) return NextResponse.json({ error: "unconfigured" }, { status: 503 });
    return NextResponse.json({ date, today: taipeiDate(), list }, { headers: NO_STORE });
  } catch (e) {
    console.error("[checkin/reserve] 讀取失敗", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad(403);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return bad();
  }
  const input = parseResv(body);
  if (!input || !isBrand(input.brand)) return bad();
  try {
    const r = await addResv(input);
    if (!r) return NextResponse.json({ saved: false }, { status: 503 });
    return NextResponse.json({ saved: true, key: r._key }, { headers: NO_STORE });
  } catch (e) {
    console.error("[checkin/reserve] 新增失敗", e);
    return NextResponse.json({ saved: false }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!sameOrigin(req)) return bad(403);
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return bad();
  }
  // 同意 LINE 預約（可先修改內容）
  if (b.action === "approve") {
    const e = (b.edit ?? {}) as Record<string, unknown>;
    const size = typeof e.size === "number" && Number.isInteger(e.size) ? e.size : 0;
    const name = typeof e.name === "string" ? e.name.trim().slice(0, 30) : "";
    const phone = normPhone(e.phone);
    if (typeof b.brand !== "string" || !isBrand(b.brand) || !isDate(b.date) || typeof b.key !== "string" || !isDate(e.date) || !isTime(e.time) || size < 1 || size > 30 || !name || !phone) return bad();
    try {
      const r = await approveResv(b.brand, b.date, b.key, { date: e.date, time: e.time, size, name, phone });
      if (!r) return NextResponse.json({ ok: false }, { status: r === null ? 409 : 503 });
      const notice = await notifyApproved(b.brand, r.lineUserId, approvedText(b.brand, { date: e.date, time: e.time, size, name }));
      return NextResponse.json({ ok: true, lineSent: notice.sent, lineReason: notice.reason ?? null });
    } catch (err) {
      console.error("[checkin/reserve] 同意失敗", err);
      return NextResponse.json({ ok: false }, { status: 500 });
    }
  }
  // 櫃檯修改已登記的預約
  if (b.action === "edit") {
    const e = (b.edit ?? {}) as Record<string, unknown>;
    const size = typeof e.size === "number" && Number.isInteger(e.size) ? e.size : 0;
    const name = typeof e.name === "string" ? e.name.trim().slice(0, 30) : "";
    const phone = normPhone(e.phone);
    if (typeof b.brand !== "string" || !isBrand(b.brand) || !isDate(b.date) || typeof b.key !== "string" || !isDate(e.date) || (e.date as string) < taipeiDate() || !isTime(e.time) || size < 1 || size > 30 || !name || !phone) return bad();
    try {
      const r = await editResv(b.brand, b.date, b.key, { date: e.date as string, time: e.time as string, size, name, phone });
      if (!r) return NextResponse.json({ ok: false }, { status: r === null ? 409 : 503 });
      return NextResponse.json({ ok: true, date: e.date });
    } catch (err) {
      console.error("[checkin/reserve] 修改失敗", err);
      return NextResponse.json({ ok: false }, { status: 500 });
    }
  }
  if (typeof b.brand !== "string" || !isBrand(b.brand) || !isDate(b.date) || typeof b.key !== "string" || !isResvState(b.state)) return bad();
  try {
    const ok = await markResv(b.brand, b.date, b.key, b.state);
    return NextResponse.json({ ok }, { status: ok ? 200 : 400 });
  } catch (e) {
    console.error("[checkin/reserve] 更新失敗", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
