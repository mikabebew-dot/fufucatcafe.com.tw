"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { WaitBoard } from "./WaitBoard";
import { CalendarPickup } from "./CalendarPickup";
import { MerchVote } from "./MerchVote";

type Entry = {
  key: string; code: string; at: string; lang: string; short: number; long: number;
  entered: boolean; enteredAt: string | null; leftAt: string | null; regular?: boolean;
};
type Today = { date: string | null; voted?: string[]; groups: number; guests: number; planShort: number; planLong: number; entries: Entry[] };

const LANG_NAME: Record<string, string> = { zh: "中文", en: "English", ja: "日本語", ko: "한국어", th: "泰文", vi: "越南文", id: "印尼文" };
/** 入場到離場的分鐘數（只用來算參考金額，不顯示） */
const stayMin = (e: Entry) =>
  e.enteredAt && e.leftAt ? Math.max(0, Math.round((new Date(e.leftAt).getTime() - new Date(e.enteredAt).getTime()) / 60_000)) : 0;

const fmt = (iso: string) =>
  new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

/**
 * 櫃檯看板：每 4 秒更新一次今日確認紀錄。客人按「確認入場」就算入場；離開時按「客人離場」。
 * 只顯示確認碼、時間、語言、方案人數，沒有任何個資。
 */
export function CounterBoard({
  brand, brandName, other, per10, longMin, vote = false,
}: { brand: string; brandName: string; other: { id: string; name: string }; per10: number; longMin: number; vote?: boolean }) {
  const [data, setData] = useState<Today | null>(null);
  const [error, setError] = useState(false);
  const [updated, setUpdated] = useState<Date | null>(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [filter, setFilter] = useState<"all" | "waiting" | "inside" | "left">("all");
  const [now, setNow] = useState(() => Date.now());

  // 每 30 秒更新時間（候位「已等幾分」、新確認標記）
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  /** 參考金額：依停留時間，以 10 分鐘四捨五入、上限 100 分鐘；悠閒停留每人最低 longMin */
  const fee = (e: Entry) => {
    const blocks = Math.min(10, Math.max(1, Math.round(stayMin(e) / 10)));
    const perShort = blocks * per10;
    const perLong = Math.max(perShort, longMin);
    return { perShort, perLong, total: e.short * perShort + e.long * perLong };
  };

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/checkin?brand=${brand}`, { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      setData(await res.json());
      setError(false);
      setUpdated(new Date());
    } catch {
      setError(true);
    }
  }, [brand]);

  useEffect(() => {
    load();
    const t = setInterval(() => {
      if (document.visibilityState === "visible") load();
    }, 4000);
    return () => clearInterval(t);
  }, [load]);

  /** 標記入場／離場；先在畫面上變更，失敗再改回來 */
  const act = async (e: Entry, action: "enter" | "leave", on: boolean) => {
    setBusy(e.key);
    const stamp = new Date().toISOString();
    const next: Entry =
      action === "enter"
        ? { ...e, entered: on, enteredAt: on ? stamp : null, leftAt: on ? e.leftAt : null }
        : { ...e, leftAt: on ? stamp : null };
    setData((d) => d && { ...d, entries: d.entries.map((x) => (x.key === e.key ? next : x)) });
    try {
      const res = await fetch("/api/checkin", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(action === "enter" ? { brand, key: e.key, entered: on } : { brand, key: e.key, left: on }),
      });
      if (!res.ok) throw new Error();
    } catch {
      setData((d) => d && { ...d, entries: d.entries.map((x) => (x.key === e.key ? e : x)) });
    } finally {
      setBusy(null);
    }
  };

  const all = data?.entries ?? [];
  const stateOf = (e: Entry) => (!e.entered ? "waiting" : e.leftAt ? "left" : "inside");
  const list = useMemo(() => {
    const term = q.trim();
    return all.filter((e) => (term ? e.code.includes(term) : filter === "all" || stateOf(e) === filter));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, q, filter]);
  const voted = new Set(data?.voted ?? []);
  const waiting = all.filter((e) => stateOf(e) === "waiting").length;
  const inside = all.filter((e) => stateOf(e) === "inside");
  const insideGuests = inside.reduce((n, e) => n + e.short + e.long, 0);
  const leftGroups = all.filter((e) => stateOf(e) === "left");
  const insideShort = inside.reduce((n, e) => n + e.short, 0);
  const insideLong = inside.reduce((n, e) => n + e.long, 0);

  return (
    <div className="cb" data-brand={brand}>
      <main className="cb-main">
        <div className="cb-head">
          <div>
            <h1>{brandName}・櫃檯看板</h1>
            <p className={`cb-status${error ? " bad" : ""}`} role="status">
              {error ? "暫時連不上，正在重試…" : updated ? `今天 ${data?.date ?? ""}・${fmt(updated.toISOString())} 更新` : "讀取中…"}
            </p>
          </div>
          <div className="cb-links">
            <a className="btn" href={`/checkin/${brand}?kiosk=1`} target="_blank" rel="noopener">開啟平板確認畫面</a>
            <a className="btn" href={`/checkin/${brand}/cans`}>登記捐罐罐</a>
            <a className="btn btn-ghost" href={`/checkin/${brand}/qr`} target="_blank" rel="noopener">列印入場 QR 立牌</a>
            <a className="btn btn-ghost" href={`/checkin/${brand}/cats/qr`} target="_blank" rel="noopener">列印貓咪介紹 QR 卡</a>
            <a className="btn btn-ghost" href={`/checkin/${other.id}/counter`}>切換到 {other.name}</a>
          </div>
        </div>

        <WaitBoard brand={brand} now={now} />

        {brand === "nukunuku" && <CalendarPickup />}

        {vote && <MerchVote brand={brand} />}

        <div className="cb-tiles">
          <div className="cb-tile cb-tile-inside">
            <span>目前店內 <b className="tabular">{data ? insideGuests : "—"}</b> 人</span>
            <div className="cb-inside-split">
              <span className="cb-chip short">短暫 <b className="tabular">{data ? insideShort : "—"}</b></span>
              <span className="cb-chip long">悠閒 <b className="tabular">{data ? insideLong : "—"}</b></span>
            </div>
          </div>
          <div className="cb-tile"><strong>{data?.groups ?? "—"}</strong><span>今日確認組數</span></div>
          <div className="cb-tile"><strong>{data?.guests ?? "—"}</strong><span>今日確認人數</span></div>
          <div className="cb-tile cb-t-short"><strong>{data?.planShort ?? "—"}</strong><span>今日短暫停留（人）</span></div>
          <div className="cb-tile cb-t-long"><strong>{data?.planLong ?? "—"}</strong><span>今日悠閒停留（人）</span></div>
          <div className="cb-tile"><strong>{data ? leftGroups.length : "—"}</strong><span>已離場（組）</span></div>
        </div>

        <div className="cb-filter" role="tablist" aria-label="篩選">
          {([["all", "全部"], ["inside", `店內 ${inside.length}`], ["left", `已離場 ${leftGroups.length}`], ...(waiting > 0 ? ([["waiting", `未入場 ${waiting}`]] as const) : [])] as const).map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={filter === k} className={filter === k ? "on" : ""} onClick={() => setFilter(k)}>
              {label}
            </button>
          ))}
        </div>

        <input
          className="cb-search tabular"
          inputMode="numeric"
          placeholder="輸入確認碼搜尋"
          aria-label="輸入確認碼搜尋"
          value={q}
          onChange={(e) => setQ(e.target.value.replace(/\D/g, "").slice(0, 4))}
        />

        {data && list.length === 0 && <p className="cb-empty">{q ? "找不到這個確認碼" : filter === "all" ? "今天還沒有客人完成確認。" : "目前沒有符合的組別。"}</p>}
        <ul className="cb-list">
          {list.map((e) => {
            const st = stateOf(e);
            const fresh = st === "inside" && now - new Date(e.at).getTime() < 5 * 60_000;
            return (
              <li key={e.key} className={`cb-item cb-${st}${fresh ? " new" : ""}`}>
                <span className="cb-code tabular">{e.code}</span>
                <div className="cb-meta">
                  <span className="cb-plans">
                    {e.regular && <span className="cb-chip regular">常客</span>}
                    {vote && e.code !== "補登" && (
                      <span className={`cb-chip vote${voted.has(e.key) ? " on" : ""}`}>{voted.has(e.key) ? "♥ 已投票" : "未投票"}</span>
                    )}
                    {e.short > 0 && <span className="cb-chip short">短暫・30 分內 <b className="tabular">{e.short}</b> 人</span>}
                    {e.long > 0 && <span className="cb-chip long">悠閒・40 分以上 <b className="tabular">{e.long}</b> 人</span>}
                  </span>
                  {st === "waiting" && <small className="tabular">{fmt(e.at)} 確認・{LANG_NAME[e.lang] ?? e.lang}・標記為沒有入場</small>}
                  {st === "inside" && e.enteredAt && (
                    <small className="tabular">{fmt(e.enteredAt)} 入場・{LANG_NAME[e.lang] ?? e.lang}</small>
                  )}
                  {st === "left" && e.enteredAt && e.leftAt && (
                    <small className="tabular">
                      {fmt(e.leftAt)} 離場・{LANG_NAME[e.lang] ?? e.lang}・參考 <b>NT${fee(e).total}</b>
                      {e.short > 0 && e.long > 0
                        ? `（短暫每人 ${fee(e).perShort}／悠閒每人 ${fee(e).perLong}）`
                        : `（每人 ${e.long > 0 ? fee(e).perLong : fee(e).perShort}）`}
                    </small>
                  )}
                </div>
                <div className="cb-actions">
                  {st === "waiting" && (
                    <button type="button" className="cb-undo" onClick={() => act(e, "enter", true)} disabled={busy === e.key}>改回已入場</button>
                  )}
                  {st === "inside" && (
                    <>
                      <button type="button" className="btn" onClick={() => act(e, "leave", true)} disabled={busy === e.key}>客人離場</button>
                      <button type="button" className="cb-undo" onClick={() => act(e, "enter", false)} disabled={busy === e.key}>沒有入場</button>
                    </>
                  )}
                  {st === "left" && (
                    <button type="button" className="cb-undo" onClick={() => act(e, "leave", false)} disabled={busy === e.key}>復原離場</button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
        <p className="cb-status">
          <span className="cb-chip short">短暫</span> 30 分鐘以內　<span className="cb-chip long">悠閒</span> 40 分鐘以上。離場後顯示的是依時間自動算的參考金額，實際結帳以櫃檯登記為準。入場確認只記錄確認碼、時間、語言和方案人數，不記錄任何個資。
        </p>
      </main>
    </div>
  );
}
