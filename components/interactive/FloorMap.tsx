"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { CatCard } from "@/components/blocks";
import type { FloorCat } from "@/lib/types";

const FLOORS = [5, 4, 3, 2] as const;
type Floor = (typeof FLOORS)[number];

/**
 * NUKUNUKU 樓層地圖：左邊是有屋頂的樓層大樓，點樓層後右邊列出這層的貓（官網貓咪卡片）。
 * 5 樓是隔離區，提醒客人不開放上樓。
 */
export function FloorMap({ cats }: { cats: FloorCat[] }) {
  const t = useTranslations("interactive");
  const [floor, setFloor] = useState<Floor>(3);
  const list = cats.filter((c) => c.floor === floor);
  const name = (f: Floor) => `${f}F`;

  return (
    <div className="fmap">
      <div className="fmap-bld" role="group" aria-label={t("floorTitle")}>
        {FLOORS.map((f) => {
          const n = cats.filter((c) => c.floor === f).length;
          return (
            <button key={f} type="button" className="fmap-fl" aria-pressed={floor === f} onClick={() => setFloor(f)}>
              <b>{name(f)}{f === 5 && <small>（{t("isolation")}）</small>}</b>
              <span>{t("catCount", { n })}</span>
            </button>
          );
        })}
      </div>

      <div className="fmap-detail" aria-live="polite">
        <h3>{name(floor)}{floor === 5 && <small>（{t("isolation")}）</small>}</h3>
        <p className={floor === 5 ? "fmap-warn" : "fmap-desc"}>{t(`floorDesc${floor}` as "floorDesc2")}</p>
        {list.length ? (
          <div className="fmap-cats">
            {list.map((c) => <CatCard key={c._id} cat={{ ...c, summary: c.summary ?? null }} />)}
          </div>
        ) : (
          <p className="notice">{t("floorEmpty")}</p>
        )}
      </div>
    </div>
  );
}
