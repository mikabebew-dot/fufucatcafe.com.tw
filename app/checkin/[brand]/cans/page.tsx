import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BRANDS, brandOf, isBrand } from "@/lib/constants";
import { CansForm } from "./CansForm";

export function generateStaticParams() {
  return BRANDS.map((b) => ({ brand: b.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ brand: string }> }): Promise<Metadata> {
  const { brand } = await params;
  return { title: isBrand(brand) ? `${brandOf(brand).name}｜登記捐罐` : "登記捐罐" };
}

export default async function CansPage({ params }: { params: Promise<{ brand: string }> }) {
  const { brand } = await params;
  if (!isBrand(brand)) notFound();
  const b = brandOf(brand);
  return <CansForm brand={brand} brandName={b.name} logo={b.logo} />;
}
