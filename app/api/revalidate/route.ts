import { revalidatePath, revalidateTag } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";
import { parseBody } from "next-sanity/webhook";

/**
 * Sanity webhook：後台一按「發布」（或刪除），Sanity 就呼叫這裡，
 * 清掉官網已存好的頁面與資料，下一位訪客看到的就是最新內容。
 * 需要在 Vercel 設定環境變數 SANITY_REVALIDATE_SECRET，並在 Sanity 的 webhook 填同一組密鑰。
 */
export const dynamic = "force-dynamic";

const SANITY_TAG = "sanity";

export async function POST(req: NextRequest) {
  const secret = process.env.SANITY_REVALIDATE_SECRET;
  if (!secret) return NextResponse.json({ ok: false, error: "missing secret" }, { status: 500 });
  try {
    const { isValidSignature, body } = await parseBody<{ _type?: string }>(req, secret);
    if (!isValidSignature) return NextResponse.json({ ok: false, error: "invalid signature" }, { status: 401 });
    revalidateTag(SANITY_TAG);
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true, type: body?._type ?? null });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 400 });
  }
}
