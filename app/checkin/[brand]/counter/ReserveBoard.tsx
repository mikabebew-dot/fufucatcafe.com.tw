"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { PendingResv } from "./PendingResv";

type Resv = {
  _key: string; time: string; size: number; name?: string; phone?: string;
  state: "pending" | "booked" | "arrived" | "noshow" | "cancelled" | "declined"; createdAt: string; source?: string;
};

const taipeiToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const at = (date: string, time: string) => new Date(`${date}T${time}:00+08:00`).getTime();
const showPhone = (p = "") => (/^09\d{8}$/.test(p) ? `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7)}` : p);
/** 店規：預約只保留 5 分鐘 */
const HOLD_MIN = 5;
const STATE_LABEL: Record<Resv["state"], string> = { pending: "待確認", booked: "預約中", arrived: "已到店", noshow: "未到", cancelled: "已取消", declined: "不同意" };

/**
 * 櫃檯看板「預約」區：登記預約（日期、時間、人數、姓名、手機），當天標記已到店／未到／取消。
 * 最上方提示「接下來 1 小時內的預約」，接現場客人時好控場。不用密碼。
 */
export function ReserveBoard({ brand, now }: { brand: string; now: number }) {
  const [date, setDate] = useState(taipeiToday);
  const [list, setList] = useState<Resv[] | null>(null);
  const [todayList, setTodayList] = useState<Resv[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ time: "", size: 2, name: "", phone: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const today = taipeiToday();

  const load = useCallback(async () => {
    try {
      const [a, t] = await Promise.all([
        fetch(`/api/checkin/reserve?brand=${brand}&date=${date}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
        date === today ? Promise.resolve(null) : fetch(`/api/checkin/reserve?brand=${brand}&date=${today}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)),
      ]);
      if (a) setList(a.list);
      if (date === today) setTodayList(a?.list ?? []);
      else if (t) setTodayList(t.list);
    } catch {
      /* 下次再試 */
    }
  }, [brand, date, today]);

  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), 15_000);
    return () => clearInterval(t);
  }, [load]);

  // 接下來 1 小時內（含已過預約時間、還在 5 分鐘保留內的）
  const soon = useMemo(
    () => todayList.filter((r) => r.state === "booked" && at(today, r.time) <= now + 60 * 60_000 && at(today, r.time) >= now - HOLD_MIN * 60_000),
    [todayList, today, now],
  );

  const add = async () => {
    setErr(null);
    const phone = form.phone.replace(/[\s\-()]/g, "");
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(form.time)) return setErr("請填入場時間");
    if (!form.name.trim()) return setErr("請填姓名");
    if (!/^(09\d{8}|\+?\d{8,15})$/.test(phone)) return setErr("手機號碼格式不對");
    setBusy("add");
    try {
      const res = await fetch("/api/checkin/reserve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brand, date, time: form.time, size: form.size, name: form.name.trim(), phone }),
      });
      if (!res.ok) throw new Error();
      setForm({ time: "", size: 2, name: "", phone: "" });
      setOpen(false);
      load();
    } catch {
      setErr("登記失敗，請再試一次");
    } finally {
      setBusy(null);
    }
  };

  const mark = async (r: Resv, state: Resv["state"]) => {
    setBusy(r._key);
    setList((l) => l && l.map((x) => (x._key === r._key ? { ...x, state } : x)));
    try {
      await fetch("/api/checkin/reserve", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brand, date, key: r._key, state }),
      });
    } finally {
      setBusy(null);
      load();
    }
  };

  const active = (list ?? []).filter((r) => r.state === "booked");
  const done = (list ?? []).filter((r) => r.state !== "booked" && r.state !== "pending");

  return (
    <section className="cb-resv">
      <div className={`cb-resv-soon${soon.length ? " on" : ""}`} role="status">
        {soon.length ? (
          <>
            <strong>接下來 1 小時內有預約：{soon.length} 組・{soon.reduce((n, r) => n + r.size, 0)} 人</strong>
            <span>{soon.map((r) => `${r.time} ${r.name ?? ""} ${r.size} 人`).join("　")}</span>
          </>
        ) : (
          <span>接下來 1 小時內沒有預約</span>
        )}
      </div>

      <PendingResv brand={brand} onChanged={load} />

      <div className="cb-wait-head">
        <h2>
          預約
          <small>{date === today ? "今天" : date}：{active.length} 組・{active.reduce((n, r) => n + r.size, 0)} 人</small>
        </h2>
        <div className="cb-resv-tools">
          <input type="date" className="cb-resv-date" value={date} min={today} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="預約日期" />
          {date !== today && <button type="button" className="cb-undo" onClick={() => setDate(today)}>回到今天</button>}
          <button type="button" className="btn" onClick={() => setOpen(!open)}>{open ? "收起" : "新增預約"}</button>
        </div>
      </div>

      {open && (
        <div className="cb-resv-form">
          <label>入場時間<input type="time" value={form.time} onChange={(e) => setForm({ ...form, time: e.target.value })} /></label>
          <label>人數
            <span className="cb-resv-size">
              <button type="button" onClick={() => setForm({ ...form, size: Math.max(1, form.size - 1) })} aria-label="減少">−</button>
              <b className="tabular">{form.size}</b>
              <button type="button" onClick={() => setForm({ ...form, size: Math.min(30, form.size + 1) })} aria-label="增加">+</button>
            </span>
          </label>
          <label>姓名<input type="text" value={form.name} maxLength={30} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="王小明" /></label>
          <label>手機<input type="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="0912 345 678" /></label>
          {err && <p className="cb-resv-err" role="alert">{err}</p>}
          <button type="button" className="btn cb-resv-submit" onClick={add} disabled={busy === "add"}>{busy === "add" ? "登記中…" : `登記${date === today ? "今天" : ` ${date} `}的預約`}</button>
        </div>
      )}

      {list && list.length === 0 && <p className="cb-status">{date === today ? "今天" : "這天"}還沒有預約。</p>}

      {active.length > 0 && (
        <ul className="cb-list">
          {active.map((r) => {
            const late = date === today && now > at(date, r.time) + HOLD_MIN * 60_000;
            return (
              <li key={r._key} className={`cb-item${late ? " cb-resv-late" : ""}`}>
                <span className="cb-code tabular">{r.time}</span>
                <div className="cb-meta">
                  <span>
                    {r.source === "line" && <span className="cb-chip cb-line">LINE</span>}{r.name}・{r.size} 人・{r.phone ? <a href={`tel:${r.phone}`} className="tabular">{showPhone(r.phone)}</a> : "—"}
                  </span>
                  {late && <small className="cb-resv-latetag">已超過保留時間 {HOLD_MIN} 分鐘</small>}
                </div>
                <div className="cb-actions">
                  {date === today && <button type="button" className="btn" onClick={() => mark(r, "arrived")} disabled={busy === r._key}>已到店</button>}
                  {date === today && <button type="button" className="cb-undo" onClick={() => mark(r, "noshow")} disabled={busy === r._key}>未到</button>}
                  <button type="button" className="cb-undo" onClick={() => mark(r, "cancelled")} disabled={busy === r._key}>取消</button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {done.length > 0 && (
        <ul className="cb-list">
          {done.map((r) => (
            <li key={r._key} className="cb-item cb-left">
              <span className="cb-code tabular">{r.time}</span>
              <div className="cb-meta">
                <span>{r.name ?? "（已刪除）"}・{r.size} 人・{STATE_LABEL[r.state]}</span>
              </div>
              <div className="cb-actions">
                <button type="button" className="cb-undo" onClick={() => mark(r, "booked")} disabled={busy === r._key}>改回預約</button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="cb-status">客人入場頁只會看到接下來 1 小時內的預約：時間、姓氏、人數、手機後三碼。預約日過後，姓名與電話會自動刪除。</p>
    </section>
  );
}
