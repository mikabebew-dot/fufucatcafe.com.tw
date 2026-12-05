import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHead } from "@/components/blocks";
import { SanityImage } from "@/components/SanityImage";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { BRANDS, isBrand, type BrandId } from "@/lib/constants";
import { load, todayTaipei } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";
import type { Img, Seo } from "@/lib/types";
import { DONATIONS_QUERY } from "@/sanity/lib/queries";

type Item = {
  _id: string;
  date: string;
  donor?: string;
  brand: BrandId;
  cans: number;
  message?: string;
  cat?: { name?: string; brand?: string; slug?: string } | null;
  photo?: Img;
};
type Data = {
  page: { title?: string; intro?: string; monthlyGoal?: number; pointsNote?: string; seo?: Seo } | null;
  items: Item[];
};
type Props = { params: Promise<{ locale: string }>; searchParams: Promise<{ shop?: string }> };

const LOG_LIMIT = 60;
const SLOTS = 30;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const [d, t] = await Promise.all([load<Data>(DONATIONS_QUERY, locale, {}, { stega: false }), getTranslations({ locale, namespace: "donations" })]);
  return pageMetadata({
    locale,
    path: "/donations",
    title: d?.page?.seo?.title || d?.page?.title || t("title"),
    description: d?.page?.seo?.description || d?.page?.intro || t("intro"),
    image: d?.page?.seo?.image,
    noIndex: d?.page?.seo?.noIndex,
  });
}

/** 罐罐架：本月每捐一份就放上一罐，排滿 = 達成目標 */
function Shelf({ filled, label }: { filled: number; label: string }) {
  const W = 600, H = 330, rows = 3, per = SLOTS / rows, pad = 18;
  const rowH = (H - pad * 2) / rows, slotW = (W - pad * 2) / per;
  const cw = slotW * 0.74, ch = Math.min(rowH * 0.64, cw * 1.3);
  return (
    <svg className="can-shelf" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {Array.from({ length: rows }, (_, r) => {
        const base = pad + rowH * (r + 1) - 10;
        return (
          <g key={r}>
            <rect x={pad} y={base} width={W - pad * 2} height={10} rx={4} className="board" />
            {Array.from({ length: per }, (_, i) => {
              const order = (rows - 1 - r) * per + i; // 從最下層開始放
              const x = pad + slotW * i + (slotW - cw) / 2, y = base - ch;
              if (order >= filled) {
                return <rect key={i} x={x} y={y} width={cw} height={ch} rx={cw * 0.16} className="slot" />;
              }
              return (
                <g key={i} className="can" style={{ animationDelay: `${order * 35}ms` }}>
                  <rect x={x} y={y} width={cw} height={ch} rx={cw * 0.16} className="tin" />
                  <rect x={x} y={y + ch * 0.3} width={cw} height={ch * 0.42} className={order % 3 ? "label-a" : "label-b"} />
                  <ellipse cx={x + cw / 2} cy={y + ch * 0.51} rx={cw * 0.2} ry={ch * 0.1} className="tin" />
                  <rect x={x} y={y} width={cw} height={ch * 0.1} rx={cw * 0.08} className="lid" />
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}

export default async function DonationsPage({ params, searchParams }: Props) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const requested = (await searchParams).shop;
  const shop = requested && isBrand(requested) ? requested : null;
  const [d, t] = await Promise.all([load<Data>(DONATIONS_QUERY, locale), getTranslations("donations")]);

  const items = d?.items ?? [];
  const goal = Math.max(1, d?.page?.monthlyGoal ?? 100);
  const today = todayTaipei();
  const ym = today.slice(0, 7);
  const sum = (list: Item[]) => list.reduce((s, x) => s + (x.cans || 0), 0);
  const total = sum(items);
  const month = sum(items.filter((x) => x.date.startsWith(ym)));
  // 有捐就至少放上一罐（目標 100 罐、30 格時，1 罐只佔 0.3 格，四捨五入會變 0）
  const filled = Math.min(SLOTS, Math.ceil((month / goal) * SLOTS));
  const nf = new Intl.NumberFormat(locale);

  const byCat = new Map<string, { name: string; href?: string; n: number }>();
  for (const x of items) {
    const key = x.cat?.slug ?? "_";
    const prev = byCat.get(key) ?? { name: x.cat?.name ?? t("fosterCats"), href: x.cat?.slug ? `/nukunuku/cats/${x.cat.slug}` : undefined, n: 0 };
    prev.n += x.cans || 0;
    byCat.set(key, prev);
  }
  const cats = [...byCat.values()].sort((a, b) => b.n - a.n);
  const max = cats[0]?.n || 1;

  const log = items.filter((x) => !shop || x.brand === shop).slice(0, LOG_LIMIT);
  const photos = items.filter((x) => x.photo?.asset).slice(0, 6);
  const fmtDate = (s: string) => {
    const [y, m, dd] = s.split("-");
    return y === today.slice(0, 4) ? `${+m}/${+dd}` : `${y}/${+m}/${+dd}`;
  };
  const brandName = (id: string) => BRANDS.find((b) => b.id === id)?.name ?? id;

  return (
    <>
      <PageHead title={d?.page?.title || t("title")} intro={d?.page?.intro || t("intro")} />
      <div className="wrap donations" data-brand="nukunuku">
        <section className="donate-hero">
          <div>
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
          </div>
          <Shelf filled={filled} label={t("shelf")} />
        </section>

        {photos.length > 0 && (
          <section className="section">
            <div className="donate-photos">
              {photos.map((x) => (
                <figure key={x._id}>
                  <div className="img"><SanityImage image={x.photo} fill sizes="(max-width: 768px) 50vw, 33vw" /></div>
                  <figcaption>{x.cat?.name ?? t("fosterCats")}・{x.donor || "—"}{x.message ? `：${x.message}` : ""}</figcaption>
                </figure>
              ))}
            </div>
          </section>
        )}

        <section className="section donate-cols">
          <div>
            <div className="section-head"><h2>{t("byCat")}</h2></div>
            {cats.length ? (
              <ul className="can-bars">
                {cats.map((c) => (
                  <li key={c.name}>
                    {c.href ? <Link href={c.href}>{c.name}</Link> : <span>{c.name}</span>}
                    <span className="bar"><i style={{ width: `${(c.n / max) * 100}%` }} /></span>
                    <span className="n tabular">{t("unit", { count: nf.format(c.n) })}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="notice">{t("empty")}</p>
            )}
          </div>
          <div>
            <div className="section-head"><h2>{t("log")}</h2></div>
            <nav className="filters" aria-label={t("log")}>
              <Link href="/donations" aria-current={!shop ? "page" : undefined}>{t("all")}</Link>
              {BRANDS.map((b) => (
                <Link key={b.id} href={`/donations?shop=${b.id}`} aria-current={shop === b.id ? "page" : undefined}>{b.name}</Link>
              ))}
            </nav>
            {log.length ? (
              <table className="can-log">
                <thead>
                  <tr><th>{t("colDate")}</th><th>{t("colDonor")}</th><th>{t("colShop")}</th><th>{t("colCat")}</th><th className="num">{t("colCans")}</th></tr>
                </thead>
                <tbody>
                  {log.map((x) => (
                    <tr key={x._id}>
                      <td className="date tabular" data-l={t("colDate")}>{fmtDate(x.date)}</td>
                      <td data-l={t("colDonor")}>{x.donor || "—"}{x.message && <span className="msg">{x.message}</span>}</td>
                      <td data-l={t("colShop")}><span className={`chip ${x.brand}`} style={{ marginLeft: 0 }}>{brandName(x.brand)}</span></td>
                      <td data-l={t("colCat")}>{x.cat?.name ?? t("fosterCats")}</td>
                      <td className="num tabular" data-l={t("colCans")}>{t("unit", { count: nf.format(x.cans) })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="notice">{t("empty")}</p>
            )}
            <p className="small muted" style={{ marginTop: 12 }}>
              {items.length > LOG_LIMIT && <>{t("more", { count: LOG_LIMIT })}　</>}{t("privacy")}
            </p>
          </div>
        </section>

        <section className="section">
          <div className="panel">
            <div className="section-head"><h2>{t("howTitle")}</h2></div>
            <ol className="steps">
              <li><span className="num">1</span><div><b>{t("step1")}</b><p>{t("step1Text", { fufu: BRANDS[0].line, nuku: BRANDS[1].line })}</p></div></li>
              <li><span className="num">2</span><div><b>{t("step2")}</b><p>{t("step2Text")}</p></div></li>
              <li><span className="num">3</span><div><b>{t("step3")}</b><p>{t("step3Text")}</p></div></li>
            </ol>
            <p style={{ marginTop: 20 }}><Link className="text-link" href="/nukunuku/adoption">{t("meetCats")} →</Link></p>
          </div>
        </section>
      </div>
    </>
  );
}
