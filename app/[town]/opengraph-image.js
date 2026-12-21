import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { pickerOptions, resolveTown, newsroomList } from "../lib/towns";

/* ---- Each town's share picture ----
   What a link to debrief.to/kingston shows in a chat or a post: the town's
   own name and newsrooms, rather than the same picture for every town. One
   per town page, made when the site is built. In the site's own look: the
   newspaper icon and colours of the main share picture
   (public/icons/og-image.png), in Noto Serif (SIL Open Font License,
   assets/fonts). */

export const alt = "Local news for this town, in one place, on Debrief.TO";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return pickerOptions().map((t) => ({ town: t.slug }));
}

const asset = (p) => readFile(join(process.cwd(), "assets", p));
// Noto Serif for both lines: in the renderer, the sans fonts tried (DM Sans,
// Geist) came out with uneven gaps after kerned words ("TorontoToday  and")
const [serifBold, serif, icon] = await Promise.all([
  asset("fonts/noto-serif-latin-700-normal.woff"),
  asset("fonts/noto-serif-latin-400-normal.woff"),
  asset("og-icon.png"),
]);
const iconSrc = `data:image/png;base64,${icon.toString("base64")}`;

const GREEN = "#2D6A4F";
const INK = "#1A1A1A";

export default async function Image({ params }) {
  const { town: slug } = await params;
  const town = resolveTown(slug);
  const title = `${town.townName} news`;
  // Long names ("Whitchurch-Stouffville news") get a smaller size, and wrap
  const titleSize = title.length > 28 ? 64 : title.length > 20 ? 78 : 92;
  // On one line: two names and "and more" when three don't fit
  const three = newsroomList(slug);
  const names = three.length > 44 ? newsroomList(slug, 2) : three;
  const line = names ? `From ${names}` : "Ontario's local news, in one place";
  const lineSize = line.length > 48 ? 27 : 30;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", background: "#FAF8F5" }}>
        <div style={{ flex: 1, display: "flex", alignItems: "center", padding: "0 72px 0 64px" }}>
          <img src={iconSrc} width={226} height={212} style={{ flexShrink: 0 }} />
          <div style={{ display: "flex", flexDirection: "column", marginLeft: 48, maxWidth: 790 }}>
            <div style={{ display: "flex", fontFamily: "Noto Serif", fontWeight: 700, fontSize: 40, color: GREEN, letterSpacing: -0.5 }}>
              Debrief<span style={{ color: INK }}>.TO</span>
            </div>
            <div style={{ display: "flex", fontFamily: "Noto Serif", fontWeight: 700, fontSize: titleSize, lineHeight: 1.08, color: INK, marginTop: 14, letterSpacing: -1 }}>
              {title}
            </div>
            <div style={{ display: "flex", fontFamily: "Noto Serif", fontWeight: 400, fontSize: lineSize, lineHeight: 1.3, color: "#5F5A54", marginTop: 22, whiteSpace: "nowrap" }}>
              {line}
            </div>
          </div>
        </div>
        <div style={{ height: 12, background: GREEN }} />
      </div>
    ),
    {
      ...size,
      fonts: [
        { name: "Noto Serif", data: serifBold, style: "normal", weight: 700 },
        { name: "Noto Serif", data: serif, style: "normal", weight: 400 },
      ],
    },
  );
}
