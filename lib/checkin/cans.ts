import "server-only";
import { timingSafeEqual } from "node:crypto";
import { isBrand, type BrandId } from "@/lib/constants";
import { checkinClient, taipeiDate } from "./store";

/**
 * 店員登記捐罐（/checkin/<店>/cans）。
 * 店員輸入櫃檯密碼（Vercel 環境變數 CHECKIN_COUNTER_PIN）後，直接新增已發布的「捐罐紀錄」，官網捐罐牆幾秒內更新。
 * 只能送給 NUKUNUKU 的中途貓；只能刪除今天、同一家店登記的紀錄（登記錯時用）。
 */

export const FOSTER_FILTER = `_type == "cat" && brand == "nukunuku" && !(status in ["resident", "graduated"]) && !(_id in path("drafts.**"))`;

/** 密碼比對（櫃檯密碼 CHECKIN_COUNTER_PIN）；沒有設定時一律拒絕 */
export function pinOk(pin: unknown) {
  const real = process.env.CHECKIN_COUNTER_PIN;
  if (!real || typeof pin !== "string") return false;
  const a = Buffer.from(pin.trim());
  const b = Buffer.from(real);
  return a.length === b.length && timingSafeEqual(a, b);
}

export type FosterCat = { _id: string; name: string; status: string; thumb?: string };
export type Recent = { _id: string; date: string; donor: string; cans: number; cat?: string; hasPhoto: boolean; createdAt: string };

export async function fosterCats(): Promise<FosterCat[] | undefined> {
  const client = checkinClient();
  if (!client) return undefined;
  return client.fetch(
    `*[${FOSTER_FILTER}] | order(coalesce(order, 9999) asc, name.zh asc){ _id, "name": name.zh, status, "thumb": cover.asset->url + "?w=160&h=160&fit=crop&auto=format" }`,
  );
}

export async function recentDonations(brand: BrandId): Promise<Recent[] | undefined> {
  const client = checkinClient();
  if (!client) return undefined;
  return client.fetch(
    `*[_type == "canDonation" && brand == $brand && !(_id in path("drafts.**"))] | order(_createdAt desc)[0...15]{ _id, date, donor, cans, "cat": cat->name.zh, "hasPhoto": defined(photo.asset), "createdAt": _createdAt }`,
    { brand },
  );
}

export type DonationInput = { brand: BrandId; donor: string; cans: number; catId: string | null; message: string };

export function parseDonation(f: FormData): DonationInput | undefined {
  const brand = String(f.get("brand") ?? "");
  const donor = String(f.get("donor") ?? "").trim().slice(0, 20) || "匿名";
  const cans = Number(f.get("cans"));
  const catId = String(f.get("cat") ?? "") || null;
  const message = String(f.get("message") ?? "").trim().slice(0, 60);
  if (!isBrand(brand) || !Number.isInteger(cans) || cans < 1 || cans > 50) return undefined;
  if (catId && !/^[A-Za-z0-9_.-]{1,80}$/.test(catId)) return undefined;
  return { brand, donor, cans, catId, message };
}

export async function createDonation(input: DonationInput, photo: File | null) {
  const client = checkinClient();
  if (!client) return undefined;
  if (input.catId) {
    const ok = await client.fetch<boolean>(`count(*[_id == $id && ${FOSTER_FILTER}]) > 0`, { id: input.catId });
    if (!ok) throw new Error("not-foster");
  }
  let photoField: Record<string, unknown> | undefined;
  if (photo && photo.size > 0) {
    if (!/^image\/(jpeg|png|webp)$/.test(photo.type) || photo.size > 4_000_000) throw new Error("bad-photo");
    const asset = await client.assets.upload("image", Buffer.from(await photo.arrayBuffer()), {
      filename: `can-${input.brand}-${Date.now()}.jpg`,
      contentType: photo.type,
    });
    photoField = { _type: "imageWithAlt", asset: { _type: "reference", _ref: asset._id }, alt: { zh: "中途貓吃罐罐" } };
  }
  return client.create({
    _type: "canDonation",
    date: taipeiDate(),
    donor: input.donor,
    brand: input.brand,
    cans: input.cans,
    ...(input.catId ? { cat: { _type: "reference", _ref: input.catId } } : {}),
    ...(input.message ? { message: input.message } : {}),
    ...(photoField ? { photo: photoField } : {}),
  });
}

/** 刪除：只限今天、同一家店的紀錄 */
export async function deleteDonation(brand: BrandId, id: string) {
  const client = checkinClient();
  if (!client) return undefined;
  if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) return false;
  const doc = await client.fetch<{ brand: string; date: string } | null>(`*[_id == $id && _type == "canDonation"][0]{ brand, date }`, { id });
  if (!doc || doc.brand !== brand || doc.date !== taipeiDate()) return false;
  await client.delete(id);
  return true;
}
