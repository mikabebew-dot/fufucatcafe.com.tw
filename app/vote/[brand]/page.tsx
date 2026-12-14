import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brandOf, isBrand } from "@/lib/constants";
import { loadCheckin } from "@/lib/checkin/data";
import { campaignOf, phaseOf } from "@/lib/vote/store";
import { VoteBoard } from "./VoteBoard";

// 貓咪照片與名字跟官網後台同步，最多 60 秒更新一次
export const revalidate = 60;

export function generateStaticParams() {
  return [{ brand: "fufu" }];
}

export async function generateMetadata({ params }: { params: Promise<{ brand: string }> }): Promise<Metadata> {
  const { brand } = await params;
  const c = isBrand(brand) ? campaignOf(brand) : undefined;
  return {
    title: c ? `${c.title}｜${brandOf(c.brand).official}` : "店貓人氣王",
    description: "來 FUFU CAT CAFE 替你最喜歡的店貓投票！用 LINE 登入每天可以投一票，來店消費、購買文創商品還能多拿票。",
  };
}

export default async function VotePage({ params }: { params: Promise<{ brand: string }> }) {
  const { brand } = await params;
  if (!isBrand(brand)) notFound();
  const c = campaignOf(brand);
  if (!c) notFound();
  const data = await loadCheckin(brand);
  return (
    <VoteBoard
      brand={brand}
      title={c.title}
      phase={phaseOf(c)}
      start={c.start ?? null}
      end={c.end ?? null}
      logo={brandOf(brand).logo}
      cats={data.cats.map((x) => ({ slug: x.slug, name: x.name, summary: x.summary, photo: x.photo }))}
    />
  );
}
