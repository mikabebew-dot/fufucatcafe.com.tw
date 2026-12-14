/**
 * 人氣王排行榜（公開）：GET /api/vote?brand=fufu
 * 只有各貓票數與總票數，沒有任何投票人資料。
 */
import { NextResponse, type NextRequest } from "next/server";
import { bad, voteBrand } from "@/lib/vote/http";
import { campaignOf, getTally, phaseOf } from "@/lib/vote/store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const brand = voteBrand(req.nextUrl.searchParams.get("brand"));
  if (!brand) return bad("invalid");
  const c = campaignOf(brand)!;
  try {
    const t = await getTally(brand);
    if (!t) return bad("unconfigured", 503);
    return NextResponse.json(
      { ok: true, phase: phaseOf(c), start: c.start ?? null, end: c.end ?? null, total: t.total, counts: t.counts, bySource: t.bySource },
      { headers: { "Cache-Control": "public, s-maxage=5, stale-while-revalidate=30" } },
    );
  } catch (e) {
    console.error("[vote] 讀取票數失敗", e);
    return bad("failed", 500);
  }
}
