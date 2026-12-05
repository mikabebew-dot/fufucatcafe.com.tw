/**
 * 一次性補登（2026-12-05 FUFU 入場紀錄寫入失敗的組別）。補完後即刪除此檔。
 * GET ?key=…&brand=fufu&long=7,3,3,1,1,2&short=3
 */
import { NextResponse, type NextRequest } from "next/server";
import { isBrand } from "@/lib/constants";
import { getToday, recordConfirm } from "@/lib/checkin/store";

export const dynamic = "force-dynamic";
const KEY = "ddf40e073ad5fa5f403681037c40f85a";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const brand = q.get("brand") ?? "";
  if (q.get("key") !== KEY || !isBrand(brand)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const today = await getToday(brand);
  if (today?.entries?.some((e) => e.code === "補登")) return NextResponse.json({ error: "already done" }, { status: 409 });
  const nums = (v: string | null) => (v ?? "").split(",").map((x) => parseInt(x, 10)).filter((n) => n > 0 && n <= 20);
  const groups = [...nums(q.get("long")).map((n) => ({ short: 0, long: n })), ...nums(q.get("short")).map((n) => ({ short: n, long: 0 }))];
  const done = [];
  for (const g of groups) {
    const e = await recordConfirm({ brand, lang: "zh", ...g }, { backfill: true });
    done.push({ short: g.short, long: g.long, ok: !!e });
  }
  return NextResponse.json({ done }, { headers: { "Cache-Control": "no-store" } });
}
