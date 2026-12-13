"use client";

/**
 * 聖誕節裝飾：只在台灣時間 12/1–12/26 自動出現，過了就自己消失，不用記得關。
 * - Garland：掛在頁首下緣的一串小燈泡（會輕輕閃）
 * - SantaHat：FUFU 圓形 logo 上的小聖誕帽
 * - Snow：畫面上緩緩飄落的小雪花（不擋點擊；系統設定「減少動態」時不顯示）
 */
import { useEffect, useState } from "react";

function inSeason() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Taipei", month: "numeric", day: "numeric" }).formatToParts(new Date());
  const m = Number(parts.find((p) => p.type === "month")?.value);
  const d = Number(parts.find((p) => p.type === "day")?.value);
  return m === 12 && d <= 26;
}

function useSeason() {
  const [on, setOn] = useState(false);
  useEffect(() => setOn(inSeason()), []);
  return on;
}

const BULBS = ["#c0392b", "#4f7a72", "#d9a441", "#a75337", "#4f7a72", "#c0392b", "#d9a441"];

export function ChristmasGarland() {
  const on = useSeason();
  if (!on) return null;
  const n = 28;
  return (
    <div className="xmas-garland" aria-hidden="true">
      <svg viewBox="0 0 1000 24" preserveAspectRatio="none">
        <path d="M0 4 Q 17.9 18 35.7 4 T 71.4 4 T 107 4 T 143 4 T 179 4 T 214 4 T 250 4 T 286 4 T 321 4 T 357 4 T 393 4 T 429 4 T 464 4 T 500 4 T 536 4 T 571 4 T 607 4 T 643 4 T 679 4 T 714 4 T 750 4 T 786 4 T 821 4 T 857 4 T 893 4 T 929 4 T 964 4 T 1000 4" />
      </svg>
      <div className="xmas-bulbs">
        {Array.from({ length: n }, (_, i) => (
          <i key={i} style={{ background: BULBS[i % BULBS.length], color: BULBS[i % BULBS.length], animationDelay: `${(i % 5) * 0.6}s` }} />
        ))}
      </div>
    </div>
  );
}

export function SantaHat({ className = "xmas-hat" }: { className?: string }) {
  const on = useSeason();
  if (!on) return null;
  return (
    <svg className={className} viewBox="0 0 40 34" aria-hidden="true">
      <path d="M6 26 C 10 10, 22 2, 33 8 C 30 12, 30 18, 32 24 Z" fill="#c0392b" />
      <rect x="3" y="23" width="32" height="8" rx="4" fill="#fffdf9" stroke="#e4e0db" strokeWidth="0.8" />
      <circle cx="34" cy="8" r="4.2" fill="#fffdf9" stroke="#e4e0db" strokeWidth="0.8" />
    </svg>
  );
}

export function ChristmasSnow() {
  const on = useSeason();
  if (!on) return null;
  const flakes = Array.from({ length: 22 }, (_, i) => {
    const left = (i * 37) % 100;
    const size = 4 + ((i * 7) % 5);
    const dur = 11 + ((i * 13) % 9);
    const delay = -((i * 17) % 20);
    const drift = ((i % 2 ? 1 : -1) * (12 + ((i * 5) % 18)));
    return (
      <i
        key={i}
        style={{
          left: `${left}%`,
          width: size,
          height: size,
          animationDuration: `${dur}s`,
          animationDelay: `${delay}s`,
          ["--drift" as string]: `${drift}px`,
        }}
      />
    );
  });
  return <div className="xmas-snow" aria-hidden="true">{flakes}</div>;
}
