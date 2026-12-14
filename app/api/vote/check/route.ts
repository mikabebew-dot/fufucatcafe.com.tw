/**
 * 驗證票券或號碼：POST { brand, token } 或 { brand, code }
 * 回傳可以投幾票，以及之後投票要用的票券（簽章過，前端改不了票數）。
 */
import { NextResponse, type NextRequest } from "next/server";
import { NO_STORE, bad, jsonBody, sameOrigin, sessionOf, voteBrand } from "@/lib/vote/http";
import { checkCode, checkToken } from "@/lib/vote/store";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return bad("forbidden", 403);
  const s = sessionOf(req);
  if (!s) return bad("login", 401);
  const b = await jsonBody(req);
  const brand = voteBrand(b?.brand);
  if (!b || !brand) return bad("invalid");
  try {
    const r =
      typeof b.token === "string" ? await checkToken(brand, b.token)
      : typeof b.code === "string" && b.code.length <= 20 ? await checkCode(brand, s.pid, b.code)
      : undefined;
    if (!r) return bad("invalid");
    return NextResponse.json(r, { status: r.ok ? 200 : 400, headers: NO_STORE });
  } catch (e) {
    console.error("[vote] 驗證票券失敗", e);
    return bad("failed", 500);
  }
}
