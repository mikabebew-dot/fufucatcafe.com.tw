"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { SanityImage } from "@/components/SanityImage";
import { Link } from "@/i18n/navigation";
import type { FloorCat } from "@/lib/types";

type Filter = "all" | "adopt" | "shop" | "nukunuku" | "fufu";
const isAdopt = (c: FloorCat) => c.status === "adoptable" || c.status === "matching";

/** 貓咪圖鑑（試玩版樣式）：依店別、能不能認養篩選；照片取自官網後台 */
export function CatGallery({ cats }: { cats: FloorCat[] }) {
  const t = useTranslations("interactive");
  const [f, setF] = useState<Filter>("all");
  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: t("filterAll") },
    { id: "adopt", label: t("adoptable") },
    { id: "shop", label: t("resident") },
    { id: "nukunuku", label: "NUKUNUKU" },
    { id: "fufu", label: "FUFU" },
  ];
  const list = cats.filter((c) =>
    f === "adopt" ? isAdopt(c) : f === "shop" ? !isAdopt(c) : f === "nukunuku" || f === "fufu" ? c.brand === f : true,
  );

  return (
    <>
      <div className="pg-flt" role="group">
        {filters.map((x) => (
          <button key={x.id} type="button" aria-pressed={f === x.id} onClick={() => setF(x.id)}>{x.label}</button>
        ))}
      </div>
      {list.length ? (
        <div className="pg-grid">
          {list.map((c) => (
            <Link key={c._id} href={`/${c.brand}/cats/${c.slug}`} className="pg-cc">
              <span className="img"><SanityImage image={c.cover} aspect={1} sizes="88px" /></span>
              <span className={`pg-badge ${isAdopt(c) ? "a" : "s"}`}>{isAdopt(c) ? t("adoptable") : t("resident")}</span>
              <b>{c.name}</b>
              <span className="where">{c.brand === "nukunuku" ? "NUKUNUKU" : "FUFU"}{c.floor ? ` · ${c.floor}F` : ""}</span>
              {!!c.traits?.length && <span className="tags">{c.traits.slice(0, 3).map((x) => <i key={x}>{x}</i>)}</span>}
            </Link>
          ))}
        </div>
      ) : (
        <p className="pg-empty">{t("galleryEmpty")}</p>
      )}
    </>
  );
}
