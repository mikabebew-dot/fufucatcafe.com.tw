"use client";

import { useState } from "react";

export type ShelfCan = { cat: string; donor?: string; date: string };

const SLOTS = 30;

/** 罐罐架：本月每捐 1 罐就放上 1 格（共 30 格），點罐子看是送給哪隻貓 */
export function CanShelf({ cans, label, hint }: { cans: ShelfCan[]; label: string; hint: string }) {
  const [sel, setSel] = useState<number | null>(null);
  const W = 600, H = 330, rows = 3, per = SLOTS / rows, pad = 18;
  const rowH = (H - pad * 2) / rows, slotW = (W - pad * 2) / per;
  const cw = slotW * 0.74, ch = Math.min(rowH * 0.64, cw * 1.3);
  const filled = Math.min(SLOTS, cans.length);
  const cur = sel !== null ? cans[sel] : null;
  return (
    <div className="can-shelf-wrap">
      <svg className="can-shelf" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        {Array.from({ length: rows }, (_, r) => {
          const base = pad + rowH * (r + 1) - 10;
          return (
            <g key={r}>
              <rect x={pad} y={base} width={W - pad * 2} height={10} rx={4} className="board" />
              {Array.from({ length: per }, (_, i) => {
                const order = (rows - 1 - r) * per + i; // 從最下層開始放
                const x = pad + slotW * i + (slotW - cw) / 2, y = base - ch;
                if (order >= filled) {
                  return <rect key={i} x={x} y={y} width={cw} height={ch} rx={cw * 0.16} className="slot" />;
                }
                const hw = cw * 0.46, hh = ch * 0.3, hx = x + (cw - hw) / 2, hy = y + ch * 0.37;
                const c = cans[order];
                return (
                  <g
                    key={i}
                    className={"can" + (sel === order ? " on" : "")}
                    style={{ animationDelay: `${order * 35}ms` }}
                    role="button"
                    tabIndex={0}
                    aria-label={`${c.cat}${c.donor ? "・" + c.donor : ""}`}
                    onClick={() => setSel(sel === order ? null : order)}
                    onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setSel(sel === order ? null : order)}
                  >
                    <rect x={x} y={y} width={cw} height={ch} rx={cw * 0.16} className="tin" />
                    <rect x={x} y={y + ch * 0.3} width={cw} height={ch * 0.42} className={order % 3 ? "label-a" : "label-b"} />
                    <path
                      className="tin"
                      transform={`translate(${hx} ${hy}) scale(${hw} ${hh})`}
                      d="M.5 1C.18.76 0 .56 0 .32 0 .12.15 0 .3 0 .4 0 .47.06.5.14.53.06.6 0 .7 0 .85 0 1 .12 1 .32 1 .56.82.76.5 1Z"
                    />
                    <rect x={x} y={y} width={cw} height={ch * 0.1} rx={cw * 0.08} className="lid" />
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
      <p className="can-pick" aria-live="polite">
        {cur ? <><b>{cur.cat}</b>{cur.donor ? `・${cur.donor}` : ""}<small>{cur.date}</small></> : filled > 0 ? hint : " "}
      </p>
    </div>
  );
}
