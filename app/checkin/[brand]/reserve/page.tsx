import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { checkinLogo } from "@/lib/checkin/content";
import { brandOf, isBrand } from "@/lib/constants";
import { ReservePage } from "./ReservePage";

/** 入場頁「查看預約」開的頁面：接下來 1 小時內的預約（時間、姓氏、人數、手機後三碼） */
export function generateStaticParams() {
  return [{ brand: "fufu" }, { brand: "nukunuku" }];
}

export async function generateMetadata({ params }: { params: Promise<{ brand: string }> }): Promise<Metadata> {
  const { brand } = await params;
  return { title: isBrand(brand) ? `${brandOf(brand).name}｜預約` : "預約", robots: { index: false, follow: false } };
}

export default async function Page({ params }: { params: Promise<{ brand: string }> }) {
  const { brand } = await params;
  if (!isBrand(brand)) notFound();
  const b = brandOf(brand);
  return <ReservePage brand={brand} brandName={b.name} logo={checkinLogo(brand, b.logo)} />;
}
