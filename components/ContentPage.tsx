import { PageHead, Untranslated } from "./blocks";
import { RichText } from "./RichText";
import { SanityImage } from "./SanityImage";
import type { Img } from "@/lib/types";

export type ContentDoc = { title?: string; intro?: string; body?: unknown; cover?: Img; gallery?: NonNullable<Img>[] | null; translated?: boolean } | null;

/** 品牌理念、隱私權政策共用版型 */
export function ContentPage({ doc, fallbackTitle }: { doc: ContentDoc; fallbackTitle: string }) {
  return (
    <>
      <PageHead title={doc?.title || fallbackTitle} intro={doc?.intro} cover={doc?.cover} />
      <div className="wrap">
        <Untranslated show={doc?.translated === false} />
        {!!doc?.body && <div className="section" style={{ paddingTop: 8 }}><RichText value={doc.body} /></div>}
        {!!doc?.gallery?.length && (
          <div className="section page-gallery">
            {doc.gallery.map((img, i) => (
              <figure key={(img as { _key?: string })._key ?? i}>
                <SanityImage image={img} aspect={4 / 5} sizes="(max-width: 760px) 50vw, 360px" />
              </figure>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
