import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHead } from "@/components/blocks";
import { CatMatch } from "@/components/interactive/CatMatch";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { ADOPTION_BRAND } from "@/lib/constants";
import { load } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";
import type { FloorCat } from "@/lib/types";
import { MATCH_QUERY } from "@/sanity/lib/queries";

type Data = { cats: FloorCat[]; applyUrl?: string | null };
type Props = { params: Promise<{ locale: string; brand: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, brand } = (await params) as { locale: Locale; brand: string };
  if (brand !== ADOPTION_BRAND) return {};
  const t = await getTranslations({ locale, namespace: "interactive" });
  return pageMetadata({ locale, path: `/${brand}/match`, title: t("matchTitle"), description: t("matchIntro") });
}

/** 配對測驗：只有 NUKUNUKU（中途認養） */
export default async function MatchPage({ params }: Props) {
  const { locale, brand } = (await params) as { locale: Locale; brand: string };
  if (brand !== ADOPTION_BRAND) notFound();
  setRequestLocale(locale);
  const [d, t] = await Promise.all([load<Data>(MATCH_QUERY, locale), getTranslations()]);
  return (
    <>
      <PageHead title={t("interactive.matchTitle")} />
      <div className="wrap narrow">
        <CatMatch cats={d?.cats ?? []} applyUrl={d?.applyUrl} />
        <p style={{ marginTop: 20 }}><Link className="text-link" href={`/${brand}/adoption`}>{t("adoption.title")} →</Link></p>
      </div>
    </>
  );
}
