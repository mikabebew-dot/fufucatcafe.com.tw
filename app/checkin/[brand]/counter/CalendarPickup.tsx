"use client";

import { useCallback, useEffect, useState } from "react";
import { shouldPoll } from "@/lib/checkin/hours";

type Order = { id: number; code: string; name: string; phone3: string; qty: number };

/**
 * NUKUNUKU 櫃檯看板：貓七 2027 桌曆「已付款、等自取」的名單。
 * 沒有待取訂單時整塊不顯示。按「已取貨」會同步到協會網站的桌曆後台，並通知訂購人。
 */
export function CalendarPickup() {
  const [list, setList] = useState<Order[] | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/checkin/calendar", { cache: "no-store" });
      if (!res.ok) return;
      setList(((await res.json()) as { orders: Order[] }).orders);
    } catch {
      /* 下次再試 */
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(() => shouldPoll() && load(), 30_000);
    return () => clearInterval(t);
  }, [load]);

  const pick = async (o: Order) => {
    if (!window.confirm(`確認 ${o.code} ${o.name}（手機末三碼 ${o.phone3}）已取走 ${o.qty} 本桌曆？`)) return;
    setBusy(o.id);
    setErr("");
    try {
      const res = await fetch("/api/checkin/calendar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: o.id }),
      });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error || "");
      setList((l) => l && l.filter((x) => x.id !== o.id));
    } catch (e) {
      setErr(`${o.code} 沒有更新成功${e instanceof Error && e.message ? `：${e.message}` : ""}，請再按一次`);
      load();
    } finally {
      setBusy(null);
    }
  };

  if (!list || list.length === 0) return null;
  const books = list.reduce((n, o) => n + o.qty, 0);

  return (
    <section className="cb-wait cb-cal">
      <div className="cb-wait-head">
        <h2>
          📅 桌曆自取
          <small>待取貨 {list.length} 筆・{books} 本</small>
        </h2>
      </div>
      <p className="cb-status">
        這些訂單<b>都已付款</b>，<b>不用再進 POS 結帳</b>。請客人報訂單編號和姓名，核對手機末三碼後交貨，再按「已取貨」。
      </p>
      {err && <p className="cb-status bad" role="alert">{err}</p>}
      <ul className="cb-list">
        {list.map((o) => (
          <li key={o.id} className="cb-item cb-cal-item">
            <span className="cb-code tabular">{o.code}</span>
            <div className="cb-meta">
              <span><b>{o.name}</b>・<b className="tabular">{o.qty}</b> 本</span>
              <small className="tabular">手機末三碼 <b>{o.phone3 || "—"}</b></small>
            </div>
            <div className="cb-actions">
              <button type="button" className="btn" onClick={() => pick(o)} disabled={busy === o.id}>已取貨</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
