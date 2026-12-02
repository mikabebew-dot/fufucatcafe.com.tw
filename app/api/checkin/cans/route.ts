/**
 * 店員登記捐罐 API（都需要櫃檯密碼 CHECKIN_COUNTER_PIN）
 * GET    ?brand=  標頭 x-staff-pin → 中途貓清單與這家店最近的紀錄
 * POST   multipart（pin, brand, donor, cans, cat, message, photo）→ 新增並發布一筆捐罐紀錄
 * DELETE { pin, brand, id } → 刪除今天、同一家店登記的紀錄
 */
import { NextResponse, type NextRequest } from "next/server";
import { isBrand } from "@/lib/constants";
import { createDonation, deleteDonation, fosterCats, parseDonation, pinOk, recentDonations } from "@/lib/checkin/cans";

export const dynamic = "force-dynamic";
const NO_STORE = { "Cache-Control": "no-store" };
const sameOrigin = (req: NextRequest) => {
  const origin = req.headers.get("origin");
  return !origin || origin === req.nextUrl.origin;
};
/** 密碼錯誤時稍等一下再回應，降低亂猜的速度 */
const denied = async () => {
  await new Promise((r) => setTimeout(r, 1200));
  return NextResponse.json({ error: "pin" }, { status: 401 });
};

export async function GET(req: NextRequest) {
  const brand = req.nextUrl.searchParams.get("brand") ?? "";
  if (!isBrand(brand)) return NextResponse.json({ error: "invalid" }, { status: 400 });
  if (!pinOk(req.headers.get("x-staff-pin"))) return denied();
  try {
    const [cats, recent] = await Promise.all([fosterCats(), recentDonations(brand)]);
    if (!cats || !recent) return NextResponse.json({ error: "unconfigured" }, { status: 503 });
    return NextResponse.json({ cats, recent }, { headers: NO_STORE });
  } catch (e) {
    console.error("[cans] 讀取失敗", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  if (!pinOk(form.get("pin"))) return denied();
  const input = parseDonation(form);
  if (!input) return NextResponse.json({ error: "invalid" }, { status: 400 });
  const photo = form.get("photo");
  try {
    const doc = await createDonation(input, photo instanceof File ? photo : null);
    if (!doc) return NextResponse.json({ error: "unconfigured" }, { status: 503 });
    return NextResponse.json({ saved: true, id: doc._id }, { headers: NO_STORE });
  } catch (e) {
    const msg = e instanceof Error ? e.message : "";
    if (msg === "not-foster" || msg === "bad-photo") return NextResponse.json({ error: msg }, { status: 400 });
    console.error("[cans] 新增失敗", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!sameOrigin(req)) return NextResponse.json({ error: "forbidden" }, { status: 403 });
  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }
  if (!pinOk(b.pin)) return denied();
  if (typeof b.brand !== "string" || !isBrand(b.brand) || typeof b.id !== "string") return NextResponse.json({ error: "invalid" }, { status: 400 });
  try {
    const ok = await deleteDonation(b.brand, b.id);
    if (ok === undefined) return NextResponse.json({ error: "unconfigured" }, { status: 503 });
    if (!ok) return NextResponse.json({ error: "not-allowed" }, { status: 403 });
    return NextResponse.json({ deleted: true });
  } catch (e) {
    console.error("[cans] 刪除失敗", e);
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
}
