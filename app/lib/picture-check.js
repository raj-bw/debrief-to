/* ---- Do the story pictures load? ----
   /api/health?pictures=1. Each picture on a page comes straight from its
   newsroom's own server, so when one of those changes how it answers, the
   pictures break without anything on this site changing. This asks each
   picture server for its newest few, by the address the page uses, and says
   what came back: the status and the type, never the picture.

   Under our own name, and saying where the reader would be coming from, as
   a browser does. A picture that fails is asked for again: the way the
   newsroom's feed gave it, without saying where from, and, if it didn't
   answer in time, with 25 seconds to do it. That tells an address that
   stopped working from a server that won't have its pictures shown
   elsewhere. Such a refusal is the newsroom's to make: the answer to it is
   to go without the picture, not around the refusal.

   This is what our server is told, not what a reader sees. CBC's picture
   server never answers ours, yet its pictures load in a reader's browser
   (checked on the page, December 27, 2026). So "no answer" is a reason to
   look at the page, not proof that anything is broken there. */
import { buildFeed } from "./feed";
import { cardImage } from "./pictures";

const AGENT = "DebriefTO/1.0 (+https://debrief.to; free local news reader)";
const FROM = "https://debrief.to/";

async function ask(url, { referer = true, wait = 8000 } = {}) {
  const started = Date.now();
  const took = () => +((Date.now() - started) / 1000).toFixed(1);
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": AGENT, Accept: "image/avif,image/webp,image/*,*/*;q=0.8", ...(referer ? { Referer: FROM } : {}) },
      signal: AbortSignal.timeout(wait), cache: "no-store",
    });
    const type = res.headers.get("content-type") || "";
    await res.body?.cancel().catch(() => {});
    return { ok: res.ok && /^image\//i.test(type), status: res.status, type: type.split(";")[0], bytes: Number(res.headers.get("content-length")) || null, seconds: took() };
  } catch (err) {
    return { ok: false, error: err?.cause?.code || err?.name || "failed", seconds: took() };
  }
}

export async function checkPictures({ townSlug = "toronto", each = 3 } = {}) {
  const { body } = await buildFeed({ townSlug, rangeKey: "week", archiveOnly: true });
  const hosts = new Map();
  const newest = body.articles.filter((a) => /^https:\/\//.test(a.image || "")).sort((a, b) => Date.parse(b.pubDate) - Date.parse(a.pubDate));
  for (const a of newest) {
    const host = new URL(a.image).host;
    if (!hosts.has(host)) hosts.set(host, { host, newsrooms: new Set(), stories: 0, pictures: [] });
    const h = hosts.get(host);
    h.stories++; h.newsrooms.add(a.source);
    if (h.pictures.length < each) h.pictures.push(a.image);
  }
  const report = await Promise.all([...hosts.values()].map(async (h) => {
    const answers = await Promise.all(h.pictures.map(async (image) => {
      const url = cardImage(image);
      const first = await ask(url);
      if (first.ok) return { url, ...first };
      const [asTheFeedGaveIt, withoutSayingWhereFrom, given25Seconds] = await Promise.all([
        url !== image ? ask(image) : undefined,
        ask(url, { referer: false }),
        first.error === "TimeoutError" ? ask(url, { wait: 25000 }) : undefined,
      ]);
      return { url, ...first, asTheFeedGaveIt, withoutSayingWhereFrom, given25Seconds };
    }));
    return { host: h.host, newsrooms: [...h.newsrooms], stories: h.stories, loaded: `${answers.filter((x) => x.ok).length} of ${answers.length}`, answers };
  }));
  report.sort((x, y) => y.stories - x.stories);
  return { checkedAt: new Date().toISOString(), note: "What our server is told, not what readers see: CBC's picture server never answers ours, but its pictures load in a browser.", town: body.town.slug, stories: body.articles.length, withPicture: newest.length, servers: report };
}
