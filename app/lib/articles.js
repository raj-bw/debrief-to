/* ---- Turning a publisher's items into stories ----
   One function, used by the live feed and by the background collector, so a
   story is judged the same way whether a reader asked for it this second or
   the collector picked it up at 4am: the same filters, the same labels, the
   same topics. Places are not decided here — they depend on which town the
   reader has chosen, so they are worked out when the feed is assembled. */

import { isPaywalled, shouldSkip, isOpinion, isNoticeCategory } from "./filters";
import { topicsFor } from "./topics";
import { republishedFrom } from "./republished";
import { agencyReader } from "./agency";

export function stripHtml(html) {
  if (!html) return "";
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'")
    .replace(/&hellip;/g, "…")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/\s+/g, " ")
    .trim();
}

/* Only ordinary web addresses are used, for links and photos alike. A feed
   is someone else's file: if one were ever tampered with, a "javascript:"
   or "data:" link would otherwise end up on a card for readers to tap. */
const WEB = /^https?:\/\//i;
export function webOnly(url) {
  const u = String(url || "").trim();
  return WEB.test(u) ? u : "";
}

export function extractImage(item) {
  if (item.image) return item.image;   // WordPress API items carry it directly
  if (item.enclosure?.url && /\.(jpg|jpeg|png|webp|gif)/i.test(item.enclosure.url)) {
    return item.enclosure.url;
  }
  const mc = item.mediaContent?.[0];
  if (mc?.$?.url) return mc.$.url;
  if (item.mediaThumbnail?.$?.url) return item.mediaThumbnail.$.url;
  const html = item.contentEncoded || item.content || item.description || "";
  const match = html.match(/<img[^>]+src=["']([^"']+)["']/i);
  if (match) return match[1];
  return null;
}

/* `limit` caps how many stories one source contributes before any date
   window is applied — see PER_SOURCE_LIMIT in the feed route. A story with
   no date at all gets `undatedAs` (the time we first saw it), never "now":
   stamping it "now" on every load kept undated stories permanently at the
   top of Today. `agencyCopies`, if given, is filled with the addresses of
   the news agency stories left out, for the collector to take back any it
   filed before it knew. */
export function buildArticles(src, items, { limit = 40, undatedAs, agencyCopies } = {}) {
  const articles = [];
  const agency = agencyReader(src, items);
  for (const item of (items || []).slice(0, Math.max(limit, 40))) {
    const raw = item.contentSnippet || item.content || item.description || "";
    const base = {
      title: stripHtml(item.title || ""),
      link: webOnly(item.link),
      description: stripHtml(raw).slice(0, 320),
      pubDate: item.isoDate || item.pubDate || undatedAs || new Date().toISOString(),
      undated: !(item.isoDate || item.pubDate),
      source: src.name,
      sourceColor: src.color,
      sourcePlace: src.place,
      paywall: isPaywalled(src, item.link || ""),
      image: webOnly(extractImage(item)) || null,
    };
    // Another newsroom's story, carried under this one's name
    const from = republishedFrom(src, item);
    if (from) base.republishedFrom = from;
    if (!base.link || !base.title) continue;
    // The Canadian Press's or another news agency's, and not about Ontario
    const whose = agency(item, base);
    if (whose === "copy") { agencyCopies?.push(base.link); continue; }
    if (whose === "own") base.own = true;
    if (shouldSkip(src, base)) continue;
    // Filed by the newsroom itself as a notice: obituaries, paid posts, contests
    if (isNoticeCategory(item.categories)) continue;
    articles.push({
      ...base,
      opinion: isOpinion(base, item.categories),
      // What the story is about — worked out per article, so one newsroom's
      // output can land in several topic tabs.
      topics: topicsFor(base, item),
    });
    if (articles.length >= limit) break;
  }
  return articles;
}
