"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type Cat = { _id: string; name: string; status: string; thumb?: string };
type Recent = { _id: string; date: string; donor: string; cans: number; cat?: string; hasPhoto: boolean; createdAt: string };

const PIN_KEY = "fufu-staff-pin";
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Taipei" }).format(new Date());
const hhmm = (iso: string) =>
  new Intl.DateTimeFormat("zh-TW", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(iso));

const readPin = () => {
  try {
    return localStorage.getItem(PIN_KEY) ?? "";
  } catch {
    return "";
  }
};
const savePin = (v: string | null) => {
  try {
    if (v) localStorage.setItem(PIN_KEY, v);
    else localStorage.removeItem(PIN_KEY);
  } catch {
    /* 無痕模式等情況存不了，每次輸入即可 */
  }
};

/** 照片先在手機上縮到最長邊 1600px、轉 JPEG，上傳比較快 */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file);
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bmp.width * scale);
    canvas.height = Math.round(bmp.height * scale);
    canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob ?? file;
  } catch {
    return file;
  }
}

export function CansForm({ brand, brandName, logo }: { brand: string; brandName: string; logo: string }) {
  const [pin, setPin] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [authed, setAuthed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [pinError, setPinError] = useState("");

  const [cats, setCats] = useState<Cat[]>([]);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [donor, setDonor] = useState("");
  const [cans, setCans] = useState(1);
  const [cat, setCat] = useState<string>("");
  const [message, setMessage] = useState("");
  const [photo, setPhoto] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState("");
  const [error, setError] = useState("");
  const [confirmDel, setConfirmDel] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(
    async (p: string) => {
      const res = await fetch(`/api/checkin/cans?brand=${brand}`, { headers: { "x-staff-pin": p }, cache: "no-store" });
      if (res.status === 401) return "pin" as const;
      if (!res.ok) return "fail" as const;
      const d = (await res.json()) as { cats: Cat[]; recent: Recent[] };
      setCats(d.cats);
      setRecent(d.recent);
      return "ok" as const;
    },
    [brand],
  );

  const tryPin = useCallback(
    async (p: string, remember: boolean) => {
      setChecking(true);
      setPinError("");
      const r = await load(p).catch(() => "fail" as const);
      setChecking(false);
      if (r === "ok") {
        setPin(p);
        setAuthed(true);
        if (remember) savePin(p);
      } else if (r === "pin") {
        savePin(null);
        setPinError(remember ? "密碼不對，請再試一次" : "");
      } else {
        setPinError("暫時連不上，請稍後再試");
      }
    },
    [load],
  );

  useEffect(() => {
    const saved = readPin();
    if (saved) tryPin(saved, false);
    else setChecking(false);
  }, [tryPin]);

  useEffect(() => {
    if (!photo) return setPreview(null);
    const url = URL.createObjectURL(photo);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  const reset = () => {
    setDonor("");
    setCans(1);
    setCat("");
    setMessage("");
    setPhoto(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    setError("");
    setDone("");
    try {
      const f = new FormData();
      f.set("pin", pin);
      f.set("brand", brand);
      f.set("donor", donor.trim() || "匿名");
      f.set("cans", String(cans));
      f.set("cat", cat);
      f.set("message", message.trim());
      if (photo) f.set("photo", await shrink(photo), "photo.jpg");
      const res = await fetch("/api/checkin/cans", { method: "POST", body: f });
      if (res.status === 401) {
        savePin(null);
        setAuthed(false);
        setPinError("密碼已更換，請重新輸入");
        return;
      }
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error === "not-foster" ? "這隻貓不是中途貓，請重新選擇" : d.error === "bad-photo" ? "照片格式不支援或太大，請換一張" : "沒有送出成功，請再按一次");
        return;
      }
      const name = cats.find((c) => c._id === cat)?.name ?? "中途貓們";
      setDone(`已登上捐罐牆：${donor.trim() || "匿名"} → ${name} × ${cans} 罐`);
      reset();
      load(pin);
    } catch {
      setError("沒有送出成功，請檢查網路後再按一次");
    } finally {
      setSending(false);
    }
  };

  const remove = async (id: string) => {
    setConfirmDel(null);
    const res = await fetch("/api/checkin/cans", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin, brand, id }) });
    if (res.ok) {
      setRecent((r) => r.filter((x) => x._id !== id));
      setDone("已刪除這筆紀錄");
    } else setError("刪除失敗：只能刪除今天在這家店登記的紀錄");
  };

  const head = (
    <header className="ck-top">
      <div className="ck-brand">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logo} alt="" width={40} height={40} />
        <div className="ck-brand-text">
          <strong>{brandName}</strong>
          <small>登記捐罐罐</small>
        </div>
      </div>
      <a className="btn btn-ghost cn-back" href={`/checkin/${brand}/counter`}>← 回櫃檯看板</a>
    </header>
  );

  if (!authed) {
    return (
      <div className="ck cn" data-brand={brand}>
        {head}
        <main className="cn-main">
          <form
            className="cn-card"
            onSubmit={(e) => {
              e.preventDefault();
              if (pinInput.trim()) tryPin(pinInput.trim(), true);
            }}
          >
            <h1>輸入櫃檯密碼</h1>
            <p className="ck-small">這台裝置輸入一次後會記住，之後不用再輸入。</p>
            <input
              className="cn-input cn-pin"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              aria-label="櫃檯密碼"
              autoFocus
            />
            {pinError && <p className="cn-error" role="alert">{pinError}</p>}
            <button className="btn btn-block" disabled={checking || !pinInput.trim()}>{checking ? "確認中…" : "進入"}</button>
          </form>
        </main>
      </div>
    );
  }

  const isToday = (r: Recent) => r.date === today();

  return (
    <div className="ck cn" data-brand={brand}>
      {head}
      <main className="cn-main">
        {done && <p className="cn-done" role="status">{done}</p>}
        {error && <p className="cn-error" role="alert">{error}</p>}

        <form className="cn-card" onSubmit={submit}>
          <h1>客人兌換了捐罐罐</h1>

          <label className="cn-field">
            <span>捐罐人暱稱</span>
            <input className="cn-input" value={donor} maxLength={20} placeholder="匿名" onChange={(e) => setDonor(e.target.value)} />
            <small>會公開在官網。先問客人想用什麼暱稱，不想公開就留空（顯示「匿名」）。不要填全名或電話。</small>
          </label>

          <div className="cn-field">
            <span>罐數</span>
            <div className="cn-stepper">
              <button type="button" onClick={() => setCans((n) => Math.max(1, n - 1))} aria-label="減少一罐" disabled={cans <= 1}>−</button>
              <output aria-live="polite">{cans}</output>
              <button type="button" onClick={() => setCans((n) => Math.min(50, n + 1))} aria-label="增加一罐">＋</button>
            </div>
          </div>

          <fieldset className="cn-field">
            <legend>送給哪隻中途貓</legend>
            <div className="cn-cats">
              <button type="button" className={`cn-cat${cat === "" ? " on" : ""}`} aria-pressed={cat === ""} onClick={() => setCat("")}>
                <span className="cn-thumb none">？</span>
                <b>還沒決定</b>
              </button>
              {cats.map((c) => (
                <button key={c._id} type="button" className={`cn-cat${cat === c._id ? " on" : ""}`} aria-pressed={cat === c._id} onClick={() => setCat(c._id)}>
                  {c.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className="cn-thumb" src={c.thumb} alt="" width={56} height={56} loading="lazy" />
                  ) : (
                    <span className="cn-thumb none">🐾</span>
                  )}
                  <b>{c.name}</b>
                </button>
              ))}
            </div>
            {cats.length === 0 && <small>後台還沒有狀態是「可認養／媒合中／休養中」的 NUKUNUKU 貓，可以先選「還沒決定」。</small>}
          </fieldset>

          <label className="cn-field">
            <span>給貓咪的話（選填，會公開）</span>
            <input className="cn-input" value={message} maxLength={60} onChange={(e) => setMessage(e.target.value)} />
          </label>

          <div className="cn-field">
            <span>貓咪吃罐罐的照片（選填）</span>
            <input ref={fileRef} className="cn-file" type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => setPhoto(e.target.files?.[0] ?? null)} />
            {preview && (
              <div className="cn-preview">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={preview} alt="照片預覽" />
                <button type="button" className="cb-undo" onClick={() => { setPhoto(null); if (fileRef.current) fileRef.current.value = ""; }}>移除照片</button>
              </div>
            )}
          </div>

          <button className="btn btn-block cn-submit" disabled={sending}>{sending ? "送出中…" : `送出・登上捐罐牆`}</button>
        </form>

        <section className="cn-card">
          <h2>{brandName} 最近的登記</h2>
          {recent.length ? (
            <ul className="cn-recent">
              {recent.map((r) => (
                <li key={r._id}>
                  <div>
                    <b>{r.donor} → {r.cat ?? "中途貓們"} × {r.cans} 罐</b>
                    <small>{hhmm(r.createdAt)}{r.hasPhoto ? "・有照片" : ""}</small>
                  </div>
                  {isToday(r) &&
                    (confirmDel === r._id ? (
                      <span className="cn-del">
                        <button type="button" className="btn cn-danger" onClick={() => remove(r._id)}>確定刪除</button>
                        <button type="button" className="cb-undo" onClick={() => setConfirmDel(null)}>取消</button>
                      </span>
                    ) : (
                      <button type="button" className="cb-undo" onClick={() => setConfirmDel(r._id)}>登記錯了，刪除</button>
                    ))}
                </li>
              ))}
            </ul>
          ) : (
            <p className="ck-small">還沒有登記紀錄。</p>
          )}
          <p className="ck-small">只能刪除今天登記的。更早的紀錄要修改，請找 Mika 從後台處理。</p>
        </section>

        <p className="ck-small" style={{ textAlign: "center" }}>
          <a href="/donations" target="_blank" rel="noopener">看官網捐罐牆 ↗</a>
        </p>
      </main>
    </div>
  );
}
