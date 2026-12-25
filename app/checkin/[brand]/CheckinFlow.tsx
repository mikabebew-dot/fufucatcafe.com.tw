"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { CheckinData } from "@/lib/checkin/data";
import {
  EXTRA_RULES, LANGS, LANG_LABEL, LOCALE_PREFIX, PRICE_CAP_MIN, RULES, T,
  isLang, perPerson, tr, type Lang,
} from "@/lib/checkin/content";
import type { BrandId } from "@/lib/constants";
import { PictureGuide } from "./PictureGuide";
import { WaitPanel, type Status, type Ticket } from "./WaitPanel";

type Result = { code: string; at: string; short: number; long: number; online: boolean };

const STORE_KEY = (brand: string) => `checkin:${brand}:result`;
const fmtTime = (iso: string) =>
  new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

function detectLang(): Lang {
  try {
    const q = new URLSearchParams(window.location.search).get("lang");
    if (isLang(q)) return q;
    const n = (navigator.language || "").toLowerCase();
    if (n.startsWith("ja")) return "ja";
    if (n.startsWith("ko")) return "ko";
    if (n.startsWith("th")) return "th";
    if (n.startsWith("vi")) return "vi";
    if (n.startsWith("id") || n.startsWith("in")) return "id";
    if (n.startsWith("zh")) return "zh";
    if (n) return "en";
  } catch {
    /* 讀不到就用中文 */
  }
  return "zh";
}

function Stepper({ value, onChange, label }: { value: number; onChange: (v: number) => void; label: string }) {
  return (
    <div className="ck-stepper" role="group" aria-label={label}>
      <button type="button" onClick={() => onChange(Math.max(0, value - 1))} disabled={value === 0} aria-label="−">−</button>
      <output aria-live="polite" className="tabular">{value}</output>
      <button type="button" onClick={() => onChange(Math.min(20, value + 1))} aria-label="+">+</button>
    </div>
  );
}

/** 條文中用 **…** 包起來的字，用醒目顏色標示（例如「不強抱」） */
const highlight = (text: string) =>
  text.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? <mark key={i} className="ck-hl">{part}</mark> : part));

/** 用 **…** 包起來的字改成粗體（費用說明用） */
const bold = (text: string) => text.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? <strong key={i}>{part}</strong> : part));

export function CheckinFlow({
  data, brandName, logo, other,
}: { data: CheckinData; brandName: string; logo: string; other: { id: BrandId; name: string } }) {
  const [lang, setLang] = useState<Lang>("zh");
  const [step, setStep] = useState(0);
  const [short, setShort] = useState(0);
  const [long, setLong] = useState(0);
  const [minutes, setMinutes] = useState(60);
  const [picOpen, setPicOpen] = useState(false);
  const [agree, setAgree] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [kiosk, setKiosk] = useState(false);
  // 客滿與候位
  const [status, setStatus] = useState<Status | null>(null);
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [bypass, setBypass] = useState(false);
  // 常客快速入場：跳過費用與店規說明，一頁選人數＋勾選就完成
  const [quick, setQuick] = useState(false);

  // 語言：網址 ?lang= 或瀏覽器語言；?kiosk=1 是櫃檯平板模式（完成後可換下一組）
  useEffect(() => {
    setLang(detectLang());
    try {
      const isKiosk = new URLSearchParams(window.location.search).get("kiosk") === "1";
      setKiosk(isKiosk);
      // 手機重新整理後仍保留確認畫面（櫃檯平板不保留，每次都從頭開始）
      const saved = isKiosk ? null : sessionStorage.getItem(STORE_KEY(data.brand));
      if (saved) {
        const r = JSON.parse(saved) as Result;
        if (Date.now() - new Date(r.at).getTime() < 6 * 3600_000) {
          setResult(r);
          setStep(3);
        }
      }
    } catch {
      /* 無痕模式等情況讀不到也沒關係 */
    }
  }, [data.brand]);

  // 在開頭畫面時每 30 秒看一次是否客滿（櫃檯看板切換後，平板會自動換成候位畫面）
  useEffect(() => {
    if (step !== 0) return;
    const check = async () => {
      try {
        const res = await fetch(`/api/checkin/wait?brand=${data.brand}`, { cache: "no-store" });
        if (res.ok) setStatus(await res.json());
      } catch {
        /* 連不上就照常入場確認 */
      }
    };
    check();
    const t = setInterval(() => document.visibilityState === "visible" && check(), 30_000);
    return () => clearInterval(t);
  }, [step, data.brand]);

  useEffect(() => {
    document.documentElement.lang = { zh: "zh-Hant-TW", en: "en", ja: "ja", ko: "ko", th: "th", vi: "vi", id: "id" }[lang];
  }, [lang]);

  // 換頁或換語言時回到頂端
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [step, lang]);

  const party = short + long;
  const per = perPerson(minutes, data.per10);
  const cap = data.per10 * (PRICE_CAP_MIN / 10);
  const href = (path: string) => `${LOCALE_PREFIX[lang]}${path}`;

  const submit = async () => {
    setSending(true);
    let r: Result;
    try {
      const res = await fetch("/api/checkin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brand: data.brand, lang, short, long, regular: quick }),
      });
      const j = (await res.json()) as { saved?: boolean; code?: string; at?: string };
      if (!res.ok || !j.saved || !j.code) throw new Error("not saved");
      r = { code: j.code, at: j.at ?? new Date().toISOString(), short, long, online: true };
    } catch {
      // 網路不通時仍讓客人完成，畫面標示「未連線」，請店員人工核對
      r = { code: String(1000 + Math.floor(Math.random() * 9000)), at: new Date().toISOString(), short, long, online: false };
    }
    try {
      if (!kiosk) sessionStorage.setItem(STORE_KEY(data.brand), JSON.stringify(r));
    } catch {
      /* 存不了就只留在畫面上 */
    }
    setResult(r);
    setSending(false);
    setStep(3);
  };

  const reset = useCallback(() => {
    try {
      sessionStorage.removeItem(STORE_KEY(data.brand));
    } catch {
      /* 略過 */
    }
    setResult(null);
    setShort(0);
    setLong(0);
    setAgree(false);
    setPicOpen(false);
    setMinutes(60);
    setBypass(false);
    setQuick(false);
    setStep(0);
  }, [data.brand]);

  // 櫃檯平板：完成畫面 2 分鐘後自動回到開頭
  useEffect(() => {
    if (!kiosk || step !== 3) return;
    const t = setTimeout(reset, 120_000);
    return () => clearTimeout(t);
  }, [kiosk, step, reset]);

  // 櫃檯平板：看到一半沒人操作 3 分鐘，自動回到歡迎畫面（避免下一位客人接手前一位的選擇）
  useEffect(() => {
    if (!kiosk || step === 0 || step === 3) return;
    let t = setTimeout(() => reset, 180_000);
    const bump = () => {
      clearTimeout(t);
      t = setTimeout(() => reset, 180_000);
    };
    const events = ["pointerdown", "keydown", "scroll", "touchstart"] as const;
    events.forEach((e) => window.addEventListener(e, bump, { passive: true }));
    return () => {
      clearTimeout(t);
      events.forEach((e) => window.removeEventListener(e, bump));
    };
  }, [kiosk, step, reset]);


  const showWait = step === 0 && !bypass && !!status?.full;

  // 方案人數選擇（一般流程第 2 頁與常客快速入場共用）
  const plansEl = (
            <div className="ck-plans">
              <div className={`ck-plan${short ? " on" : ""}`}>
                <p className="ck-plan-tag mono">PLAN A</p>
                <div className="ck-plan-head">
                  <div>
                    <p className="ck-plan-title">
                      <span className="ck-plan-name">{tr(T.shortName, lang)}</span>
                      <span className="ck-plan-when">{tr(T.shortWhen, lang)}</span>
                    </p>
                  </div>
                  <Stepper value={short} onChange={setShort} label={tr(T.shortName, lang)} />
                </div>
                <p className="ck-plan-drinks">
                  {T.shortDrinks[lang].split("{d}")[0]}
                  <strong>{data.shortDrinks[lang]}</strong>
                  {T.shortDrinks[lang].split("{d}")[1]}
                </p>
                <p className="ck-small">{tr(T.shortUpgrade, lang)}</p>
              </div>
              <div className={`ck-plan${long ? " on" : ""}`}>
                <p className="ck-plan-tag mono">PLAN B</p>
                <div className="ck-plan-head">
                  <div>
                    <p className="ck-plan-title">
                      <span className="ck-plan-name">{tr(T.longName, lang)}</span>
                      <span className="ck-plan-when">{tr(T.longWhen, lang)}</span>
                    </p>
                  </div>
                  <Stepper value={long} onChange={setLong} label={tr(T.longName, lang)} />
                </div>
                <p className="ck-plan-drinks"><strong>{tr(T.longDrinks, lang)}</strong></p>
                <p className="ck-small">{tr(T.longMin, lang, { v: data.longMin })}</p>
              </div>
            </div>
  );

  const pricePoints = useMemo(() => T.pricePoints[lang].map((s) => s.replace("{capMin}", String(PRICE_CAP_MIN))), [lang]);

  const LangSwitch = ({ big = false }: { big?: boolean }) => (
    <div className={big ? "ck-langs ck-langs-big" : "ck-langs"} role="radiogroup" aria-label={tr(T.chooseLang, lang)}>
      {LANGS.map((l) => (
        <button key={l} type="button" role="radio" aria-checked={lang === l} className={lang === l ? "on" : ""} onClick={() => setLang(l)} lang={l}>
          {big ? LANG_LABEL[l] : { zh: "中", en: "EN", ja: "日", ko: "한", th: "ไทย", vi: "VI", id: "ID" }[l]}
        </button>
      ))}
    </div>
  );

  return (
    <div className="ck" data-brand={data.brand}>
      {/* 頁首與進度條沿用舊版入場系統（Studio 版）的樣式 */}
      <header className="ck-top">
        <div className="ck-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logo} alt="" width={40} height={40} />
          <span className="ck-brand-text">
            <strong>{brandName}</strong>
            <small>CATCAFE・{tr(T.headerSub, lang)}</small>
          </span>
        </div>
        {step > 0 && (
          <select className="ck-langsel" value={lang} onChange={(e) => setLang(e.target.value as Lang)} aria-label={tr(T.chooseLang, lang)}>
            {LANGS.map((l) => <option key={l} value={l}>{LANG_LABEL[l]}</option>)}
          </select>
        )}
        <span className="ck-progress mono" aria-label={`${step + 1} / 4`}>
          <b>{String(step + 1).padStart(2, "0")}</b> / 04
        </span>
      </header>
      <div className="ck-steps" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => <span key={i} className={i < step ? "done" : i === step ? "on" : ""} />)}
      </div>
      <p className="ck-steplabel">{step + 1}. {T.stepLabels[lang][step]}</p>

      <main className="ck-main">

        {showWait && (
          <WaitPanel
            brand={data.brand}
            other={other}
            lang={lang}
            kiosk={kiosk}
            status={status ?? { full: false, waiting: 0 }}
            ticket={ticket}
            setTicket={setTicket}
            onRead={() => setBypass(true)}
          />
        )}
        {showWait && (
          <div className="ck-card ck-langcard" style={{ marginTop: 16 }}>
            <div className="ck-langcard-head">
              <span><span aria-hidden="true">🌐 </span>選擇語言 / Language</span>
            </div>
            <LangSwitch big />
          </div>
        )}

        {step === 0 && !showWait && (
          <section className="ck-stack ck-welcome2">
            {/* 版面沿用舊版入場系統的歡迎頁：歡迎卡片 → 說明卡片 → 語言卡片 */}

            <div className="ck-card ck-hello">
              <p className="ck-hello-brand">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={logo} alt="" width={28} height={28} />
                <span>{brandName} CAT CAFE</span>
              </p>
              <h1>{tr(T.welcome, lang)} {brandName} CAT CAFE</h1>
              <p className="ck-lead">{tr(T.intro, lang)}</p>
            </div>

            <ul className="ck-card ck-infolist">
              <li><span aria-hidden="true">🕒</span><span>{tr(T.infoTime, lang)}</span></li>
              <li><span aria-hidden="true">☕</span><span>{tr(T.infoStaff, lang)}</span></li>
              <li><strong><span aria-hidden="true">🛡️</span><span>{tr(T.infoNotCharged, lang)}</span></strong></li>
            </ul>

            <div className="ck-card ck-langcard">
              <div className="ck-langcard-head">
                <span><span aria-hidden="true">🌐 </span>選擇語言 / Language</span>
                <span className="ck-langcard-count">7 Languages</span>
              </div>
              <LangSwitch big />
            </div>

            {/* 目前店內人數＋查看預約：平板橫向放左欄（讓左右等高），手機放在語言卡下面 */}
            <div className="ck-statusrow">
              {typeof status?.inside === "number" && (
                <p className="ck-inside" role="status">{tr(T.insideNow, lang, { n: status.inside })}</p>
              )}
              <a className="ck-resv-link" href={`/checkin/${data.brand}/reserve?lang=${lang}${kiosk ? "&kiosk=1" : ""}`}>{tr(T.resvBtn, lang)}</a>
            </div>
          </section>
        )}

        {step === 1 && quick && (
          <section className="ck-stack ck-quickpage">
            <header className="ck-head">
              <p className="ck-eyebrow2" data-text="REGULARS · QUICK CHECK-IN" />
              <h1>{tr(T.quickTitle, lang)}</h1>
              <p className="ck-sub">{tr(T.quickSub, lang)}</p>
            </header>
            <div className="ck-card ck-quick-remind">
              <p className="ck-price-head">{tr(T.priceHead, lang, { p: data.per10, cap })}</p>
              <p className="ck-meal-tag"><span aria-hidden="true">🍽 </span>{tr(T.mealTag, lang)}</p>
              <p className="ck-quick-hug">⚠ {tr(RULES[0].title, lang)}</p>
              {data.brand === "nukunuku" && <p className="ck-note-strong">{tr(T.childWithParent, lang)}</p>}
            </div>
            <h2>{tr(T.planTitle, lang)}</h2>
            {plansEl}
            <label className="ck-agree">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>{tr(T.quickAgree, lang)}</span>
            </label>
            <button type="button" className="ck-textlink ck-quick-full" onClick={() => { setQuick(false); setAgree(false); }}>{tr(T.quickFull, lang)}</button>
          </section>
        )}

        {step === 1 && !quick && (
          <section className="ck-stack">
            <header className="ck-head">
              <p className="ck-eyebrow2" data-text="STEP 02 · MINIMUM CHARGE & DRINKS" />
              <h1>{tr(T.priceTitle, lang)}</h1>
              <p className="ck-sub">{tr(T.priceSub, lang)}</p>
            </header>
            <div className="ck-card ck-price">
              <p className="ck-price-head">{tr(T.priceHead, lang, { p: data.per10, cap })}</p>
              <p className="ck-meal-tag"><span aria-hidden="true">🍽 </span>{tr(T.mealTag, lang)}</p>
              <ul className="ck-points">
                {pricePoints.map((p) => <li key={p}>{bold(p)}</li>)}
              </ul>
            </div>

            {/* 方案區：手機照順序排，平板橫向放在右欄 */}
            <div className="ck-planbox">
            <h2>{tr(T.planTitle, lang)}</h2>
            <p className="ck-muted">{tr(T.planHint, lang)}</p>
            {plansEl}
            {/* 圖片版說明（Canva 店規插圖；NUKUNUKU 含小朋友版） */}
            <button type="button" className="ck-pg-open" onClick={() => setPicOpen(true)}>
              <span className="ck-pg-open-icon" aria-hidden="true">🖼️</span>
              <span>
                <strong>{tr(T.picGuideOpen, lang)}</strong>
                <small>{tr(data.brand === "nukunuku" ? T.picGuideOpenSubKids : T.picGuideOpenSub, lang)}</small>
              </span>
              <span aria-hidden="true">›</span>
            </button>
            </div>

            <div className="ck-card ck-calc">
              <div className="ck-calc-row">
                <label htmlFor="ck-min">{tr(T.calcTitle, lang)}</label>
                <span className="tabular ck-calc-stay">{minutes >= PRICE_CAP_MIN ? tr(T.calcStayCap, lang, { m: PRICE_CAP_MIN }) : tr(T.calcStay, lang, { m: minutes })}</span>
              </div>
              <p className="ck-small">{tr(T.calcHint, lang)}</p>
              <input id="ck-min" type="range" min={10} max={PRICE_CAP_MIN} step={10} value={minutes} onChange={(e) => setMinutes(Number(e.target.value))} />
              <div className="ck-calc-ends ck-small" aria-hidden="true">
                <span>{tr(T.calcMin, lang)}</span>
                <span>{tr(T.calcMax, lang)}</span>
              </div>
              <div className="ck-calc-row ck-calc-out tabular">
                <span>{tr(T.calcPer, lang, { v: per })}</span>
                {party > 1 && <strong>{tr(T.calcTotal, lang, { n: party, v: per * party })}</strong>}
              </div>
              <p className="ck-small ck-calc-note">{tr(T.calcNote, lang)}</p>
            </div>
          </section>
        )}

        {step === 2 && (
          <section className="ck-stack">
            <header className="ck-head">
              <p className="ck-eyebrow2" data-text="STEP 03 · CAT CARE & SAFETY" />
              <h1>{tr(T.rulesTitle, lang)}</h1>
              <p className="ck-sub">{tr(T.rulesSub, lang)}</p>
            </header>
            <p className="ck-muted">{tr(T.rulesLead, lang)}</p>
            <ol className="ck-rules">
              {[...RULES, ...EXTRA_RULES[data.brand]].map((r, i) => (
                <li key={i} className={r.strong ? "ck-rule-strong" : undefined}>
                  <span className="ck-num mono" aria-hidden="true">{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    {r.strong && <p className="ck-rule-key">{tr(T.ruleKey, lang)}</p>}
                    <p className="ck-rule-title">{tr(r.title, lang)}</p>
                    <p className="ck-muted">{highlight(tr(r.body, lang))}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="ck-card ck-notes">
              <p>{tr(T.scratch, lang)}</p>
              {data.entryNote && <p>{data.entryNote[lang]}</p>}
              {data.brand === "nukunuku" && <p className="ck-note-strong">{tr(T.childWithParent, lang)}</p>}
            </div>
            <label className="ck-agree">
              <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
              <span>{tr(T.agree, lang)}</span>
            </label>
          </section>
        )}

        {step === 3 && result && (
          <section className="ck-stack">
            <div className="ck-done" role="status">
              <p className="ck-eyebrow2" data-text="STEP 04 · CONFIRMED" />
              <div className="ck-check" aria-hidden="true">✓</div>
              <h1>{tr(T.doneTitle, lang)}</h1>
              <p className="ck-done-show">{tr(T.doneShow, lang)}</p>
              <p className="ck-code-label">{tr(T.code, lang)}</p>
              <p className="ck-code tabular">{result.code}</p>
              <dl className="ck-sum">
                {/* 方案顏色與櫃檯看板一致：藍＝短暫、紫＝悠閒 */}
                {result.short > 0 && (
                  <>
                    <dt><span className="ck-plan-chip short">{tr(T.shortName, lang)}<small>{tr(T.shortWhen, lang)}</small></span></dt>
                    <dd className="tabular">{result.short} {tr(T.people, lang)}</dd>
                  </>
                )}
                {result.long > 0 && (
                  <>
                    <dt><span className="ck-plan-chip long">{tr(T.longName, lang)}<small>{tr(T.longWhen, lang)}</small></span></dt>
                    <dd className="tabular">{result.long} {tr(T.people, lang)}</dd>
                  </>
                )}
                <dt>{tr(T.confirmedAt, lang)}</dt>
                <dd className="tabular">{fmtTime(result.at)}{!result.online && " ・ offline"}</dd>
              </dl>
            </div>

            {/* 手機版只留一行連結，入座後再看；櫃檯平板完全不顯示，避免客人停在帶位區 */}
            {!kiosk && data.cats.length > 0 && (
              <a className="ck-foster-link" href={`/checkin/${data.brand}/cats${lang === "zh" ? "" : `?lang=${lang}`}`}>
                {tr(data.brand === "fufu" ? T.fosterLinkFufu : T.fosterLink, lang)} →
              </a>
            )}

            {!kiosk && (
              <button type="button" className="btn btn-ghost btn-block ck-again" onClick={reset}>{tr(T.again, lang)}</button>
            )}
          </section>
        )}
      </main>

      {picOpen && <PictureGuide brand={data.brand} lang={lang} onClose={() => setPicOpen(false)} />}

      {step === 3 && kiosk && (
        <footer className="ck-foot">
          <button type="button" className="btn btn-block ck-cta" onClick={reset}>{tr(T.restart, lang)}</button>
        </footer>
      )}
      {step < 3 && !showWait && (
        <footer className="ck-foot">
          {step === 0 && !showWait && (
            <>
              <button type="button" className="btn btn-block ck-cta" onClick={() => { setQuick(false); setStep(1); }}>{tr(T.startLong, lang)} ›</button>
              <button type="button" className="btn btn-ghost btn-block ck-quick" onClick={() => { setQuick(true); setAgree(false); setStep(1); }}>⚡ {tr(T.quickBtn, lang)} ›</button>
            </>
          )}
          {step === 1 && quick && (
            <div className="btn-row ck-row">
              <button type="button" className="btn btn-ghost" onClick={() => { setQuick(false); setStep(0); }}>‹ {tr(T.back, lang)}</button>
              <button type="button" className="btn" onClick={submit} disabled={party < 1 || !agree || sending}>
                {sending ? tr(T.sending, lang) : party < 1 ? tr(T.needPeople, lang) : `${tr(T.finish, lang)}・${tr(T.partyTotal, lang, { n: party })}`}
              </button>
            </div>
          )}
          {step === 1 && !quick && (
            <div className="btn-row ck-row">
              <button type="button" className="btn btn-ghost" onClick={() => setStep(0)}>‹ {tr(T.back, lang)}</button>
              <button type="button" className="btn" onClick={() => setStep(2)} disabled={party < 1}>
                {party < 1 ? tr(T.needPeople, lang) : `${tr(T.next, lang)}・${tr(T.partyTotal, lang, { n: party })} ›`}
              </button>
            </div>
          )}
          {step === 2 && (
            <div className="btn-row ck-row">
              <button type="button" className="btn btn-ghost" onClick={() => setStep(1)}>‹ {tr(T.back, lang)}</button>
              <button type="button" className="btn" onClick={submit} disabled={!agree || sending}>
                {sending ? tr(T.sending, lang) : tr(T.finish, lang)}
              </button>
            </div>
          )}
        </footer>
      )}
    </div>
  );
}
