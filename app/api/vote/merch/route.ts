/**
 * 文創商品投票碼（櫃檯看板用，需要櫃檯密碼 CHECKIN_COUNTER_PIN）
 * POST { brand, pin, amount }  產生一組投票碼：每滿 100 元 1 票
 * GET  ?brand=fufu  （header x-counter-pin）今天發出的投票碼
 */
import { NextResponse, type NextRequest } from "next/server";
import { counterPinOk } from "@/lib/checkin/store";
import { NO_STORE, bad, jsonBody, sameOrigin, voteBrand } from "@/lib/vote/http";
import { issueMerch, listMerch } from "@/lib/vote/store";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const b = await jsonBody(req);
  const brand = voteBrand(b?.brand);
  if (!b || !brand) return bad("invalid");
  if (!counterPinOk(typeof b.pin === "string" ? b.pin : null)) return bad("pin", 401);
  const amount = b.amount;
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount < 1 || amount > 100_000) return bad("invalid");
  try {
    const m = await issueMerch(brand, amount);
    if (m === null) return bad("zero");
    if (!m) return bad("unconfigured", 503);
    return NextResponse.json({ ok: true, ...m }, { headers: NO_STORE });
  } catch (e) {
    console.error("[vote] 產生文創投票碼失敗", e);
    return bad("failed", 500);
  }
}

export async function GET(req: NextRequest) {
  const brand = voteBrand(req.nextUrl.searchParams.get("brand"));
  if (!brand) return bad("invalid");
  if (!counterPinOk(req.headers.get("x-counter-pin"))) return bad("pin", 401);
  try {
    return NextResponse.json({ ok: true, list: await listMerch(brand) }, { headers: NO_STORE });
  } catch (e) {
    console.error("[vote] 讀取文創投票碼失敗", e);
    return bad("failed", 500);
  }
}
