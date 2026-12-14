"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";

type Code = { code: string; amount: number; n: number; issuedAt: string; exp: string; used: boolean };

const PIN_KEY = "counter:pin";
const show = (c: string) => `${c.slice(0, 4)}-${c.slice(4)}`;
const fmt = (iso: string) =>
  new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));
const fmtDay = (iso: string) => new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric" }).format(new Date(iso));

/**
 * 櫃檯看板：文創商品投票碼。輸入這筆文創商品的金額，每滿 100 元 1 票。
 * 需要櫃檯密碼（和看候位電話同一組），輸入一次後這台平板會記住。
 */
export function MerchVote({ brand }: { brand: string }) {
  const [pin, setPin] = useState("");
  const [pinOk, setPinOk] = useState(false);
  const [amount, setAmount] = useState("");
  const [last, setLast] = useState<(Code & { qr?: string }) | null>(null);
  const [list, setList] = useState<Code[]>([]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  const load = useCallback(
    async (p: string) => {
      try {
        const r = await fetch(`/api/vote/merch?brand=${brand}`, { headers: { "x-counter-pin": p }, cache: "no-store" });
        if (r.status === 401) {
          setPinOk(false);
          return false;
        }
        const j = (await r.json()) as { list?: Code[] };
        setList(j.list ?? []);
        setPinOk(true);
        return true;
      } catch {
        return pinOk;
      }
    },
    [brand, pinOk],
  );

  useEffect(() => {
    try {
      const saved = localStorage.getItem(PIN_KEY);
      if (saved) {
        setPin(saved);
        load(saved);
      }
    } catch {
      /* 略過 */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 打開時每 10 秒更新「已使用」狀態
  useEffect(() => {
    if (!open || !pinOk) return;
    const t = setInterval(() => document.visibilityState === "visible" && load(pin), 10_000);
    return () => clearInterval(t);
  }, [open, pinOk, pin, load]);

  const unlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (await load(pin)) {
      try {
        localStorage.setItem(PIN_KEY, pin);
      } catch {
        /* 略過 */
      }
    } else setErr("密碼不對");
  };

  const n = Math.floor((Number(amount) || 0) / 100);

  const issue = async (e: React.FormEvent) => {
    e.preventDefault();
    if (n < 1) return;
    setBusy(true);
    setErr("");
    try {
      const r = await fetch("/api/vote/merch", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ brand, pin, amount: Math.round(Number(amount)) }),
      });
      const j = (await r.json()) as Code & { ok: boolean; reason?: string };
      if (!j.ok) {
        setErr(j.reason === "pin" ? "密碼不對，請重新輸入" : j.reason === "zero" ? "未滿 100 元，沒有票" : "產生失敗，請再試一次");
        if (j.reason === "pin") setPinOk(false);
        return;
      }
      const qr = await QRCode.toDataURL(`${window.location.origin}/vote/${brand}?code=${j.code}`, { margin: 1, width: 320 }).catch(() => undefined);
      setLast({ ...j, qr });
      setAmount("");
      load(pin);
    } catch {
      setErr("產生失敗，請再試一次");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="cb-merch">
      <button type="button" className="cb-merch-head" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <span>♥ 人氣王投票・文創商品發票碼</span>
        <small>{open ? "收起" : list.length ? `今天已發 ${list.length} 組` : "展開"}</small>
      </button>
      {open && !pinOk && (
        <form className="cb-merch-row" onSubmit={unlock}>
          <input type="password" inputMode="numeric" placeholder="櫃檯密碼" aria-label="櫃檯密碼" value={pin} onChange={(e) => setPin(e.target.value)} />
          <button type="submit" className="btn">確認</button>
          {err && <p className="cb-merch-err">{err}</p>}
        </form>
      )}
      {open && pinOk && (
        <>
          <form className="cb-merch-row" onSubmit={issue}>
            <input
              className="tabular" inputMode="numeric" placeholder="文創商品金額" aria-label="文創商品金額"
              value={amount} onChange={(e) => setAmount(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
            <button type="submit" className="btn" disabled={busy || n < 1}>{n >= 1 ? `產生 ${n} 票投票碼` : "滿 100 元 1 票"}</button>
            {err && <p className="cb-merch-err">{err}</p>}
          </form>
          {last && (
            <div className="cb-merch-last">
              {last.qr && <img src={last.qr} alt="" width={160} height={160} />}
              <div>
                <p className="cb-merch-code tabular">{show(last.code)}</p>
                <p>NT${last.amount}・<b>{last.n} 票</b>・{fmtDay(last.exp)} 前有效</p>
                <p className="cb-merch-hint">請客人用手機掃 QR code，或到 fufucatcafe.com.tw/vote/{brand} 輸入投票碼。</p>
              </div>
            </div>
          )}
          {list.length > 0 && (
            <ul className="cb-merch-list">
              {list.map((c) => (
                <li key={c.code} className={c.used ? "used" : ""}>
                  <span className="tabular">{show(c.code)}</span>
                  <span className="tabular">{fmt(c.issuedAt)}・NT${c.amount}・{c.n} 票</span>
                  <b>{c.used ? "已投票" : "未使用"}</b>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
