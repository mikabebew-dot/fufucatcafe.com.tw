/**
 * NUKUNUKU 櫃檯看板的「桌曆自取」名單（貓七 2027 桌曆）
 * 訂單存在協會網站（nukucatlove），這裡由伺服器帶 COUNTER_KEY 轉接，密鑰不會出現在瀏覽器
 * GET              已確認收款、選自取、還沒取貨的訂單
 * POST { id }      店員按「已取貨」
 */
import { NextResponse, type NextRequest } from "next/server";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const BASE = process.env.NUKU_SITE_URL || "https://nukucatlove.fufucatcafe.com.tw";

async function forward(init?: RequestInit) {
  const key = process.env.COUNTER_KEY;
  if (!key) return NextResponse.json({ error: "unconfigured" }, { status: 503 });
  try {
    const res = await fetch(`${BASE}/api/counter/calendar`, {
      ...init,
      cache: "no-store",
      headers: { "Content-Type": "application/json", "x-counter-key": key },
    });
    const j = await res.json().catch(() => ({}));
    return NextResponse.json(j, { status: res.status, headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: "unreachable" }, { status: 502 });
  }
}

export async function GET() {
  return forward();
}

export async function POST(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return NextResponse.json({ error: "invalid" }, { status: 403 });
  const d = (await req.json().catch(() => ({}))) as { id?: unknown };
  const id = Number(d.id);
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: "invalid" }, { status: 400 });
  return forward({ method: "POST", body: JSON.stringify({ id }) });
}
