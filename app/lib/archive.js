/* ---- The archive ----
   RSS feeds are a window, not a record: most publishers expose only their
   newest twenty or so stories, so without our own copy This Week and This
   Month can only show what happens to still be in the window.

   How it works now (September 2026 rewrite):

   - A background collector (/api/collect) visits every publication for every
     active town on a schedule, whether or not anyone is reading, and stores
     what it finds. Readers never write — they only read.

   - A town becomes active the first time anyone picks it, and stays active.
     From then on its publications are collected every run, every day.

   - Each publication has its own shelf. Anything older than 31 days is
     removed from that publication's shelf once a day, so storage stays
     bounded however long the site runs. So are shelves nobody reads and
     stories too deep in This Month for anyone to reach (see tidy.js).

   Why Redis and not Vercel Blob: the free Blob plan allows 2,000 writes a
   month and switches Blob off for 30 days if that's exceeded. The previous
   design wrote on reader visits — four to six writes and listings each —
   and would have hit that within days of real traffic. Redis has no such
   per-write limit, and a sorted list per publication is exactly the shape
   this data has.

   The limit that matters is size: the free Redis plan is 30 MB. A story
   takes about 850 bytes stored (measured), so that's roughly 30,000
   stories — the standing sources plus roughly 20 busy towns at the 31
   days kept (33 until December 2026), which is what the Month tab shows. If it ever fills past 85%, the collector trims the oldest days early (never
   below three weeks) rather than let writes fail; /api/health shows how
   full it is and what retention is actually in force.

   Layout, per publication ("bucket"):
     z:<bucket>   sorted set — each story's link, scored by publish time
     h:<bucket>   hash — link → the story, as JSON
   and for the site as a whole:
     archive:active   sorted set — town slugs, scored by a reader's last visit
     archive:buckets  hash — bucket → which publication it is
     archive:state    hash — when the collector last ran, and what it did

   Every function fails quietly. If the archive is unreachable, or was never
   set up, the site still shows the live feed. ---- */

import { TOPIC_RULES_VERSION } from "./topics";

export const RETENTION_DAYS = 31;      // the Month tab's reach
const DAY = 86400000;

/* ---- Where the database is ----
   Two kinds of Redis can be connected through the Vercel Marketplace, and
   they hand over different settings:

   - Redis Cloud (the "Redis" integration) gives one setting, REDIS_URL — a
     direct connection. This is what debrief.to uses: the free plan, 30 MB.
   - Upstash gives KV_REST_API_URL and KV_REST_API_TOKEN (or, from its own
     dashboard, UPSTASH_REDIS_REST_URL / _TOKEN) — a web address instead.

   Either works; a custom prefix chosen when connecting (STORAGE_REDIS_URL,
   say) is found too. If both are present, the direct connection wins. */
function findRest() {
  const keys = Object.keys(process.env);
  const urlKey = keys.find((k) => /(^|_)KV_REST_API_URL$/.test(k))
    || keys.find((k) => /(^|_)UPSTASH_REDIS_REST_URL$/.test(k));
  if (!urlKey) return { url: "", token: "", urlKey: null };
  const tokenKey = urlKey.replace(/URL$/, "TOKEN");
  return { url: process.env[urlKey] || "", token: process.env[tokenKey] || "", urlKey, tokenKey };
}
function findTcp() {
  const urlKey = Object.keys(process.env).find((k) => /(^|_)REDIS_URL$/.test(k) && /^rediss?:\/\//.test(process.env[k] || ""));
  return urlKey ? { url: process.env[urlKey], urlKey } : { url: "", urlKey: null };
}
const TCP = findTcp();
const REST = findRest();
const REST_URL = REST.url;
const REST_TOKEN = REST.token;
const MODE = TCP.url ? "tcp" : (REST_URL && REST_TOKEN ? "rest" : null);

export function archiveEnabled() {
  return MODE !== null;
}

export function archiveBackend() {
  if (MODE === "tcp") return `redis (${TCP.urlKey})`;
  if (MODE === "rest") return `upstash redis (${REST.urlKey})`;
  // Names only, never values: enough to see what's missing or misnamed.
  const seen = Object.keys(process.env).filter((k) => /KV|REDIS|UPSTASH/i.test(k)).sort();
  if (REST.urlKey && !REST_TOKEN) return `found ${REST.urlKey} but no ${REST.tokenKey} — check the token setting`;
  return seen.length
    ? `not connected — saw these settings, none usable: ${seen.join(", ")}`
    : "not connected — no Redis settings in this deployment. Add Redis in the Vercel Marketplace, connect it to this project for Production, then redeploy.";
}

// The date in Toronto, because "today" should mean what a reader in Newmarket
// means by it, not what a server in Virginia means by it.
export function torontoDay(d = new Date()) {
  return new Date(d).toLocaleDateString("en-CA", { timeZone: "America/Toronto" });
}

/* ---- The direct connection ----
   One connection per server instance, opened on first use and reused. A
   serverless instance can be frozen between requests and wake with a dead
   socket, so every batch has a time limit, and a batch that runs out drops
   the connection so the next one starts clean. */
let clientPromise = null;
async function getClient() {
  if (!clientPromise) {
    clientPromise = (async () => {
      const { createClient } = await import("redis");
      const c = createClient({
        url: TCP.url,
        // The replies this file reads (HGETALL, ZRANGE ... WITHSCORES) are
        // the flat lists of the classic protocol. node-redis 6 switched its
        // default to RESP3, which answers those with maps instead.
        RESP: 2,
        socket: { connectTimeout: 5000, keepAlive: true, reconnectStrategy: (n) => (n > 3 ? false : 200 * n) },
      });
      c.on("error", (err) => console.warn("[debrief.to] redis:", err?.message));
      await c.connect();
      return c;
    })().catch((err) => { clientPromise = null; throw err; });
  }
  return clientPromise;
}
function dropClient() {
  const p = clientPromise;
  clientPromise = null;
  p?.then((c) => c.destroy?.()).catch(() => {});
}
async function tcpPipeline(commands) {
  const run = (async () => {
    const c = await getClient();
    return Promise.all(commands.map((cmd) => c.sendCommand(cmd.map(String))));
  })();
  let timer;
  const limit = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("archive timed out")), 10000); });
  try {
    return await Promise.race([run, limit]);
  } catch (err) {
    dropClient();
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/* One round trip, many commands, whichever kind of Redis this is. */
async function pipeline(commands) {
  if (!commands.length) return [];
  if (MODE === "tcp") return tcpPipeline(commands);
  const res = await fetch(`${REST_URL.replace(/\/+$/, "")}/pipeline`, {
    method: "POST",
    headers: { Authorization: `Bearer ${REST_TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(commands),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!res.ok) throw new Error(`archive responded ${res.status}`);
  const out = await res.json();
  return out.map((r) => {
    if (r && r.error) throw new Error(r.error);
    return r ? r.result : null;
  });
}

/* ---- Which shelf a publication's stories go on ----
   The standing sources (CBC Toronto, The Narwhal, The Maple...) share one
   shelf, because every reader's feed includes all of them and one read is
   cheaper than sixteen. Every local publication gets its own. */
function hash(str, seed) {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h.toString(36);
}

export function bucketFor(src) {
  if (src.shared) return "shared";
  const where = src.kind === "wpjson" ? `${src.api}#${src.categoryId}` : (src.urls || [])[0] || src.name;
  let key = `${where}|${(src.onlyCategories || []).join(",")}`;
  // Papers that share a feed and keep their own categories (Grant Haven's)
  // were filed with each other's stories until October 2026 (see
  // fetcherForRun). They start on clean shelves; the old, mixed ones are no
  // longer read and empty themselves under the 31-day rule.
  if (src.onlyCategories?.length) key += "|2";
  return `f${hash(key, 2166136261)}${hash(key, 374761393)}`;
}

/* What's worth keeping — and no more, because the free database is 30 MB.
   The link is already the key the story is filed under, so it isn't stored
   twice; the summary is cut to about two lines (cards show little more);
   images are only a URL on the publisher's server. */
const DESC_MAX = 200;
function shortDesc(d = "") {
  if (d.length <= DESC_MAX) return d || undefined;
  return d.slice(0, DESC_MAX).replace(/\s+\S*$/, "") + "…";
}
function slim(a) {
  return JSON.stringify({
    title: a.title,
    description: shortDesc(a.description),
    pubDate: a.pubDate,
    undated: a.undated || undefined,
    source: a.source,
    sourcePlace: a.sourcePlace,
    topics: a.topics?.length ? a.topics : undefined,
    tv: TOPIC_RULES_VERSION,          // which version of the topic rules tagged it
    paywall: a.paywall || undefined,
    opinion: a.opinion || undefined,
    republishedFrom: a.republishedFrom || undefined,
    republishedLink: a.republishedLink || undefined,
    image: a.image || undefined,
  });
}

/* ---- Writing (collector only) ----
   Adds any story not already on the shelf. A story already there keeps its
   original copy, so an edited headline doesn't shuffle it around. */
export async function storeArticles(bucket, label, articles) {
  if (!archiveEnabled() || !articles?.length) return { added: 0 };
  const now = Date.now();
  const cutoff = now - RETENTION_DAYS * DAY;
  const fresh = [];
  const seen = new Set();
  for (const a of articles) {
    if (!a?.link || seen.has(a.link)) continue;
    seen.add(a.link);
    let t = new Date(a.pubDate).getTime();
    if (!Number.isFinite(t)) t = now;
    if (t < cutoff) continue;
    fresh.push({ a, t });
  }
  if (!fresh.length) return { added: 0 };

  const z = `z:${bucket}`, h = `h:${bucket}`;
  const [scores] = await pipeline([["ZMSCORE", z, ...fresh.map((f) => f.a.link)]]);
  const toAdd = fresh.filter((_, i) => scores?.[i] === null || scores?.[i] === undefined);
  if (!toAdd.length) return { added: 0 };

  const iso = new Date(now).toISOString();
  const zadd = ["ZADD", z];
  const hset = ["HSET", h];
  for (const { a, t } of toAdd) {
    // An undated story is dated by when we first saw it, once, and keeps it.
    const stored = a.undated ? { ...a, pubDate: iso } : a;
    zadd.push(a.undated ? now : t, a.link);
    hset.push(a.link, slim(stored));
  }
  await pipeline([zadd, hset, ["HSET", "archive:buckets", bucket, JSON.stringify({ name: label, lastAdded: iso })]]);
  readMemo.clear();   // so the next read on this server sees what was just filed
  return { added: toAdd.length };
}

// The date of the newest story on a shelf, or null if it is empty.
export async function shelfNewest(bucket) {
  if (!archiveEnabled()) return null;
  const [res] = await pipeline([["ZRANGE", `z:${bucket}`, "-1", "-1", "WITHSCORES"]]);
  const t = Number(res?.[1]);
  return Number.isFinite(t) && t > 0 ? new Date(t).toISOString() : null;
}

/* ---- Reading (every feed request) ----
   Everything on these shelves published since `sinceMs`. Two round trips:
   which links are in the window, then the stories themselves. Kept in
   memory for a few minutes, since the CDN may ask for the same town several
   times in a row for its three tabs. */
const readMemo = new Map();
const READ_MEMO_MS = 4 * 60 * 1000;

export async function readArticles(buckets, sinceMs, limits = 400) {
  if (!archiveEnabled() || !buckets.length) return { articles: [], buckets: 0 };
  // `limits` is one number for every shelf, or { shared: 4000, default: 800 }.
  const limitFor = (b) => (typeof limits === "number" ? limits : (limits[b] ?? limits.default ?? 400));
  const since = Math.floor(sinceMs / 600000) * 600000;       // round to 10 min so the memo hits
  const key = `${buckets.slice().sort().join(",")}|${since}|${JSON.stringify(limits)}`;
  const hit = readMemo.get(key);
  if (hit && Date.now() - hit.at < READ_MEMO_MS) return hit.value;

  try {
    const ranges = await pipeline(buckets.map((b) => ["ZREVRANGEBYSCORE", `z:${b}`, "+inf", since, "LIMIT", 0, limitFor(b)]));
    const wanted = buckets.map((b, i) => ({ b, links: ranges[i] || [] })).filter((x) => x.links.length);
    const bodies = wanted.length ? await pipeline(wanted.map((x) => ["HMGET", `h:${x.b}`, ...x.links])) : [];
    const articles = [];
    wanted.forEach((x, i) => {
      (bodies[i] || []).forEach((raw, j) => {
        if (!raw) return;
        try {
          const a = JSON.parse(raw);
          articles.push({ ...a, link: a.link || x.links[j], topics: a.topics || [], bucket: x.b });
        } catch { /* skip a damaged entry */ }
      });
    });
    const value = { articles, buckets: wanted.length };
    readMemo.set(key, { at: Date.now(), value });
    if (readMemo.size > 500) readMemo.delete(readMemo.keys().next().value);
    return value;
  } catch (err) {
    console.warn("[debrief.to] archive read failed:", err?.message);
    return { articles: [], buckets: 0, error: err?.message };
  }
}

/* How many stories each shelf holds in all, whatever their dates. Tells the
   feed apart "this paper was quiet today" (shelf has stories, just none
   this recent) from "we've never managed to collect it" (shelf empty). */
export async function shelfSizes(buckets) {
  if (!archiveEnabled() || !buckets.length) return buckets.map(() => 0);
  try {
    const sizes = await pipeline(buckets.map((b) => ["ZCARD", `z:${b}`]));
    return sizes.map((n) => Number(n) || 0);
  } catch {
    return buckets.map(() => null);
  }
}

/* ---- Every shelf as stored, for the audit (/api/health?shelves=1) ----
   Hands each shelf's stories to `onShelf`, a few shelves at a time, with
   the memory the shelf takes when the database will say (MEMORY USAGE).
   Read-only, but it reads the whole archive, so the health route lets it
   run only as often as a feed check. */
export async function readAllShelves(onShelf, batch = 6) {
  if (!archiveEnabled()) return { shelves: 0, measured: false };
  const [map] = await pipeline([["HGETALL", "archive:buckets"]]);
  const shelves = [];
  for (let i = 0; i < (map || []).length; i += 2) {
    let meta = {};
    try { meta = JSON.parse(map[i + 1]) || {}; } catch { meta = {}; }
    shelves.push({ bucket: map[i], label: meta.name || null, lastAdded: meta.lastAdded || null });
  }
  let measured = true;
  try { await pipeline([["MEMORY", "USAGE", "archive:buckets"]]); } catch { measured = false; }
  for (let i = 0; i < shelves.length; i += batch) {
    const slice = shelves.slice(i, i + batch);
    const res = await pipeline(slice.flatMap((s) => [["HGETALL", `h:${s.bucket}`], ["ZRANGE", `z:${s.bucket}`, 0, -1, "WITHSCORES"]]));
    let mem = [];
    if (measured) {
      try {
        mem = await pipeline(slice.flatMap((s) => [["MEMORY", "USAGE", `h:${s.bucket}`, "SAMPLES", "0"], ["MEMORY", "USAGE", `z:${s.bucket}`, "SAMPLES", "0"]]));
      } catch { measured = false; mem = []; }
    }
    slice.forEach((s, j) => {
      const flat = res[2 * j] || [];
      const zs = res[2 * j + 1] || [];
      const filed = new Map();
      for (let k = 0; k < zs.length; k += 2) filed.set(zs[k], Number(zs[k + 1]));
      const stories = [];
      for (let k = 0; k < flat.length; k += 2) {
        let a;
        try { a = JSON.parse(flat[k + 1]); } catch { continue; }
        // What this story takes: its link twice (shelf and index) and its body
        stories.push({ ...a, link: flat[k], filedAt: filed.get(flat[k]) ?? null, size: flat[k].length * 2 + flat[k + 1].length });
      }
      const bytes = mem.length ? (Number(mem[2 * j]) || 0) + (Number(mem[2 * j + 1]) || 0) : null;
      onShelf({ ...s, stories, bytes });
    });
  }
  return { shelves: shelves.length, measured };
}

// Every town in collection and when a reader last opened it (ms)
export async function townsLastRead() {
  if (!archiveEnabled()) return new Map();
  const [res] = await pipeline([["ZRANGE", "archive:active", 0, -1, "WITHSCORES"]]);
  const out = new Map();
  for (let i = 0; i < (res || []).length; i += 2) out.set(res[i], Number(res[i + 1]));
  return out;
}

/* ---- Active towns ----
   The towns the collector visits: Newmarket, and every town a reader has
   opened in the last 30 days. Each reader's visit renews its town (at most
   hourly per server), and a town nobody has read for 30 days drops out.
   Until November 2026 a town stayed for good once anyone had opened it;
   with a page for every town, a search engine's crawl alone would have put
   all 414 into hourly collection, past what one collector run can finish
   and past what the free database holds. (Crawlers don't make a town
   active at all: see the feed route.)

   activateTown returns true when the town wasn't being collected, new or
   lapsed, so the feed route fetches its news straight away instead of
   showing an empty or month-old shelf until the next collector run. */
export const ACTIVE_DAYS = 30;
/* Before November 4, 2026 a town's score was when it was first chosen, not
   when it was last read, so towns first opened in early October looked
   unread for 30 days the day after the change. Every town opened before
   then gets the full 30 days from the change. */
const ACTIVE_SINCE_CHANGE = Date.parse("2026-12-04T19:30:00Z");
function activeFrom(now = Date.now()) {
  return now < ACTIVE_SINCE_CHANGE ? "-inf" : String(now - ACTIVE_DAYS * DAY);
}
const RENEW_MS = 60 * 60 * 1000;
const renewedAt = new Map();
/* At most this many towns join collection in any one hour. Each town adds
   publications to every collector run, and a script asking for all 414
   town pages (a browser's name is easy to fake, so the crawler check
   doesn't stop it) would otherwise put every one of them into hourly
   collection at once: runs too long to finish and a database filling up.
   A reader whose town is over the limit still gets its news (asked
   directly, as on any first visit); the town joins on a later visit. */
export const NEW_TOWNS_PER_HOUR = 25;
export async function activateTown(slug, now = Date.now()) {
  if (!archiveEnabled() || !slug) return false;
  if (now - (renewedAt.get(slug) || 0) < RENEW_MS) return false;
  try {
    const [last] = await pipeline([["ZSCORE", "archive:active", slug]]);
    const wasActive = last !== null && last !== undefined && (activeFrom(now) === "-inf" || Number(last) > now - ACTIVE_DAYS * DAY);
    if (!wasActive) {
      const hourKey = `archive:newtowns:${Math.floor(now / 3600000)}`;
      const [joined] = await pipeline([["INCR", hourKey], ["EXPIRE", hourKey, 7200]]);
      if (Number(joined) > NEW_TOWNS_PER_HOUR) return false;
    }
    await pipeline([["ZADD", "archive:active", now, slug]]);
    renewedAt.set(slug, now);
    return !wasActive;
  } catch {
    return false;
  }
}

export async function activeTowns(now = Date.now()) {
  if (!archiveEnabled()) return [];
  try {
    const [slugs] = await pipeline([["ZRANGEBYSCORE", "archive:active", activeFrom(now), "+inf"]]);
    return slugs || [];
  } catch {
    return [];
  }
}

/* ---- The 31-day rule ----
   Once a day, every publication's shelf loses anything published more than
   31 days ago (the Month tab's reach), and a shelf left empty is forgotten entirely. */
export async function trimAll(days = RETENTION_DAYS) {
  if (!archiveEnabled()) return { removed: 0 };
  const cutoff = Date.now() - days * DAY;
  const [buckets] = await pipeline([["HKEYS", "archive:buckets"]]);
  let removed = 0;
  for (let i = 0; i < (buckets || []).length; i += 25) {
    const slice = buckets.slice(i, i + 25);
    const old = await pipeline(slice.map((b) => ["ZRANGEBYSCORE", `z:${b}`, "-inf", `(${cutoff}`, "LIMIT", 0, 2000]));
    const cmds = [];
    slice.forEach((b, j) => {
      const links = old[j] || [];
      if (links.length) {
        cmds.push(["HDEL", `h:${b}`, ...links]);
        cmds.push(["ZREMRANGEBYSCORE", `z:${b}`, "-inf", `(${cutoff}`]);
        removed += links.length;
      }
    });
    if (cmds.length) await pipeline(cmds);
    const sizes = await pipeline(slice.map((b) => ["ZCARD", `z:${b}`]));
    const empty = slice.filter((_, j) => !sizes[j]);
    if (empty.length) await pipeline([["HDEL", "archive:buckets", ...empty], ...empty.map((b) => ["DEL", `h:${b}`])]);
  }
  return { removed };
}

/* ---- For the daily tidy (tidy.js) ----
   These throw if the archive doesn't answer, so a tidy stops rather than
   work from half a picture. */
export async function shelfList() {
  if (!archiveEnabled()) return [];
  const [map] = await pipeline([["HGETALL", "archive:buckets"]]);
  const shelves = [];
  for (let i = 0; i < (map || []).length; i += 2) {
    let meta = {};
    try { meta = JSON.parse(map[i + 1]) || {}; } catch { meta = {}; }
    shelves.push({ bucket: map[i], label: meta.name || null, lastAdded: meta.lastAdded || null });
  }
  const sizes = shelves.length ? await pipeline(shelves.map((s) => ["ZCARD", `z:${s.bucket}`])) : [];
  return shelves.map((s, i) => ({ ...s, stories: Number(sizes[i]) || 0 }));
}
// Every story on a shelf: { link, at } (at: when it was published, ms)
export async function shelfIndex(bucket) {
  const [flat] = await pipeline([["ZRANGE", `z:${bucket}`, 0, -1, "WITHSCORES"]]);
  const out = [];
  for (let i = 0; i < (flat || []).length; i += 2) out.push({ link: flat[i], at: Number(flat[i + 1]) });
  return out;
}
// The same rows with the stories themselves; one with no readable body is left out
export async function shelfStories(bucket, rows) {
  const out = [];
  for (let i = 0; i < rows.length; i += 500) {
    const slice = rows.slice(i, i + 500);
    const [bodies] = await pipeline([["HMGET", `h:${bucket}`, ...slice.map((r) => r.link)]]);
    slice.forEach((r, j) => { try { const a = JSON.parse(bodies[j]); if (a) out.push({ ...a, ...r }); } catch { /* left alone */ } });
  }
  return out;
}
export async function removeStories(bucket, links) {
  for (let i = 0; i < links.length; i += 500) {
    const slice = links.slice(i, i + 500);
    await pipeline([["HDEL", `h:${bucket}`, ...slice], ["ZREM", `z:${bucket}`, ...slice]]);
  }
  readMemo.clear();
}
export async function removeShelves(buckets) {
  await pipeline([["HDEL", "archive:buckets", ...buckets], ...buckets.flatMap((b) => [["DEL", `z:${b}`], ["DEL", `h:${b}`]])]);
  readMemo.clear();
}

/* ---- How full is it ----
   Redis reports its own memory use. The plan's size comes from the
   database when it says (maxmemory), otherwise ARCHIVE_CAPACITY_MB, otherwise
   the free plan's 30 MB. */
export async function memoryUsage() {
  if (!archiveEnabled()) return null;
  try {
    const [info] = await pipeline([["INFO", "memory"]]);
    const field = (name) => {
      const m = String(info || "").match(new RegExp(`^${name}:(\\d+)`, "m"));
      return m ? Number(m[1]) : 0;
    };
    const used = field("used_memory");
    const cap = field("maxmemory") || Number(process.env.ARCHIVE_CAPACITY_MB || 30) * 1048576;
    if (!used) return null;
    return { usedMB: +(used / 1048576).toFixed(2), capacityMB: +(cap / 1048576).toFixed(1), percent: Math.round((used / cap) * 100) };
  } catch {
    return null;
  }
}

/* What the database says about its own memory beyond the current figure:
   the highest it has reached since it last restarted, how much the server
   process really holds (rss), what it does when full (policy), and whether
   it has ever had to throw stories away to make room (evicted keys). A
   dashboard can show a spike that the current figure no longer does; the
   peak shows whether the database itself saw it. For /api/health only. */
export async function memoryDetails() {
  if (!archiveEnabled()) return null;
  try {
    const [mem, stats, clients] = await pipeline([["INFO", "memory"], ["INFO", "stats"], ["INFO", "clients"]]);
    const text = `${mem || ""}\n${stats || ""}\n${clients || ""}`;
    const num = (name) => { const m = text.match(new RegExp(`^${name}:(\\d+)`, "m")); return m ? Number(m[1]) : null; };
    const str = (name) => { const m = text.match(new RegExp(`^${name}:(\\S+)`, "m")); return m ? m[1] : null; };
    const mb = (n) => (n === null ? null : +(n / 1048576).toFixed(2));
    return {
      peakMB: mb(num("used_memory_peak")),
      rssMB: mb(num("used_memory_rss")),
      policy: str("maxmemory_policy"),
      evictedKeys: num("evicted_keys"),
      connectedClients: num("connected_clients"),
      rejectedConnections: num("rejected_connections"),
    };
  } catch {
    return null;
  }
}

/* If the database is past 85% full, drop the oldest days three at a time
   until it is under 75%, stopping at three weeks. Stories from the last
   21 days are never touched, whatever happens. */
const FULL = 85, ROOMY = 75, FLOOR_DAYS = 21;
export async function makeRoom() {
  let mem = await memoryUsage();
  if (!mem || mem.percent < FULL) return { retentionDays: RETENTION_DAYS, memory: mem };
  let days = RETENTION_DAYS;
  let removed = 0;
  while (days > FLOOR_DAYS && mem && mem.percent >= ROOMY) {
    days = Math.max(FLOOR_DAYS, days - 3);
    removed += (await trimAll(days)).removed;
    mem = await memoryUsage();
  }
  await setState({ retentionInForce: String(days) }).catch(() => {});
  return { retentionDays: days, removed, memory: mem };
}

/* ---- The collector's notebook ---- */
export async function getState() {
  if (!archiveEnabled()) return {};
  try {
    const [flat] = await pipeline([["HGETALL", "archive:state"]]);
    const out = {};
    for (let i = 0; i < (flat || []).length; i += 2) out[flat[i]] = flat[i + 1];
    return out;
  } catch {
    return {};
  }
}

export async function setState(fields) {
  if (!archiveEnabled()) return;
  const cmd = ["HSET", "archive:state"];
  for (const [k, v] of Object.entries(fields)) cmd.push(k, typeof v === "string" ? v : JSON.stringify(v));
  await pipeline([cmd]);
}

/* ---- Each newsroom's last answer ----
   In October 2026 eight papers had stopped arriving, one of them for a
   month, before anyone noticed: a feed switched off, or quietly emptied of
   news, looks like nothing at all on the site. So the collector notes, for
   every publication it visits, when it last answered and how recent its
   newest story was, and /api/health hands that back as `feedWatch` for the
   nightly report. Nothing is asked of any newsroom to produce it.

   Per name: lastTry, lastOk, failingSince (the first failure after the last
   good answer), error, newest (its newest story's date) and items (stories
   kept after the filters). A paper that keeps its own categories from a
   feed it shares with sister papers (Grant Haven's) is `shared`: a run with
   none of its stories is normal for it, so it only counts as quiet once its
   newest story, carried over from earlier runs or read off its shelf, is
   over ten days old. A newsroom no longer visited (a town nobody has
   picked lately, a source removed) drops out after a week. */
const FEEDS_KEY = "archive:feeds";
const NOT_ANSWERING_MS = DAY;          // no good answer for a day
const QUIET_MS = 10 * DAY;             // weeklies post at least once a week
const STILL_ASKED_MS = 2 * DAY;
const FORGET_MS = 7 * DAY;

// The newest story date in a feed, ignoring dates more than a day ahead.
export function newestDate(items) {
  let newest = null;
  for (const it of items || []) {
    const t = Date.parse(it.isoDate || it.pubDate || "");
    if (Number.isFinite(t) && t <= Date.now() + DAY && (newest === null || t > newest)) newest = t;
  }
  return newest === null ? null : new Date(newest).toISOString();
}

// answers: [{ name, ok, error?, newest?, items? }], one per publication.
export async function recordFeedAnswers(answers) {
  if (!archiveEnabled() || !answers.length) return;
  const [flat] = await pipeline([["HGETALL", FEEDS_KEY]]);
  const prev = {};
  for (let i = 0; i < (flat || []).length; i += 2) {
    try { prev[flat[i]] = JSON.parse(flat[i + 1]); } catch { /* rewritten below */ }
  }
  const at = new Date().toISOString();
  const set = ["HSET", FEEDS_KEY];
  for (const a of answers) {
    const p = prev[a.name] || {};
    const next = a.ok
      ? { lastTry: at, lastOk: at, newest: a.newest ?? p.newest ?? null, items: a.items ?? null, ...(a.shared ? { shared: true } : {}) }
      : { lastTry: at, lastOk: p.lastOk ?? null, failingSince: p.failingSince || at, error: a.error, newest: p.newest ?? null, items: p.items ?? null };
    set.push(a.name, JSON.stringify(next));
    delete prev[a.name];
  }
  const forget = Object.entries(prev)
    .filter(([, p]) => !(Date.parse(p?.lastTry) > Date.now() - FORGET_MS))
    .map(([name]) => name);
  await pipeline(forget.length ? [set, ["HDEL", FEEDS_KEY, ...forget]] : [set]);
}

async function feedWatch() {
  const [flat] = await pipeline([["HGETALL", FEEDS_KEY]]);
  const now = Date.now();
  let watched = 0;
  const notAnswering = [];
  const quiet = [];
  for (let i = 0; i < (flat || []).length; i += 2) {
    let f;
    try { f = JSON.parse(flat[i + 1]); } catch { continue; }
    if (!(Date.parse(f.lastTry) > now - STILL_ASKED_MS)) continue;
    watched++;
    const name = flat[i];
    const newestDaysAgo = f.newest ? Math.floor((now - Date.parse(f.newest)) / DAY) : null;
    // Only a newsroom whose last try failed: one the collector simply stopped
    // asking (its towns unread for 30 days) isn't failing
    if (f.failingSince && !(Date.parse(f.lastOk) > now - NOT_ANSWERING_MS)) {
      notAnswering.push({ name, failingSince: f.failingSince || null, lastAnswered: f.lastOk || null, error: f.error || null });
    } else if (!(Date.parse(f.newest) > now - QUIET_MS) || (f.items === 0 && !f.shared)) {
      // Stale, or answering with fresh stories the filters keep none of
      quiet.push({ name, newestDaysAgo, items: f.items });
    }
  }
  notAnswering.sort((a, b) => String(b.failingSince).localeCompare(String(a.failingSince)));
  quiet.sort((a, b) => (a.newestDaysAgo ?? 1e9) - (b.newestDaysAgo ?? 1e9));
  return {
    watched,
    rules: "notAnswering: no good answer in 24 hours. quiet: newest story over 10 days old, or every story filtered out (except papers sharing a feed, where that is normal).",
    notAnswering,
    quiet,
  };
}

/* ---- Taking turns ----
   /api/health and /api/verify-feeds ask every publisher for its feed. They
   are public so they can be opened in a browser, which also means anyone
   could start them over and over: hours of server time, and a few hundred
   requests to each newsroom that some of them would answer by turning
   Debrief.TO away. So without the CRON_SECRET, a full check runs at most
   once every couple of minutes. True means it's this caller's turn; with no
   archive to keep count, everyone gets a turn. */
export async function takeTurn(name, gapMs) {
  if (!archiveEnabled()) return true;
  try {
    const [ok] = await pipeline([["SET", `turn:${name}`, String(Date.now()), "NX", "PX", String(gapMs)]]);
    return ok === "OK";
  } catch {
    return true;
  }
}

/* ---- Printed QR codes (see app/go) ----
   One count per code per Toronto day, kept 40 days. Nothing about who
   scanned: only how many times each printed code was used. */
const SCANS_KEEP_S = 40 * 86400;

export async function countScan(code) {
  if (!archiveEnabled()) return;
  const key = `scans:${torontoDay()}`;
  await pipeline([["HINCRBY", key, code, 1], ["EXPIRE", key, SCANS_KEEP_S]]);
}

async function recentScans(days = 7) {
  const dayList = Array.from({ length: days }, (_, i) => torontoDay(new Date(Date.now() - i * DAY)));
  const rows = await pipeline(dayList.map((d) => ["HGETALL", `scans:${d}`]));
  const out = {};
  dayList.forEach((d, i) => {
    const flat = rows[i] || [];
    if (!flat.length) return;
    const counts = {};
    for (let j = 0; j < flat.length; j += 2) counts[flat[j]] = Number(flat[j + 1]) || 0;
    out[d] = counts;
  });
  return out;
}

/* ---- For /api/health ---- */
export async function archiveStats() {
  if (!archiveEnabled()) return { enabled: false, backend: archiveBackend() };
  try {
    const memory = await memoryUsage();
    const details = await memoryDetails();
    const [bucketMap, active, state] = await pipeline([
      ["HGETALL", "archive:buckets"],
      ["ZCOUNT", "archive:active", activeFrom(), "+inf"],
      ["HGETALL", "archive:state"],
    ]);
    const buckets = [];
    for (let i = 0; i < (bucketMap || []).length; i += 2) buckets.push(bucketMap[i]);
    const sizes = buckets.length ? await pipeline(buckets.map((b) => ["ZCARD", `z:${b}`])) : [];
    const oldest = buckets.length ? await pipeline(buckets.map((b) => ["ZRANGE", `z:${b}`, 0, 0, "WITHSCORES"])) : [];
    const oldestMs = Math.min(...oldest.map((o) => Number(o?.[1])).filter(Number.isFinite));
    const st = {};
    for (let i = 0; i < (state || []).length; i += 2) st[state[i]] = state[i + 1];
    let lastRun = null;
    try { lastRun = st.lastRun ? JSON.parse(st.lastRun) : null; } catch { lastRun = st.lastRun; }
    let secondNetwork = null;
    try { secondNetwork = st.secondNetwork ? JSON.parse(st.secondNetwork) : null; } catch { secondNetwork = null; }
    const qrScans = await recentScans().catch(() => null);
    const feeds = await feedWatch().catch((err) => ({ error: err?.message }));
    return {
      enabled: true,
      backend: archiveBackend(),
      retentionDays: RETENTION_DAYS,
      activeTowns: active || 0,
      publications: buckets.length,
      storiesStored: sizes.reduce((n, x) => n + (Number(x) || 0), 0),
      oldestStoryDaysAgo: Number.isFinite(oldestMs) ? Math.floor((Date.now() - oldestMs) / DAY) : null,
      memory: memory ? { ...memory, ...(details || {}), warning: memory.percent >= FULL ? "nearly full — oldest days are being trimmed early" : undefined } : null,
      retentionInForce: Number(st.retentionInForce) || RETENTION_DAYS,
      lastCollectorRun: lastRun,
      // Metroland/Torstar papers last filed via GitHub's network (/api/deliver).
      secondNetwork,
      // Printed QR codes used in the last 7 Toronto days: { day: { code: count } }.
      qrScans,
      // Newsrooms the collector visits that have stopped answering or gone quiet.
      feedWatch: feeds,
      lastTrimDay: st.lastTrimDay || null,
      // What the last daily tidy removed (see tidy.js)
      lastTidy: (() => { try { return JSON.parse(st.lastTidy || "null"); } catch { return null; } })(),
    };
  } catch (err) {
    return { enabled: true, backend: archiveBackend(), error: err?.message };
  }
}
