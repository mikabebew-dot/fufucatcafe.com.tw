"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { L10n } from "@/lib/checkin/content";

type Cat = { slug: string; name: L10n; summary: L10n | null; photo: string | null };
type Lang = "zh" | "en" | "ja" | "ko";
type Me = { available: boolean; loggedIn: boolean; name?: string; onlineLeft?: number; triesLeft?: number };
type Ballot = { kind: "online"; n: 1 } | { kind: "ticket"; token: string; n: number; source: "visit" | "merch" };
type Tally = { total: number; counts: Record<string, number> };

const LANGS: Lang[] = ["zh", "en", "ja", "ko"];
const PENDING = "vote:pending";

/** 介面文字（貓咪名字與介紹來自官網後台） */
const T = {
  hook1: { zh: "今天，", en: "Today,", ja: "今日は、", ko: "오늘은," },
  hook2: { zh: "你要投給誰？", en: "who gets your vote?", ja: "誰に投票する？", ko: "누구에게 투표할까요?" },
  pickNow: { zh: "目前 No.1", en: "Now No.1", ja: "現在 No.1", ko: "현재 No.1" },
  pickToday: { zh: "TODAY'S PICK", en: "TODAY'S PICK", ja: "TODAY'S PICK", ko: "TODAY'S PICK" },
  voteFor: { zh: "投給{name}", en: "Vote for {name}", ja: "{name}に投票", ko: "{name}에게 투표" },
  lead: { zh: "誰是你心中的 FUFU 人氣王？每一票都會替店貓加油。", en: "Who is your favourite FUFU cat? Every vote cheers them on.", ja: "あなたの推し猫は誰？一票一票が店猫の応援になります。", ko: "당신의 최애 FUFU 고양이는? 한 표 한 표가 응원이 돼요." },
  ways: { zh: "三種拿票方式", en: "Three ways to get votes", ja: "投票権のもらい方", ko: "투표권 받는 방법" },
  w1: { zh: "用 LINE 登入，每天 1 票", en: "Log in with LINE: 1 vote a day", ja: "LINEでログイン：1日1票", ko: "LINE 로그인: 하루 1표" },
  w2: { zh: "來店完成入場確認，每人 1 票", en: "Visit us and check in: 1 vote per person", ja: "来店して入場確認：1人1票", ko: "매장 방문 후 입장 확인: 1인 1표" },
  w3: { zh: "購買文創商品，每滿 100 元 1 票", en: "Buy our merch: 1 vote per NT$100", ja: "グッズ購入：100元ごとに1票", ko: "굿즈 구매: 100元당 1표" },
  login: { zh: "用 LINE 登入投票", en: "Log in with LINE to vote", ja: "LINEでログインして投票", ko: "LINE으로 로그인하고 투표" },
  hi: { zh: "{name}，歡迎來投票", en: "Hi {name}, welcome", ja: "{name}さん、ようこそ", ko: "{name}님, 환영해요" },
  online: { zh: "用今天的 1 票投票", en: "Use today's vote", ja: "今日の1票で投票", ko: "오늘의 1표로 투표" },
  onlineDone: { zh: "今天的網路票已經投過了，明天再來！", en: "You've used today's online vote. See you tomorrow!", ja: "今日のオンライン票は投票済みです。また明日！", ko: "오늘의 온라인 투표를 이미 했어요. 내일 또 만나요!" },
  code: { zh: "有入場確認碼或文創投票碼？", en: "Have a check-in code or merch vote code?", ja: "入場確認コード・グッズ投票コードをお持ちですか？", ko: "입장 확인 코드나 굿즈 투표 코드가 있나요?" },
  codePh: { zh: "4 位確認碼或 8 碼投票碼", en: "4-digit or 8-character code", ja: "4桁または8文字のコード", ko: "4자리 또는 8자리 코드" },
  use: { zh: "使用", en: "Use", ja: "使う", ko: "사용" },
  left: { zh: "還可以輸錯 {n} 次", en: "{n} tries left", ja: "あと {n} 回まで", ko: "{n}번 더 시도 가능" },
  pick: { zh: "這次有 {n} 票，可以投給同一隻，也可以分給不同的貓", en: "You have {n} votes: give them to one cat or share them out", ja: "{n}票あります。1匹にまとめても、分けてもOK", ko: "{n}표가 있어요. 한 마리에게 몰아줘도, 나눠줘도 돼요" },
  pickOne: { zh: "選一隻貓投下今天的 1 票", en: "Pick one cat for today's vote", ja: "今日の1票を投じる猫を選んでください", ko: "오늘의 1표를 줄 고양이를 고르세요" },
  remain: { zh: "還剩 {n} 票", en: "{n} left", ja: "残り {n} 票", ko: "{n}표 남음" },
  send: { zh: "送出投票", en: "Submit", ja: "投票する", ko: "투표하기" },
  cancel: { zh: "取消", en: "Cancel", ja: "キャンセル", ko: "취소" },
  thanks: { zh: "投票成功！謝謝你替店貓加油", en: "Thanks for voting!", ja: "投票ありがとうございます！", ko: "투표 고마워요!" },
  votes: { zh: "票", en: "votes", ja: "票", ko: "표" },
  rank: { zh: "即時排行榜", en: "Live ranking", ja: "リアルタイムランキング", ko: "실시간 순위" },
  total: { zh: "總票數", en: "Total votes", ja: "総投票数", ko: "총 투표 수" },
  cats: { zh: "候選店貓", en: "Candidates", ja: "エントリー猫", ko: "후보 고양이" },
  lead1: { zh: "{name} 目前第一", en: "{name} is in the lead", ja: "{name} が現在1位", ko: "{name}이(가) 현재 1위" },
  before: { zh: "投票將在 {d} 開始", en: "Voting opens on {d}", ja: "投票は {d} に始まります", ko: "투표는 {d}에 시작돼요" },
  after: { zh: "投票已經結束，謝謝大家！", en: "Voting has ended. Thank you!", ja: "投票は終了しました。ありがとうございました！", ko: "투표가 끝났어요. 감사합니다!" },
  period: { zh: "投票期間 {s} – {e}", en: "Voting period {s} – {e}", ja: "投票期間 {s}〜{e}", ko: "투표 기간 {s} – {e}" },
  unavailable: { zh: "投票系統還在準備中，請稍後再來。", en: "Voting isn't ready yet. Please come back later.", ja: "準備中です。しばらくしてからお越しください。", ko: "준비 중이에요. 잠시 후 다시 와 주세요." },
  logout: { zh: "登出", en: "Log out", ja: "ログアウト", ko: "로그아웃" },
  loginFail: { zh: "LINE 登入沒有完成，請再試一次。", en: "LINE login didn't finish. Please try again.", ja: "LINEログインが完了しませんでした。もう一度お試しください。", ko: "LINE 로그인이 완료되지 않았어요. 다시 시도해 주세요." },
  src_visit: { zh: "入場票", en: "Visit votes", ja: "来店票", ko: "방문 표" },
  src_merch: { zh: "文創票", en: "Merch votes", ja: "グッズ票", ko: "굿즈 표" },
  ready: { zh: "{src} {n} 票已就緒，往下選貓咪", en: "{src}: {n} ready. Pick your cats below", ja: "{src} {n}票、下で猫を選んでください", ko: "{src} {n}표 준비 완료. 아래에서 고양이를 고르세요" },
  err_used: { zh: "這組號碼已經投過票了", en: "This code has already been used", ja: "このコードは使用済みです", ko: "이미 사용된 코드예요" },
  err_notfound: { zh: "找不到這組號碼，請再確認一次", en: "Code not found. Please check it", ja: "コードが見つかりません", ko: "코드를 찾을 수 없어요" },
  err_expired: { zh: "這組號碼已經過期了", en: "This code has expired", ja: "このコードは期限切れです", ko: "만료된 코드예요" },
  err_locked: { zh: "今天輸錯太多次了，明天再試，或請店員幫忙", en: "Too many wrong tries today. Try tomorrow or ask our staff", ja: "本日の入力ミスが上限に達しました。スタッフにお声がけください", ko: "오늘 잘못 입력한 횟수가 너무 많아요. 직원에게 문의해 주세요" },
  err_closed: { zh: "現在不是投票期間", en: "Voting is closed", ja: "投票期間外です", ko: "투표 기간이 아니에요" },
  err_any: { zh: "出了點問題，請再試一次", en: "Something went wrong. Please try again", ja: "エラーが発生しました。もう一度お試しください", ko: "문제가 생겼어요. 다시 시도해 주세요" },
} satisfies Record<string, Record<Lang, string>>;

const tr = (k: keyof typeof T, lang: Lang, vars: Record<string, string | number> = {}) =>
  T[k][lang].replace(/\{(\w+)\}/g, (_, v) => String(vars[v] ?? ""));

/** 背景星光與灑金紙片：用固定的偽亂數產生，伺服器和瀏覽器畫出來一樣 */
const rnd = (seed: number) => {
  const x = Math.sin(seed * 9301 + 49297) * 233280;
  return x - Math.floor(x);
};
const STARS = Array.from({ length: 46 }, (_, i) => ({
  x: Math.round(rnd(i + 1) * 1000) / 10,
  y: Math.round(rnd(i + 101) * 1000) / 10,
  d: Math.round(rnd(i + 201) * 60) / 10,
  t: 2.5 + Math.round(rnd(i + 301) * 30) / 10,
  big: rnd(i + 401) > 0.82,
  // 每 12 顆裡有 1 顆特大星星，閃得慢一點
  huge: i % 12 === 5,
}));
const CONFETTI_COLORS = ["#ff2e93", "#ffe3a6", "#f2c46d", "#ff8cc4", "#ffffff"];
const CONFETTI = Array.from({ length: 60 }, (_, i) => ({
  x: Math.round(rnd(i + 501) * 1000) / 10,
  d: Math.round(rnd(i + 601) * 9) / 10,
  r: Math.round(rnd(i + 701) * 360),
  c: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
}));

const catKey = (slug: string) => slug.replace(/[^a-z0-9]/gi, "_").slice(0, 60);
const fmtDate = (d: string) => {
  const [, m, day] = d.split("-").map(Number);
  return `${m}/${day}`;
};

export function VoteBoard({
  brand, title, phase, start, end, logo, cats,
}: {
  brand: string; title: string; phase: "before" | "open" | "after"; start: string | null; end: string | null; logo: string; cats: Cat[];
}) {
  const [lang, setLang] = useState<Lang>("zh");
  const [burst, setBurst] = useState(0);
  const [me, setMe] = useState<Me | null>(null);
  const [tally, setTally] = useState<Tally | null>(null);
  const [ballot, setBallot] = useState<Ballot | null>(null);
  const [picks, setPicks] = useState<Record<string, number>>({});
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ text: string; ok?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const [loginFailed, setLoginFailed] = useState(false);

  const open = phase === "open";

  const loadTally = useCallback(async () => {
    try {
      const r = await fetch(`/api/vote?brand=${brand}`, { cache: "no-store" });
      if (r.ok) setTally(await r.json());
    } catch {
      /* 下次再試 */
    }
  }, [brand]);

  const loadMe = useCallback(async () => {
    try {
      const r = await fetch(`/api/vote/me?brand=${brand}`, { cache: "no-store" });
      const j = (await r.json()) as Me;
      setMe(j);
      return j;
    } catch {
      setMe({ available: false, loggedIn: false });
      return undefined;
    }
  }, [brand]);

  const errText = (reason?: string) => {
    const k = `err_${reason}` as keyof typeof T;
    return reason && k in T ? tr(k, lang) : tr("err_any", lang);
  };

  /** 驗證票券或號碼，成功就進入選貓畫面 */
  const check = useCallback(
    async (body: { token: string } | { code: string }) => {
      setBusy(true);
      setMsg(null);
      try {
        const r = await fetch("/api/vote/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ brand, ...body }),
        });
        const j = (await r.json()) as { ok: boolean; ticket?: string; n?: number; source?: "visit" | "merch"; reason?: string; left?: number };
        if (j.ok && j.ticket && j.n && j.source) {
          setBallot({ kind: "ticket", token: j.ticket, n: j.n, source: j.source });
          setPicks({});
          setCode("");
          setDone(null);
          setMsg({ text: tr("ready", lang, { src: tr(j.source === "visit" ? "src_visit" : "src_merch", lang), n: j.n }), ok: true });
        } else {
          setMsg({ text: errText(j.reason) });
          if (typeof j.left === "number") setMe((m) => m && { ...m, triesLeft: j.left });
        }
      } catch {
        setMsg({ text: tr("err_any", lang) });
      } finally {
        setBusy(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [brand, lang],
  );

  // 第一次載入：語言、網址上的票券（入場 QR ?t=、文創 QR ?code=），登入前先存起來，登入回來再用
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const l = q.get("lang");
    if (l && (LANGS as string[]).includes(l)) setLang(l as Lang);
    else if (/^(ja)/.test(navigator.language)) setLang("ja");
    else if (/^(ko)/.test(navigator.language)) setLang("ko");
    else if (!/^zh/.test(navigator.language)) setLang("en");

    const t = q.get("t");
    const c = q.get("code");
    if (t || c) {
      try {
        localStorage.setItem(PENDING, JSON.stringify(t ? { token: t } : { code: c }));
      } catch {
        /* 無痕模式存不了，網址上還有 */
      }
    }
    if (q.get("login") && q.get("login") !== "unavailable") setLoginFailed(true);

    // ?demo=1：只在畫面上放示範票數並播一次灑金，給店家看效果用，不會存任何資料
    if (q.get("demo") === "1") {
      const counts = Object.fromEntries(cats.map((c, i) => [catKey(c.slug), Math.round(rnd(i + 900) * 120)]));
      setTally({ total: Object.values(counts).reduce((a, b) => a + b, 0), counts });
      setTimeout(() => { setBurst(1); setTimeout(() => setBurst(0), 3200); }, 800);
      return;
    }
    loadTally();
    loadMe().then((m) => {
      if (!m?.loggedIn) return;
      let pending: { token?: string; code?: string } | null = t ? { token: t } : c ? { code: c } : null;
      try {
        pending ??= JSON.parse(localStorage.getItem(PENDING) ?? "null");
        localStorage.removeItem(PENDING);
      } catch {
        /* 略過 */
      }
      if (pending?.token) check({ token: pending.token });
      else if (pending?.code) check({ code: pending.code });
      // 票券用掉後從網址拿掉，重新整理不會再跑一次
      if (t || c || q.get("login")) {
        ["t", "code", "login"].forEach((k) => q.delete(k));
        const qs = q.toString();
        window.history.replaceState(null, "", `${window.location.pathname}${qs ? `?${qs}` : ""}`);
      }
    });
    const timer = setInterval(() => document.visibilityState === "visible" && loadTally(), 15_000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    document.documentElement.lang = { zh: "zh-Hant-TW", en: "en", ja: "ja", ko: "ko" }[lang];
  }, [lang]);

  const used = Object.values(picks).reduce((a, b) => a + b, 0);
  const remain = ballot ? ballot.n - used : 0;

  const add = (slug: string, d: number) => {
    if (!ballot) return;
    setPicks((p) => {
      const cur = p[slug] ?? 0;
      const next = Math.max(0, cur + d);
      if (d > 0 && used >= ballot.n) {
        // 只有 1 票時，點另一隻貓就直接換過去
        return ballot.n === 1 ? { [slug]: 1 } : p;
      }
      return { ...p, [slug]: next };
    });
  };

  const submit = async () => {
    if (!ballot || remain !== 0) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch("/api/vote/cast", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(ballot.kind === "online" ? { brand, source: "online", picks } : { brand, source: "ticket", token: ballot.token, picks }),
      });
      const j = (await r.json()) as { ok: boolean; reason?: string; total?: number; counts?: Record<string, number> };
      if (j.ok) {
        setTally({ total: j.total ?? 0, counts: j.counts ?? {} });
        const names = Object.keys(picks).map((s) => cats.find((c) => c.slug === s)?.name[lang]).filter(Boolean).join("、");
        setDone(names);
        setBurst((b) => b + 1);
        setTimeout(() => setBurst(0), 3200);
        if (ballot.kind === "online") setMe((m) => m && { ...m, onlineLeft: 0 });
        setBallot(null);
        setPicks({});
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        setMsg({ text: errText(j.reason) });
        if (j.reason === "used" || j.reason === "expired") setBallot(null);
      }
    } catch {
      setMsg({ text: tr("err_any", lang) });
    } finally {
      setBusy(false);
    }
  };

  const ranked = useMemo(
    () => cats.map((c) => ({ ...c, v: tally?.counts[catKey(c.slug)] ?? 0 })).sort((a, b) => b.v - a.v || a.name.zh.localeCompare(b.name.zh)),
    [cats, tally],
  );
  const max = Math.max(1, ranked[0]?.v ?? 0);
  // 主視覺的貓：有票時是目前第一名，還沒有票時每天換一隻
  const hero = tally && tally.total > 0 ? ranked[0] : cats[new Date().getDate() % Math.max(1, cats.length)];
  const rankOf = (slug: string) => {
    const i = ranked.findIndex((c) => c.slug === slug);
    return tally && tally.total > 0 && i >= 0 && i < 3 && ranked[i].v > 0 ? i + 1 : 0;
  };
  const loginHref = () =>
    `/api/academy/login?next=${encodeURIComponent(typeof window === "undefined" ? `/vote/${brand}` : `${window.location.pathname}${window.location.search}`)}`;

  return (
    <div className="vt" data-brand={brand}>
      <div className="vt-stars" aria-hidden="true">
        {STARS.map((st, i) => (
          <i key={i} className={st.huge ? "huge" : st.big ? "big" : undefined} style={{ left: `${st.x}%`, top: `${st.y}%`, animationDelay: `${st.d}s`, animationDuration: `${st.t}s` }} />
        ))}
      </div>
      {burst > 0 && (
        <div className="vt-confetti" key={burst} aria-hidden="true">
          {CONFETTI.map((c, i) => (
            <i key={i} style={{ left: `${c.x}%`, animationDelay: `${c.d}s`, background: c.c, transform: `rotate(${c.r}deg)` }} />
          ))}
        </div>
      )}
      <header className="vt-hero">
        <div className="vt-wrap">
          <div className="vt-top">
            <img src={logo} alt="FUFU CAT CAFE" width={44} height={44} />
            <div className="vt-langs" role="group" aria-label="Language">
              {LANGS.map((l) => (
                <button key={l} type="button" className={l === lang ? "on" : ""} aria-pressed={l === lang} onClick={() => setLang(l)}>
                  {{ zh: "中", en: "EN", ja: "日", ko: "한" }[l]}
                </button>
              ))}
            </div>
          </div>
          <div className="vt-hero-grid">
            <div>
              <p className="vt-badge">✦ {title}・REAL CATS OF FUFU ✦</p>
              <h1>{tr("hook1", lang)}<br /><em>{tr("hook2", lang)}</em></h1>
              <p className="vt-lead">{tr("lead", lang)}</p>
              {start && end && <p className="vt-period">{tr("period", lang, { s: fmtDate(start), e: fmtDate(end) })}</p>}
              <div className="vt-stats">
                <div><b className="tabular">{tally ? tally.total : "—"}</b><span>{tr("total", lang)}</span></div>
                <div><b className="tabular">{cats.length}</b><span>{tr("cats", lang)}</span></div>
              </div>
            </div>
            {hero && (
              <a className="vt-pickcard" href={`#cat-${hero.slug}`}>
                <span className="vt-pick-tag">{tally && tally.total > 0 ? `👑 ${tr("pickNow", lang)}` : `✦ ${tr("pickToday", lang)}`}</span>
                {hero.photo && <img src={hero.photo} alt={hero.name[lang]} width={360} height={360} />}
                <span className="vt-pick-name">{hero.name[lang]}</span>
                {hero.summary && <span className="vt-pick-sum">{hero.summary[lang]}</span>}
                <span className="vt-pick-btn">♥ {tr("voteFor", lang, { name: hero.name[lang] })}</span>
              </a>
            )}
          </div>
          <ul className="vt-ways" aria-label={tr("ways", lang)}>
            <li><span>1</span>{tr("w1", lang)}</li>
            <li><span>2</span>{tr("w2", lang)}</li>
            <li><span>3</span>{tr("w3", lang)}</li>
          </ul>
        </div>
      </header>

      <main className="vt-wrap vt-main">
        <section className="vt-panel" aria-live="polite">
          {phase === "before" && start && <p className="vt-note">{tr("before", lang, { d: fmtDate(start) })}</p>}
          {phase === "after" && <p className="vt-note">{tr("after", lang)}</p>}
          {open && me && !me.available && <p className="vt-note">{tr("unavailable", lang)}</p>}
          {open && me?.available && !me.loggedIn && (
            <>
              {loginFailed && <p className="vt-err" role="status">{tr("loginFail", lang)}</p>}
              <a className="btn btn-block vt-line" href={loginHref()}>{tr("login", lang)}</a>
            </>
          )}
          {open && me?.loggedIn && (
            <>
              <div className="vt-hi">
                <span>{tr("hi", lang, { name: me.name || "LINE" })}</span>
                <a href="/api/academy/logout">{tr("logout", lang)}</a>
              </div>
              {done !== null && <p className="vt-ok" role="status">✓ {tr("thanks", lang)}{done ? `（${done}）` : ""}</p>}
              {!ballot && (me.onlineLeft ? (
                <button type="button" className="btn btn-block" onClick={() => { setBallot({ kind: "online", n: 1 }); setPicks({}); setDone(null); setMsg(null); }}>
                  {tr("online", lang)}
                </button>
              ) : (
                <p className="vt-note">{tr("onlineDone", lang)}</p>
              ))}
              {!ballot && (
                <form className="vt-code" onSubmit={(e) => { e.preventDefault(); if (code.trim()) check({ code: code.trim() }); }}>
                  <label htmlFor="vt-code">{tr("code", lang)}</label>
                  <div>
                    <input
                      id="vt-code" className="tabular" autoComplete="off" autoCapitalize="characters" maxLength={9}
                      placeholder={tr("codePh", lang)} value={code} onChange={(e) => setCode(e.target.value.toUpperCase())}
                      disabled={busy || me.triesLeft === 0}
                    />
                    <button type="submit" className="btn" disabled={busy || !code.trim() || me.triesLeft === 0}>{tr("use", lang)}</button>
                  </div>
                  {typeof me.triesLeft === "number" && me.triesLeft < 5 && (
                    <small>{me.triesLeft === 0 ? tr("err_locked", lang) : tr("left", lang, { n: me.triesLeft })}</small>
                  )}
                </form>
              )}
            </>
          )}
          {msg && <p className={msg.ok ? "vt-ok" : "vt-err"} role="status">{msg.text}</p>}
          {ballot && <p className="vt-pick">{ballot.n === 1 ? tr("pickOne", lang) : tr("pick", lang, { n: ballot.n })}</p>}
        </section>

        <ul className="vt-grid">
          {cats.map((c) => {
            const n = picks[c.slug] ?? 0;
            const r = rankOf(c.slug);
            return (
              <li key={c.slug} id={`cat-${c.slug}`} className={`vt-cat${n ? " picked" : ""}`}>
                <div className="vt-photo">
                  {c.photo ? <img src={c.photo} alt={c.name[lang]} loading="lazy" width={360} height={360} /> : <span aria-hidden="true">🐾</span>}
                  {r > 0 && <span className={`vt-medal m${r}`}>{r === 1 ? "👑 " : ""}No.{r}</span>}
                  {n > 0 && <span className="vt-mine tabular">+{n}</span>}
                </div>
                <div className="vt-body">
                  <h2>{c.name[lang]}</h2>
                  {c.summary && <p>{c.summary[lang]}</p>}
                  <span className="vt-count tabular">{tally ? `${tally.counts[catKey(c.slug)] ?? 0} ${tr("votes", lang)}` : ""}</span>
                </div>
                {ballot && (
                  ballot.n === 1 ? (
                    <button type="button" className={`btn btn-block vt-choose${n ? " on" : ""}`} aria-pressed={n > 0} onClick={() => add(c.slug, n ? -1 : 1)}>
                      {n ? "♥" : "♡"} {c.name[lang]}
                    </button>
                  ) : (
                    <div className="vt-step">
                      <button type="button" aria-label={`- ${c.name[lang]}`} onClick={() => add(c.slug, -1)} disabled={!n}>−</button>
                      <b className="tabular">{n}</b>
                      <button type="button" aria-label={`+ ${c.name[lang]}`} onClick={() => add(c.slug, 1)} disabled={remain <= 0}>＋</button>
                    </div>
                  )
                )}
              </li>
            );
          })}
        </ul>

        <section className="vt-rank" id="ranking">
          <h2>{tr("rank", lang)}</h2>
          {tally && tally.total > 0 && <p className="vt-leader">{tr("lead1", lang, { name: ranked[0].name[lang] })}</p>}
          <ol>
            {ranked.map((c, i) => (
              <li key={c.slug} className={c.v > 0 && i < 3 ? (i === 0 ? "top r1" : `r${i + 1}`) : undefined}>
                <span className="vt-no tabular">{i === 0 && c.v > 0 ? "👑" : i + 1}</span>
                {c.photo ? <img src={c.photo} alt="" width={44} height={44} loading="lazy" /> : <span className="vt-ph" />}
                <span className="vt-nm">{i === 0 && c.v > 0 && <small>No.1 </small>}{c.name[lang]}{i < 3 && c.v > 0 && <span className="vt-spark" aria-hidden="true">✦</span>}</span>
                <span className="vt-bar"><i style={{ width: `${(c.v / max) * 100}%` }} /></span>
                <b className="tabular">{c.v}</b>
              </li>
            ))}
          </ol>
        </section>
      </main>

      {ballot && (
        <footer className="vt-foot">
          <div className="vt-wrap">
            <span className="tabular">{tr("remain", lang, { n: remain })}</span>
            <button type="button" className="btn btn-ghost" onClick={() => { setBallot(null); setPicks({}); setMsg(null); }}>{tr("cancel", lang)}</button>
            <button type="button" className="btn" onClick={submit} disabled={busy || remain !== 0}>{tr("send", lang)}</button>
          </div>
        </footer>
      )}
    </div>
  );
}
