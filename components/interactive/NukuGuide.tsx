"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { usePathname } from "@/i18n/navigation";
import { SantaHat } from "@/components/site/Christmas";

const KEY = "nuku-guide-hidden";

/** 依目前頁面挑一句提示 */
function tipKey(path: string): "tipHome" | "tipMatch" | "tipAdoption" | "tipCats" | "tipPlayroom" | "tipVisit" | "tipNuku" | "tipFufu" | "tipDefault" {
  if (path === "/") return "tipHome";
  if (path.endsWith("/match")) return "tipMatch";
  if (path.endsWith("/adoption")) return "tipAdoption";
  if (path === "/cats" || /\/cats$/.test(path)) return "tipCats";
  if (path.startsWith("/playroom")) return "tipPlayroom";
  if (path.endsWith("/visit") || path === "/first-visit") return "tipVisit";
  if (path.startsWith("/nukunuku")) return "tipNuku";
  if (path.startsWith("/fufu")) return "tipFufu";
  return "tipDefault";
}

/** 右下角的努酷貓導覽員：點頭像打開或收起提示；收起後同一個瀏覽器會記住 */
export function NukuGuide() {
  const t = useTranslations("interactive");
  const path = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let hidden = false;
    try { hidden = localStorage.getItem(KEY) === "1"; } catch {}
    setOpen(!hidden);
  }, []);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    try { localStorage.setItem(KEY, next ? "0" : "1"); } catch {}
  };

  return (
    <div className="nuku-guide">
      {open && <p className="nuku-bubble" role="status">{t(tipKey(path))}</p>}
      <button type="button" className="nuku-head" onClick={toggle} aria-expanded={open} aria-label={open ? t("guideClose") : t("guideOpen")}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/brand/nuku-head.webp" alt={t("guideName")} width={215} height={240} />
        <SantaHat className="xmas-hat xmas-hat-nuku" />
      </button>
    </div>
  );
}
