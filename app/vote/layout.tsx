import { Jost, Noto_Sans_TC } from "next/font/google";
import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import "../globals.css";
import "../checkin/checkin.css";
import "./vote.css";

/** 店貓人氣王投票（/vote）：和入場確認一樣是獨立頁面，不顯示官網頁首頁尾 */
const sans = Noto_Sans_TC({ weight: ["400", "500", "700"], variable: "--font-noto-sans", display: "swap", preload: false });
const jost = Jost({ weight: ["400", "500"], subsets: ["latin"], variable: "--font-jost", display: "swap" });

export const metadata: Metadata = { title: "店貓人氣王｜FUFU CAT CAFE" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#eef2ee" };

export default function VoteLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-Hant-TW" className={`${sans.variable} ${jost.variable}`}>
      <body>{children}</body>
    </html>
  );
}
