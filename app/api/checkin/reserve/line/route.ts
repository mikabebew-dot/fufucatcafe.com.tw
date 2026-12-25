/**
 * LINE AI 客服送預約進來（待店員確認）
 * POST { brand, date, time, size, name, phone, lineUserId, message }，header x-bot-secret
 */
import { NextResponse, type NextRequest } from "next/server";
import { isBrand } from "@/lib/constants";
import { addResv, parseResv } from "@/lib/checkin/reserve";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const secret = process.env.RESV_BOT_SECRET;
  if (!secret || req.headers.get("x-bot-secret") !== secret) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  const input = parseResv(b);
  if (!input || !isBrand(input.brand)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const lineUserId = typeof b.lineUserId === "string" ? b.lineUserId.slice(0, 64) : undefined;
  const message = typeof b.message === "string" ? b.message.slice(0, 1000) : undefined;
  try {
    const r = await addResv(input, { state: "pending", source: "line", lineUserId, message });
    if (!r) return NextResponse.json({ saved: false }, { status: 503 });
    return NextResponse.json({ saved: true, key: r._key });
  } catch (e) {
    console.error("[checkin/reserve/line] 新增失敗", e);
    return NextResponse.json({ saved: false }, { status: 500 });
  }
}
