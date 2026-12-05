import { getTranslations } from "next-intl/server";
import { CanShelf, type ShelfCan } from "@/components/CanShelf";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { load, todayTaipei } from "@/lib/data";
import { DONATIONS_QUERY } from "@/sanity/lib/queries";

const SLOTS = 30;

type Data = {
  page: { monthlyGoal?: number; pointsNote?: string } | null;
  items: { date: string; donor?: string; cans: number; cat?: { name?: string } | null }[];
};

/** 捐罐牆主視覺（總數、本月目標、罐罐架）。捐罐牆頁與 NUKUNUKU 頁共用 */
export async function CanWall({ locale, link = false, title }: { locale: Locale; link?: boolean; title?: string }) {
  const [d, t, tn] = await Promise.all([load<Data>(DONATIONS_QUERY, locale), getTranslations("donations"), getTranslations("nav")]);
  const items = d?.items ?? [];
  const goal = Math.max(1, d?.page?.monthlyGoal ?? SLOTS);
  const today = todayTaipei();
  const ym = today.slice(0, 7);
  const total = items.reduce((s, x) => s + (x.cans || 0), 0);
  const monthItems = items.filter((x) => x.date.startsWith(ym));
  const month = monthItems.reduce((s, x) => s + (x.cans || 0), 0);
  const nf = new Intl.NumberFormat(locale);
  const fmtDate = (s: string) => `${+s.slice(5, 7)}/${+s.slice(8, 10)}`;

  // 一罐一格：本月的捐罐依時間先後展開成一罐一罐，最多 30 格
  const cans: ShelfCan[] = [];
  for (const x of [...monthItems].reverse()) {
    for (let k = 0; k < (x.cans || 0) && cans.length < SLOTS; k++) {
      cans.push({ cat: x.cat?.name ?? t("fosterCats"), donor: x.donor, date: fmtDate(x.date) });
    }
  }

  return (
    <section className="donate-hero" data-brand="nukunuku">
      <div>
        {title && <h2 className="donate-title">{title}</h2>}
        <p className="label">{t("total")}</p>
        <p className="big tabular">{nf.format(total)}<small>{t("unit", { count: "" }).trim()}</small></p>
        <div className="goal">
          <div className="row">
            <span>{t("monthGoal", { month: +ym.slice(5) })}</span>
            <span className="tabular">{nf.format(month)} / {t("unit", { count: nf.format(goal) })}</span>
          </div>
          <div className="meter"><i style={{ width: `${Math.min(100, (month / goal) * 100)}%` }} /></div>
        </div>
        {d?.page?.pointsNote && <p className="points-note">{d.page.pointsNote}</p>}
        {link && <p style={{ marginTop: 16 }}><Link className="btn donate-btn" href="/donations">{tn("donations")} →</Link></p>}
      </div>
      <CanShelf cans={cans} label={t("shelf")} hint={t("tapHint")} />
    </section>
  );
}
