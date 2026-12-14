/**
 * 投票：POST { brand, source: "online", picks } 或 { brand, source: "ticket", token, picks }
 * picks 是 { 貓咪網址代稱: 票數 }，總數必須剛好等於這張票的票數。
 */
import { NextResponse, type NextRequest } from "next/server";
import { loadCheckin } from "@/lib/checkin/data";
import { NO_STORE, bad, jsonBody, sameOrigin, sessionOf, voteBrand } from "@/lib/vote/http";
import { cast, getTally, parsePicks } from "@/lib/vote/store";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const s = sessionOf(req);
  if (!s) return bad("login", 401);
  const b = await jsonBody(req);
  const brand = voteBrand(b?.brand);
  if (!b || !brand) return bad("invalid");
  const { cats } = await loadCheckin(brand);
  const picks = parsePicks(b.picks, new Set(cats.map((c) => c.slug)));
  if (!picks) return bad("invalid");
  const input =
    b.source === "online" ? ({ source: "online" } as const)
    : b.source === "ticket" && typeof b.token === "string" ? ({ source: "ticket", token: b.token } as const)
    : undefined;
  if (!input) return bad("invalid");
  try {
    const r = await cast(brand, s.pid, input, picks);
    if (!r.ok) return NextResponse.json(r, { status: 400, headers: NO_STORE });
    const t = await getTally(brand);
    return NextResponse.json({ ok: true, n: r.n, total: t?.total ?? 0, counts: t?.counts ?? {} }, { headers: NO_STORE });
  } catch (e) {
    console.error("[vote] 投票失敗", e);
    return bad("failed", 500);
  }
}
