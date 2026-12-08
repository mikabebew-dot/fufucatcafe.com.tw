import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { CatGallery } from "@/components/interactive/CatGallery";
import { CatMatch } from "@/components/interactive/CatMatch";
import { FloorMap } from "@/components/interactive/FloorMap";
import type { Locale } from "@/i18n/routing";
import { ADOPTION_BRAND } from "@/lib/constants";
import { load } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";
import type { FloorCat } from "@/lib/types";
import { PLAY_QUERY } from "@/sanity/lib/queries";

type Data = { floorCats: FloorCat[]; matchCats: FloorCat[]; allCats: FloorCat[]; applyUrl?: string | null };
type Props = { params: Promise<{ locale: string; brand: string }> };
const FORTUNE = "https://aimao-fortune.vercel.app";

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, brand } = (await params) as { locale: Locale; brand: string };
  if (brand !== ADOPTION_BRAND) return {};
  const t = await getTranslations({ locale, namespace: "interactive" });
  return pageMetadata({ locale, path: `/${brand}/floors`, title: t("floorTitle"), description: t("playHeroText") });
}

/** 滾動式互動頁（依試玩版排版）：主視覺 → 靈籤 → 樓層地圖 → 配對測驗 → 貓咪圖鑑 */
export default async function FloorsPage({ params }: Props) {
  const { locale, brand } = (await params) as { locale: Locale; brand: string };
  if (brand !== ADOPTION_BRAND) notFound();
  setRequestLocale(locale);
  const [d, t] = await Promise.all([load<Data>(PLAY_QUERY, locale), getTranslations("interactive")]);
  const chips = [
    { href: "#fortune", label: t("chipFortune") },
    { href: "#floors", label: t("chipFloors") },
    { href: "#quiz", label: t("chipQuiz") },
    { href: "#cats", label: t("chipCats") },
  ];

  return (
    <div className="play-page">
      {/* 主視覺 */}
      <section className="pg-band pg-hero">
        <div className="pg-wrap pg-hero-grid">
          <div>
            <h1>{t("playHeroTitle")}</h1>
            <p>{t("playHeroText")}</p>
            <div className="pg-chips">{chips.map((c) => <a key={c.href} href={c.href}>{c.label}</a>)}</div>
          </div>
          <svg viewBox="0 0 400 320" aria-hidden="true">
            <ellipse cx="200" cy="300" rx="170" ry="14" fill="#000" opacity=".15" />
            <rect x="70" y="40" width="260" height="256" rx="14" fill="#f6ecdf" />
            <polygon points="56,52 200,0 344,52" fill="#1f4a3b" />
            <g fill="#fbd9cc">
              <rect x="90" y="64" width="220" height="50" rx="8" /><rect x="90" y="122" width="220" height="50" rx="8" />
              <rect x="90" y="180" width="220" height="50" rx="8" /><rect x="90" y="238" width="220" height="50" rx="8" />
            </g>
            <g className="pg-svg-num" fill="#e2502f"><text x="100" y="96">5F</text><text x="100" y="154">4F</text><text x="100" y="212">3F</text><text x="100" y="270">2F</text></g>
            <defs>
              <g id="pg-pk"><path d="M0 22 L4 4 L14 14 L26 14 L36 4 L40 22 Q40 38 20 38 Q0 38 0 22Z" /><circle cx="13" cy="24" r="2.6" fill="#2b1d14" /><circle cx="27" cy="24" r="2.6" fill="#2b1d14" /></g>
            </defs>
            <use href="#pg-pk" x="200" y="76" fill="#3a3a3a" /><use href="#pg-pk" x="250" y="134" fill="#e8a25a" />
            <use href="#pg-pk" x="150" y="192" fill="#8a6a4d" /><use href="#pg-pk" x="230" y="192" fill="#f1e4d0" />
            <use href="#pg-pk" x="180" y="250" fill="#6b6b6b" /><use href="#pg-pk" x="262" y="250" fill="#2b2b2b" />
          </svg>
        </div>
      </section>

      {/* 努酷貓靈籤 */}
      <section className="pg-band" id="fortune">
        <div className="pg-wrap">
          <h2>{t("fortuneTitle")}</h2>
          <p className="pg-lead">{t("fortuneLead")}</p>
          <div className="pg-ft">
            <a className="pg-tube" href={FORTUNE} target="_blank" rel="noopener noreferrer" aria-label={t("fortuneGame")}>
              <span className="st" style={{ left: 52 }} /><span className="st" style={{ left: 66, height: 100 }} />
              <span className="st" style={{ left: 80 }} /><span className="st" style={{ left: 94, height: 96 }} />
              <span className="body" />
            </a>
            <div className="pg-slip">
              <div className="no">{t("fortuneTag")}</div>
              <h3>{t("fortuneGame")}</h3>
              <ul><li>{t("fortuneF1")}</li><li>{t("fortuneF2")}</li><li>{t("fortuneF3")}</li></ul>
              <a className="pg-btn" href={FORTUNE} target="_blank" rel="noopener noreferrer">{t("fortuneBtn")} ↗</a>
            </div>
          </div>
          <p className="pg-note">{t("fortuneNote")}</p>
        </div>
      </section>

      {/* 樓層地圖 */}
      <section className="pg-band pg-alt" id="floors">
        <div className="pg-wrap">
          <h2>{t("floorTitle")}</h2>
          <p className="pg-lead">{t("floorIntro")}</p>
          <FloorMap cats={d?.floorCats ?? []} />
        </div>
      </section>

      {/* 配對測驗 */}
      <section className="pg-band" id="quiz">
        <div className="pg-wrap">
          <h2>{t("matchTitle")}</h2>
          <p className="pg-lead">{t("matchIntro")}</p>
          <div className="pg-quiz"><CatMatch cats={d?.matchCats ?? []} applyUrl={d?.applyUrl} /></div>
        </div>
      </section>

      {/* 貓咪圖鑑 */}
      <section className="pg-band pg-alt" id="cats">
        <div className="pg-wrap">
          <h2>{t("galleryTitle")}</h2>
          <p className="pg-lead">{t("galleryLead")}</p>
          <CatGallery cats={d?.allCats ?? []} />
        </div>
      </section>
    </div>
  );
}
