import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { BrandNav } from "@/components/BrandNav";
import { routing } from "@/i18n/routing";
import { BRANDS, isBrand } from "@/lib/constants";

// 只開放 /fufu 與 /nukunuku（其他品牌名稱由下方 notFound 擋掉）
// 設為 true，讓後台新增的貓咪個人頁（/fufu/cats/新貓）不用重新部署也能開
export const dynamicParams = true;
export function generateStaticParams() {
  return routing.locales.flatMap((locale) => BRANDS.map((b) => ({ locale, brand: b.id })));
}

/** 品牌區：套用該品牌的色票與字體（data-brand） */
export default async function BrandLayout({ children, params }: { children: ReactNode; params: Promise<{ brand: string }> }) {
  const { brand } = await params;
  if (!isBrand(brand)) notFound();
  return (
    <div data-brand={brand} style={{ background: "var(--ground)", color: "var(--ink)" }}>
      <BrandNav brand={brand} />
      {children}
    </div>
  );
}
