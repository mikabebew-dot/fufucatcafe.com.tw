/** 投票頁載入時查詢：是否登入、今天的網路票用了沒、手動輸入還能錯幾次 */
import { NextResponse, type NextRequest } from "next/server";
import { academySecret, lineConfig } from "@/lib/academy/session";
import { checkinClient } from "@/lib/checkin/store";
import { NO_STORE, bad, sessionOf, voteBrand } from "@/lib/vote/http";
import { onlineUsedToday, triesLeft, voteSecret } from "@/lib/vote/store";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const brand = voteBrand(req.nextUrl.searchParams.get("brand"));
  if (!brand) return bad("invalid");
  const available = Boolean(lineConfig() && academySecret() && voteSecret() && checkinClient());
  const s = available ? sessionOf(req) : undefined;
  if (!s) return NextResponse.json({ ok: true, available, loggedIn: false }, { headers: NO_STORE });
  try {
    const [used, left] = await Promise.all([onlineUsedToday(brand, s.pid), triesLeft(s.pid)]);
    return NextResponse.json({ ok: true, available, loggedIn: true, name: s.name, onlineLeft: used ? 0 : 1, triesLeft: left }, { headers: NO_STORE });
  } catch (e) {
    console.error("[vote] 讀取投票狀態失敗", e);
    return NextResponse.json({ ok: true, available, loggedIn: true, name: s.name, onlineLeft: 0, triesLeft: 0, error: true }, { headers: NO_STORE });
  }
}
