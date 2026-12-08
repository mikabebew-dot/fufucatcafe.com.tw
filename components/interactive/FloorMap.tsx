"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { SanityImage } from "@/components/SanityImage";
import { Link } from "@/i18n/navigation";
import type { FloorCat } from "@/lib/types";

const FLOORS = [5, 4, 3, 2] as const;
type Floor = (typeof FLOORS)[number];

/** NUKUNUKU 樓層地圖：點樓層看這層住了哪些貓。5 樓是隔離區，提醒客人不開放上樓。 */
export function FloorMap({ cats }: { cats: FloorCat[] }) {
  const t = useTranslations("interactive");
  const [floor, setFloor] = useState<Floor>(3);
  const list = cats.filter((c) => c.floor === floor);
  const label = (f: Floor) => t("floorLabel", { n: f });

  return (
    <div className="floor-map" data-brand="nukunuku">
      <div className="floor-building" role="group" aria-label={t("floorTitle")}>
        {FLOORS.map((f) => {
          const n = cats.filter((c) => c.floor === f).length;
          return (
            <button key={f} type="button" className={`floor-btn${f === 5 ? " iso" : ""}`} aria-pressed={floor === f} onClick={() => setFloor(f)}>
              <b>{label(f)}</b>
              {f === 5 && <span className="iso-tag">{t("isolation")}</span>}
              <span className="count">{t("catCount", { n })}</span>
            </button>
          );
        })}
      </div>

      <div className="floor-detail" aria-live="polite">
        <h3>
          {label(floor)}
          {floor === 5 && <span className="iso-tag">{t("isolation")}</span>}
        </h3>
        <p className={floor === 5 ? "floor-warn" : "muted small"}>{t(`floorDesc${floor}` as "floorDesc2")}</p>
        {list.length ? (
          <ul className="floor-cats">
            {list.map((c) => (
              <li key={c._id}>
                <Link href={`/nukunuku/cats/${c.slug}`}>
                  <span className="img"><SanityImage image={c.cover} aspect={1} sizes="96px" /></span>
                  <b>{c.name}</b>
                  <span className={`small ${c.status === "adoptable" ? "is-adopt" : "muted"}`}>
                    {c.status === "adoptable" || c.status === "matching" ? t("adoptable") : t("resident")}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="notice">{t("floorEmpty")}</p>
        )}
      </div>
    </div>
  );
}
