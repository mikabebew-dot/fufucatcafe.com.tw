import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHead } from "@/components/blocks";
import { FloorMap } from "@/components/interactive/FloorMap";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { ADOPTION_BRAND } from "@/lib/constants";
import { load } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";
import type { FloorCat } from "@/lib/types";
import { FLOORS_QUERY } from "@/sanity/lib/queries";

type Props = { params: Promise<{ locale: string; brand: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, brand } = (await params) as { locale: Locale; brand: string };
  if (brand !== ADOPTION_BRAND) return {};
  const t = await getTranslations({ locale, namespace: "interactive" });
  return pageMetadata({ locale, path: `/${brand}/floors`, title: t("floorTitle"), description: t("floorIntro") });
}

/** NUKUNUKU 樓層地圖（獨立頁，給選單連結用；首頁也有同一個地圖） */
export default async function FloorsPage({ params }: Props) {
  const { locale, brand } = (await params) as { locale: Locale; brand: string };
  if (brand !== ADOPTION_BRAND) notFound();
  setRequestLocale(locale);
  const [cats, t] = await Promise.all([load<FloorCat[]>(FLOORS_QUERY, locale), getTranslations()]);
  return (
    <>
      <PageHead title={t("interactive.floorTitle")} intro={t("interactive.floorIntro")} />
      <div className="wrap">
        {cats?.length ? <FloorMap cats={cats} /> : <p className="notice">{t("cats.empty")}</p>}
        <p style={{ marginTop: 20 }}><Link className="text-link" href={`/${brand}/match`}>{t("interactive.matchCta")} →</Link></p>
      </div>
    </>
  );
}
