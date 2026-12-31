"use client";

import { useCallback, useEffect, useState } from "react";
import { LANGS, LANG_LABEL, T, isLang, tr, type Lang } from "@/lib/checkin/content";

type Upcoming = { date: string; groups: number; guests: number; list: { key: string; late?: boolean; time: string; surname: string; size: number; last3: string }[] };

export function ReservePage({ brand, brandName, logo }: { brand: string; brandName: string; logo: string }) {
  const [lang, setLang] = useState<Lang>("zh");
  const [kiosk, setKiosk] = useState(false);
  const [data, setData] = useState<Upcoming | null>(null);
  // 店員按「已到店」：第一下變「確認到店」，4 秒內再按一下才送出
  const [arm, setArm] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    try {
      const q = new URLSearchParams(window.location.search);
      const l = q.get("lang");
      if (isLang(l)) setLang(l);
      setKiosk(q.get("kiosk") === "1");
    } catch {
      /* 用預設 */
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/checkin/reserve?brand=${brand}&upcoming=1`, { cache: "no-store" });
      if (res.ok) setData(await res.json());
    } catch {
      /* 下次再試 */
    }
  }, [brand]);

  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), 30_000);
    return () => clearInterval(t);
  }, [load]);

  // 櫃檯平板：放著不動 2 分鐘就回入場首頁
  useEffect(() => {
    if (!kiosk) return;
    const t = setTimeout(() => window.location.assign(`/checkin/${brand}?kiosk=1`), 120_000);
    return () => clearTimeout(t);
  }, [kiosk, brand]);

  useEffect(() => {
    if (!arm) return;
    const t = setTimeout(() => setArm(null), 4000);
    return () => clearTimeout(t);
  }, [arm]);

  async function arrive(key: string) {
    if (!data) return;
    if (arm !== key) return setArm(key);
    setArm(null);
    setBusy(key);
    try {
      const res = await fetch("/api/checkin/reserve", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brand, date: data.date, key, state: "arrived" }),
      });
      if (res.ok) {
        setDone(key);
        setTimeout(() => { setDone(null); load(); }, 1500);
      }
    } finally {
      setBusy(null);
    }
  }

  const back = `/checkin/${brand}?${kiosk ? "kiosk=1&" : ""}lang=${lang}`;

  return (
    <div className="ck ck-resv-page" data-brand={brand}>
      <header className="ck-top">
        <div className="ck-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} alt="" width={36} height={36} />
          <span>{brandName}</span>
        </div>
        <select className="ck-langsel" aria-label={tr(T.chooseLang, lang)} value={lang} onChange={(e) => isLang(e.target.value) && setLang(e.target.value)}>
          {LANGS.map((l) => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}
        </select>
      </header>

      <main className="ck-main">
        <section className="ck-stack">
          <header className="ck-head">
            <h1>{tr(T.resvTitle, lang)}</h1>
            {data && data.groups > 0 && <p className="ck-sub">{tr(T.resvSummary, lang, { g: data.groups, n: data.guests })}</p>}
          </header>

          {data && data.groups === 0 && <div className="ck-card"><p className="ck-muted">{tr(T.resvNone, lang)}</p></div>}

          {data && data.groups > 0 && (
            <ul className="ck-card ck-resv-list">
              {data.list.map((r, i) => (
                <li key={r.key ?? i} className={[done === r.key ? "is-arrived" : "", r.late ? "is-late" : ""].join(" ").trim() || undefined}>
                  <span className="ck-resv-time tabular">{r.time}</span>
                  <span className="ck-resv-name">{r.surname}{r.late && <small className="ck-resv-late">已超過保留時間</small>}</span>
                  <span className="ck-resv-size">{tr(T.resvPeople, lang, { n: r.size })}</span>
                  <span className="ck-resv-last3 tabular">{tr(T.resvLast3, lang, { d: r.last3 })}</span>
                  {done === r.key ? (
                    <span className="ck-resv-ok">已到店</span>
                  ) : (
                    <button type="button" className={`ck-resv-arrive${arm === r.key ? " is-arm" : ""}`} disabled={busy === r.key} onClick={() => arrive(r.key)}>
                      {busy === r.key ? "…" : arm === r.key ? "確認到店" : "已到店"}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}

          {data && data.groups > 0 && <p className="ck-muted ck-resv-hint">{tr(T.resvHint, lang)}</p>}
        </section>
      </main>

      <footer className="ck-foot">
        <a className="btn btn-block ck-cta" href={back}>← {tr(T.backHome, lang)}</a>
      </footer>
    </div>
  );
}
