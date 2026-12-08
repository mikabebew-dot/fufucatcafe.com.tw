"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { SanityImage } from "@/components/SanityImage";
import { Link } from "@/i18n/navigation";
import type { FloorCat } from "@/lib/types";

type Trait = "active" | "playful" | "gentle" | "shy" | "cuddly" | "catf" | "smart" | "foodie";

/** 後台「個性標籤」（中文）對應到測驗用的特質 */
const KEYWORDS: Record<Trait, string[]> = {
  active: ["活潑", "好動", "調皮", "搗蛋"],
  playful: ["愛玩", "玩耍", "逗貓棒"],
  gentle: ["溫和", "穩重", "乖巧"],
  shy: ["害羞", "膽小", "怕生", "慢熟"],
  cuddly: ["撒嬌", "親人", "討摸", "被摸"],
  catf: ["親貓", "照顧小貓"],
  smart: ["聰明"],
  foodie: ["貪吃", "美食"],
};

/** 每題三個選項各自加分的特質 */
const WEIGHTS: Trait[][][] = [
  [["active", "playful"], ["gentle"], ["shy"]],
  [["cuddly"], ["gentle", "cuddly"], ["shy", "smart"]],
  [["catf"], ["catf", "gentle"], ["cuddly"]],
  [["active", "playful"], ["gentle"], ["shy"]],
  [["active", "playful"], ["playful", "cuddly"], ["gentle", "shy"]],
];

const traitsOf = (c: FloorCat) => {
  const tags = (c.traitsZh ?? []).join(" ");
  return (Object.keys(KEYWORDS) as Trait[]).filter((k) => KEYWORDS[k].some((w) => tags.includes(w)));
};

/** 配對測驗：回答 5 題，從可認養的 NUKUNUKU 貓咪中找出最合的一隻 */
export function CatMatch({ cats, applyUrl }: { cats: FloorCat[]; applyUrl?: string | null }) {
  const t = useTranslations("interactive");
  const [step, setStep] = useState(-1);
  const [score, setScore] = useState<Partial<Record<Trait, number>>>({});
  const n = WEIGHTS.length;

  if (!cats.length) return <p className="notice">{t("matchEmpty")}</p>;

  if (step < 0) {
    return (
      <div className="match-box">
        <p style={{ marginTop: 0 }}>{t("matchIntro")}</p>
        <button type="button" className="btn" onClick={() => { setScore({}); setStep(0); }}>{t("matchStart")}</button>
      </div>
    );
  }

  if (step < n) {
    const q = step + 1;
    const pick = (j: number) => {
      const next = { ...score };
      for (const k of WEIGHTS[step][j]) next[k] = (next[k] ?? 0) + 1;
      setScore(next);
      setStep(step + 1);
    };
    return (
      <div className="match-box">
        <div className="match-bar"><i style={{ width: `${(step / n) * 100}%` }} /></div>
        <p className="small muted" style={{ margin: "0 0 4px" }}>{t("matchStep", { i: q, n })}</p>
        <h3>{t(`q${q}` as "q1")}</h3>
        <div className="match-opts">
          {(["a", "b", "c"] as const).map((o, j) => (
            <button key={o} type="button" onClick={() => pick(j)}>{t(`q${q}${o}` as "q1a")}</button>
          ))}
        </div>
      </div>
    );
  }

  // 計分：標籤命中的分數總和，依標籤數量開根號平均，避免標籤多的貓永遠勝出
  let best = cats[0];
  let bestScore = -1;
  for (const c of cats) {
    const tr = traitsOf(c);
    const s = tr.reduce((a, k) => a + (score[k] ?? 0), 0) / Math.sqrt(tr.length || 1);
    if (s > bestScore) { bestScore = s; best = c; }
  }

  return (
    <div className="match-box">
      <div className="match-bar"><i style={{ width: "100%" }} /></div>
      <div className="match-result">
        <span className="img"><SanityImage image={best.cover} aspect={1} sizes="160px" /></span>
        <div>
          <p className="small muted" style={{ margin: 0 }}>{t("matchResult")}</p>
          <h3 style={{ fontSize: 28, margin: "2px 0 8px" }}>{best.name}</h3>
          {!!best.traits?.length && <p className="match-tags">{best.traits.map((x) => <span key={x}>{x}</span>)}</p>}
          {best.floor ? <p className="small" style={{ margin: 0 }}>{best.floor === 5 ? t("matchFloor5") : t("matchFloor", { n: best.floor })}</p> : null}
        </div>
      </div>
      <div className="match-actions">
        <Link className="btn" href={`/nukunuku/cats/${best.slug}`}>{t("matchMeet")}</Link>
        {applyUrl && <a className="btn btn-ghost" href={applyUrl} target="_blank" rel="noopener noreferrer">{t("matchApply")} ↗</a>}
        <button type="button" className="btn btn-ghost" onClick={() => { setScore({}); setStep(0); }}>{t("matchAgain")}</button>
      </div>
      <p className="small muted" style={{ marginBottom: 0 }}>{t("matchNote")}</p>
    </div>
  );
}
