"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { SanityImage } from "@/components/SanityImage";
import { Link } from "@/i18n/navigation";
import type { FloorCat } from "@/lib/types";

const FLOORS = [5, 4, 3, 2] as const;
type Floor = (typeof FLOORS)[number];

/**
 * NUKUNUKU 樓層地圖：左邊是有屋頂的樓層大樓，點樓層後右邊列出這層的貓（小卡片：官網貓咪照片＋名字＋狀態）。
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
            {list.map((c) => (
              <Link key={c._id} href={`/nukunuku/cats/${c.slug}`} className="fmap-mc">
                <span className="img"><SanityImage image={c.cover} aspect={1} sizes="96px" /></span>
                <b>{c.name}</b>
                <small>{c.status === "adoptable" || c.status === "matching" ? t("adoptable") : t("resident")}</small>
              </Link>
            ))}
          </div>
        ) : (
          <p className="notice">{t("floorEmpty")}</p>
        )}
      </div>
    </div>
  );
}
