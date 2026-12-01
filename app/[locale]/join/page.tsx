import type { Metadata } from "next";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Untranslated } from "@/components/blocks";
import { SanityImage } from "@/components/SanityImage";
import type { Locale } from "@/i18n/routing";
import { load } from "@/lib/data";
import { pageMetadata } from "@/lib/seo";
import type { Img, Seo } from "@/lib/types";
import { JOIN_QUERY } from "@/sanity/lib/queries";

type Item = { _key: string; text?: string };
type Data = {
  title?: string;
  intro?: string;
  cover?: Img;
  points?: { _key: string; title?: string; body?: string; image?: Img }[];
  facts?: { _key: string; value?: string; label?: string }[];
  day?: { _key: string; time?: string; title?: string; body?: string }[];
  legalBenefits?: Item[];
  extraBenefits?: Item[];
  gradesIntro?: string;
  grades?: { _key: string; level?: string; text?: string }[];
  faqs?: { _key: string; question?: string; answer?: string }[];
  status?: string;
  duties?: Item[];
  jobs?: { _key: string; label?: string; partTime?: string; fullTime?: string }[];
  applySteps?: Item[];
  applyUrl?: string;
  translated?: boolean;
  seo?: Seo;
} | null;
type Props = { params: Promise<{ locale: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale } = (await params) as { locale: Locale };
  const [d, t] = await Promise.all([load<Data>(JOIN_QUERY, locale, {}, { stega: false }), getTranslations({ locale, namespace: "nav" })]);
  return pageMetadata({
    locale,
    path: "/join",
    title: d?.seo?.title || d?.title || t("join"),
    description: d?.seo?.description || d?.intro,
    image: d?.seo?.image ?? d?.cover,
    noIndex: d?.seo?.noIndex,
    untranslated: d?.translated === false,
  });
}

export default async function JoinPage({ params }: Props) {
  const { locale } = (await params) as { locale: Locale };
  setRequestLocale(locale);
  const [d, t] = await Promise.all([load<Data>(JOIN_QUERY, locale), getTranslations()]);
  const title = d?.title || t("nav.join");

  const toc = [
    { id: "points", label: t("join.point"), show: !!d?.points?.length },
    { id: "facts", label: t("join.facts"), show: !!d?.facts?.length },
    { id: "day", label: t("join.day"), show: !!d?.day?.length },
    { id: "benefits", label: t("join.benefits"), show: !!(d?.legalBenefits?.length || d?.extraBenefits?.length || d?.grades?.length) },
    { id: "faq", label: t("join.faq"), show: !!d?.faqs?.length },
    { id: "openings", label: t("join.openings"), show: true },
  ].filter((x) => x.show);

  const applyButton = d?.applyUrl ? (
    <a className="btn join-apply" href={d.applyUrl} target="_blank" rel="noopener noreferrer">
      {t("join.apply")} ↗
    </a>
  ) : null;

  return (
    <div className="join">
      {/* 開頭 */}
      <header className="wrap join-hero">
        {d?.cover?.asset && (
          <div className="join-hero-img">
            <SanityImage image={d.cover} fill sizes="(max-width: 1180px) 100vw, 1180px" priority />
          </div>
        )}
        <div className="join-hero-text">
          <p className="join-eyebrow">RECRUIT</p>
          <h1>{title}</h1>
          {d?.intro && <p className="join-intro">{d.intro}</p>}
        </div>
      </header>

      <div className="wrap">
        <Untranslated show={d?.translated === false} />
        {toc.length > 1 && (
          <nav className="join-toc" aria-label={t("join.contents")}>
            {toc.map((x) => <a key={x.id} href={`#${x.id}`}>{x.label}</a>)}
          </nav>
        )}
      </div>

      {/* 重點 Point 01–05 */}
      {!!d?.points?.length && (
        <section id="points" className="wrap section join-points">
          {d.points.map((p, i) => (
            <article key={p._key} className={`join-point${i % 2 ? " flip" : ""}`}>
              <div className="join-point-img">
                {p.image?.asset ? <SanityImage image={p.image} fill sizes="(max-width: 799px) 100vw, 50vw" /> : <span aria-hidden="true">🐾</span>}
              </div>
              <div className="join-point-text">
                <p className="join-point-num">Point {String(i + 1).padStart(2, "0")}</p>
                <h2>{p.title}</h2>
                {p.body && <p className="join-body">{p.body}</p>}
              </div>
            </article>
          ))}
        </section>
      )}

      {/* 我們的小檔案 */}
      {!!d?.facts?.length && (
        <section id="facts" className="wrap section">
          <h2 className="join-h2">{t("join.facts")}</h2>
          <ul className="join-facts">
            {d.facts.map((f) => (
              <li key={f._key}>
                <b>{f.value}</b>
                {f.label && <span>{f.label}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 夥伴的一天 */}
      {!!d?.day?.length && (
        <section id="day" className="wrap section">
          <h2 className="join-h2">{t("join.day")}</h2>
          <ol className="join-day">
            {d.day.map((x) => (
              <li key={x._key}>
                {x.time && <span className="join-time">{x.time}</span>}
                <div>
                  <h3>{x.title}</h3>
                  {x.body && <p className="join-body">{x.body}</p>}
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {/* 福利與制度 */}
      {(!!d?.legalBenefits?.length || !!d?.extraBenefits?.length || !!d?.grades?.length) && (
        <section id="benefits" className="wrap section">
          <h2 className="join-h2">{t("join.benefits")}</h2>
          <div className="join-benefits">
            {!!d?.legalBenefits?.length && (
              <div className="card join-card">
                <h3>{t("join.legal")}</h3>
                <ul>{d.legalBenefits.map((b) => <li key={b._key}>{b.text}</li>)}</ul>
              </div>
            )}
            {!!d?.extraBenefits?.length && (
              <div className="card join-card">
                <h3>{t("join.extra")}</h3>
                <ul>{d.extraBenefits.map((b) => <li key={b._key}>{b.text}</li>)}</ul>
              </div>
            )}
          </div>
          {!!d?.grades?.length && (
            <div className="join-grades">
              <h3>{t("join.grades")}</h3>
              {d.gradesIntro && <p className="join-body">{d.gradesIntro}</p>}
              <ol>
                {d.grades.map((g) => (
                  <li key={g._key}>
                    <b>{g.level}</b>
                    <span>{g.text}</span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>
      )}

      {/* 常見問題 */}
      {!!d?.faqs?.length && (
        <section id="faq" className="wrap narrow section">
          <h2 className="join-h2">{t("join.faq")}</h2>
          <div className="faq-list">
            {d.faqs.map((f) => (
              <details key={f._key}>
                <summary>{f.question}</summary>
                <p className="answer">{f.answer}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      {/* 招募資訊 */}
      <section id="openings" className="wrap section">
        <h2 className="join-h2">{t("join.openings")}</h2>
        {d?.status && <p className="notice join-status">{d.status}</p>}
        {!!d?.duties?.length && (
          <ul className="join-duties">{d.duties.map((x) => <li key={x._key}>{x.text}</li>)}</ul>
        )}
        {!!d?.jobs?.length && (
          <div className="table-box" style={{ marginTop: 20 }}>
            <table className="price-table join-table">
              <thead>
                <tr>
                  <th scope="col">{t("join.item")}</th>
                  <th scope="col">{t("join.partTime")}</th>
                  <th scope="col">{t("join.fullTime")}</th>
                </tr>
              </thead>
              <tbody>
                {d.jobs.map((r) => (
                  <tr key={r._key}>
                    <th scope="row">{r.label}</th>
                    <td>{r.partTime}</td>
                    <td>{r.fullTime}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {!!d?.applySteps?.length && (
          <>
            <h3 className="join-h3">{t("join.howToApply")}</h3>
            <ol className="steps">
              {d.applySteps.map((s, i) => (
                <li key={s._key}>
                  <span className="num" aria-hidden="true">{i + 1}</span>
                  <div><b>{s.text}</b></div>
                </li>
              ))}
            </ol>
          </>
        )}
        {applyButton && <div className="join-apply-row">{applyButton}</div>}
      </section>

    </div>
  );
}
