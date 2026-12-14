"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import type { Lang } from "@/lib/checkin/content";

/** 人氣王投票邀請文字（入場確認的 7 種語言；投票頁只有中英日韓，其他語言用英文） */
const TEXT: Record<"btn" | "scan" | "sub", Record<Lang, string>> = {
  btn: { zh: "幫店貓投票（{n} 票）", en: "Vote for our cats ({n} votes)", ja: "店猫に投票する（{n}票）", ko: "고양이에게 투표하기 ({n}표)", th: "โหวตให้แมว ({n} โหวต)", vi: "Bình chọn cho mèo ({n} phiếu)", id: "Pilih kucing favorit ({n} suara)" },
  scan: { zh: "掃 QR code 幫店貓投票", en: "Scan to vote for our cats", ja: "QRコードを読み取って店猫に投票", ko: "QR 코드를 스캔해 고양이에게 투표", th: "สแกนเพื่อโหวตให้แมว", vi: "Quét mã để bình chọn cho mèo", id: "Pindai untuk memilih kucing" },
  sub: { zh: "店貓人氣王票選中！這組入場可以投 {n} 票，7 天內有效", en: "Cat popularity contest! This visit gives you {n} votes, valid for 7 days", ja: "店猫人気投票開催中！今回の来店で{n}票、7日間有効", ko: "고양이 인기 투표 중! 이번 방문으로 {n}표, 7일간 유효", th: "ประกวดแมวยอดนิยม! การเข้าร้านครั้งนี้ได้ {n} โหวต ใช้ได้ 7 วัน", vi: "Cuộc thi mèo được yêu thích! Lượt ghé này có {n} phiếu, dùng trong 7 ngày", id: "Kontes kucing favorit! Kunjungan ini dapat {n} suara, berlaku 7 hari" },
};
const VOTE_LANG: Partial<Record<Lang, string>> = { zh: "zh", en: "en", ja: "ja", ko: "ko" };
const fill = (s: string, n: number) => s.replace("{n}", String(n));

/**
 * 入場確認完成畫面的投票入口。
 * 客人自己的手機：直接一顆按鈕；櫃檯平板：顯示 QR code 讓客人用手機掃。
 */
export function VoteInvite({ brand, token, people, lang, kiosk }: { brand: string; token: string; people: number; lang: Lang; kiosk: boolean }) {
  const path = `/vote/${brand}?t=${encodeURIComponent(token)}&lang=${VOTE_LANG[lang] ?? "en"}`;
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    if (!kiosk) return;
    QRCode.toDataURL(`${window.location.origin}${path}`, { margin: 1, width: 360, errorCorrectionLevel: "M" })
      .then(setQr)
      .catch(() => setQr(null));
  }, [kiosk, path]);

  return (
    <div className="ck-vote">
      <p className="ck-vote-sub">{fill(TEXT.sub[lang], people)}</p>
      {kiosk ? (
        qr && (
          <>
            <img src={qr} alt="" width={200} height={200} />
            <p className="ck-vote-scan">{TEXT.scan[lang]}</p>
          </>
        )
      ) : (
        <a className="btn btn-block" href={path}>♥ {fill(TEXT.btn[lang], people)}</a>
      )}
    </div>
  );
}
