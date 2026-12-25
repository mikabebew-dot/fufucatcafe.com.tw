/**
 * 預約 API
 * GET   ?brand=&date=YYYY-MM-DD   櫃檯看板：當天完整預約（含姓名、電話）
 * GET   ?brand=&upcoming=1        入場頁：接下來 1 小時內的預約（只有時間、姓氏、人數、電話後三碼）
 * POST  { brand, date, time, size, name, phone }   新增預約
 * PATCH { brand, date, key, state }                已到店／未到／取消／改回預約
 */
import { NextResponse, type NextRequest } from "next/server";
import { isBrand } from "@/lib/constants";
import { taipeiDate } from "@/lib/checkin/store";
import { addResv, isDate, isResvState, listResv, markResv, parseResv, upcomingPublic } from "@/lib/checkin/reserve";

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
  if (typeof b.brand !== "string" || !isBrand(b.brand) || !isDate(b.date) || typeof b.key !== "string" || !isResvState(b.state)) return bad();
  try {
    const ok = await markResv(b.brand, b.date, b.key, b.state);
    return NextResponse.json({ ok }, { status: ok ? 200 : 400 });
  } catch (e) {
    console.error("[checkin/reserve] 更新失敗", e);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
