import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { isBrand, type BrandId } from "@/lib/constants";
import { SESSION_COOKIE, readSession } from "@/lib/academy/session";
import { campaignOf } from "./store";

export const NO_STORE = { "Cache-Control": "no-store" };

export const sameOrigin = (req: NextRequest) => {
  const origin = req.headers.get("origin");
  return !origin || origin === req.nextUrl.origin;
};

export const bad = (error: string, status = 400) => NextResponse.json({ ok: false, reason: error }, { status, headers: NO_STORE });

/** 有投票活動的店才接受 */
export const voteBrand = (v: unknown): BrandId | undefined =>
  typeof v === "string" && isBrand(v) && campaignOf(v) ? v : undefined;

export const sessionOf = (req: NextRequest) => readSession(req.cookies.get(SESSION_COOKIE)?.value);

export async function jsonBody(req: NextRequest): Promise<Record<string, unknown> | undefined> {
  try {
    const b = await req.json();
    return b && typeof b === "object" ? (b as Record<string, unknown>) : undefined;
  } catch {
    return undefined;
  }
}
