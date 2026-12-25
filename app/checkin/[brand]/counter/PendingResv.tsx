"use client";

import { useCallback, useEffect, useState } from "react";

type Pending = { _key: string; date: string; time: string; size: number; name?: string; phone?: string; message?: string };
type Edit = { date: string; time: string; size: number; name: string; phone: string };

const WEEK = ["日", "一", "二", "三", "四", "五", "六"];
const md = (date: string) => {
  const d = new Date(`${date}T12:00:00+08:00`);
  return `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}（${WEEK[d.getUTCDay()]}）`;
};
const showPhone = (p = "") => (/^09\d{8}$/.test(p) ? `${p.slice(0, 4)} ${p.slice(4, 7)} ${p.slice(7)}` : p);

/**
 * 待確認預約（來自 LINE AI 客服）：店員或 Mika 按「同意」才正式加入預約，並由 AI 客服用 LINE 回覆客人。
 * 沒有待確認的預約時整區不顯示。
 */
export function PendingResv({ brand, onChanged }: { brand: string; onChanged: () => void }) {
  const [list, setList] = useState<Pending[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [edit, setEdit] = useState<Edit | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/checkin/reserve?brand=${brand}&pending=1`, { cache: "no-store" });
      if (res.ok) setList((await res.json()).list);
    } catch {
      /* 下次再試 */
    }
  }, [brand]);

  useEffect(() => {
    load();
    const t = setInterval(() => document.visibilityState === "visible" && load(), 15_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 6000);
    return () => clearTimeout(t);
  }, [msg]);

  const approve = async (p: Pending, e: Edit) => {
    const phone = e.phone.replace(/[\s\-()]/g, "");
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time) || !e.name.trim() || !/^(09\d{8}|\+?\d{8,15})$/.test(phone)) {
      setMsg("資料不完整：請確認時間、姓名、手機");
      return;
    }
    setBusy(p._key);
    try {
      const res = await fetch("/api/checkin/reserve", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "approve", brand, date: p.date, key: p._key, edit: { ...e, name: e.name.trim(), phone } }),
      });
      const j = (await res.json()) as { ok?: boolean; lineSent?: boolean };
      if (!res.ok || !j.ok) throw new Error();
      setMsg(j.lineSent ? "已加入預約，並用 LINE 通知客人預約成功" : "已加入預約；LINE 回覆沒有送出，請自行在 LINE 回覆客人");
      setEditing(null);
      setEdit(null);
      load();
      onChanged();
    } catch {
      setMsg("同意失敗，請再試一次");
    } finally {
      setBusy(null);
    }
  };

  const decline = async (p: Pending) => {
    setBusy(p._key);
    try {
      await fetch("/api/checkin/reserve", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brand, date: p.date, key: p._key, state: "declined" }),
      });
      setMsg("已標記不同意。請記得在 LINE 回覆客人。");
      load();
    } finally {
      setBusy(null);
    }
  };

  if (list.length === 0 && !msg) return null;

  return (
    <div className="cb-pending">
      <h3>待確認預約（來自 LINE）<small>{list.length} 筆</small></h3>
      {msg && <p className="cb-pending-msg" role="status">{msg}</p>}
      <ul className="cb-pending-list">
        {list.map((p) => (
          <li key={p._key} className="cb-pending-item">
            {editing === p._key && edit ? (
              <div className="cb-resv-form">
                <label>日期<input type="date" value={edit.date} onChange={(e) => setEdit({ ...edit, date: e.target.value })} /></label>
                <label>入場時間<input type="time" value={edit.time} onChange={(e) => setEdit({ ...edit, time: e.target.value })} /></label>
                <label>人數
                  <span className="cb-resv-size">
                    <button type="button" onClick={() => setEdit({ ...edit, size: Math.max(1, edit.size - 1) })} aria-label="減少">−</button>
                    <b className="tabular">{edit.size}</b>
                    <button type="button" onClick={() => setEdit({ ...edit, size: Math.min(30, edit.size + 1) })} aria-label="增加">+</button>
                  </span>
                </label>
                <label>姓名<input type="text" value={edit.name} maxLength={30} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></label>
                <label>手機<input type="tel" inputMode="tel" value={edit.phone} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></label>
                <div className="cb-pending-actions cb-resv-submit">
                  <button type="button" className="btn" onClick={() => approve(p, edit)} disabled={busy === p._key}>確認同意</button>
                  <button type="button" className="cb-undo" onClick={() => { setEditing(null); setEdit(null); }}>取消修改</button>
                </div>
              </div>
            ) : (
              <>
                <p className="cb-pending-main tabular">
                  <strong>{md(p.date)} {p.time}</strong>・{p.size} 人・{p.name}・{p.phone ? <a href={`tel:${p.phone}`}>{showPhone(p.phone)}</a> : "—"}
                </p>
                {p.message && <p className="cb-pending-raw">客人原本的訊息：「{p.message}」</p>}
                <div className="cb-pending-actions">
                  <button
                    type="button"
                    className="btn"
                    disabled={busy === p._key}
                    onClick={() => approve(p, { date: p.date, time: p.time, size: p.size, name: p.name ?? "", phone: p.phone ?? "" })}
                  >
                    同意
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    disabled={busy === p._key}
                    onClick={() => { setEditing(p._key); setEdit({ date: p.date, time: p.time, size: p.size, name: p.name ?? "", phone: p.phone ?? "" }); }}
                  >
                    修改後同意
                  </button>
                  <button type="button" className="cb-undo" disabled={busy === p._key} onClick={() => decline(p)}>不同意</button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
