/* ---- What a newsroom that refuses us actually says ----
   For /api/health?doors=walrus,seaway. A feed that answers "403" says no
   more than that, but the page sent with it does: a rule that turned the
   request away, a robot check, or a limit on how often we may ask. This asks
   once under our own name (with &browser=1 then as a browser too, with
   &browser=first in the other order), exactly as the collector would, and
   reports the answer's status, the headers that
   name the firewall, and the refusal page's title and code. It also reads
   the site's robots.txt, for what it asks of automated readers.

   Only to understand a refusal, and to have something to quote when writing
   to the newsroom. It tries nothing else to get in. */
import https from "node:https";
import http from "node:http";
import { CHROME_UA, HONEST_UA, ACCEPT_XML } from "./fetch-feed";

const TELLING = ["server", "cf-mitigated", "cf-ray", "x-sucuri-id", "x-sucuri-block", "sg-captcha", "retry-after", "x-powered-by", "location", "content-type"];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

// RSS goes out through Node's own https (as rss-parser does), the WordPress
// API through fetch: a firewall can tell one from the other.
function viaHttps(url, headers) {
  return new Promise((resolve, reject) => {
    const req = (url.startsWith("http:") ? http : https).get(url, { headers, timeout: 8000 }, (res) => {
      let body = ""; res.setEncoding("utf8");
      res.on("data", (d) => { if (body.length < 60000) body += d; });
      res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on("timeout", () => req.destroy(new Error("timeout")));
    req.on("error", reject);
  });
}
async function viaFetch(url, headers) {
  const res = await fetch(url, { headers, redirect: "manual", signal: AbortSignal.timeout(8000) });
  return { status: res.status, headers: Object.fromEntries(res.headers), body: (await res.text()).slice(0, 60000) };
}

const plain = (html) => html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
// Our server's own address is on some refusal pages; no need to print it
const noAddress = (s) => s.replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, "[address]").replace(/\b(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{1,4}\b/gi, "[address]");

export function readAnswer({ status, headers, body }) {
  const refused = status >= 400 || /text\/html/i.test(headers["content-type"] || "");
  return {
    status, ok: !refused,
    headers: Object.fromEntries(TELLING.filter((h) => headers[h]).map((h) => [h, String(headers[h]).slice(0, 120)])),
    ...(refused ? {
      title: noAddress(plain(body.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] || "")).slice(0, 120) || null,
      code: body.match(/\berror(?: code)?:?\s*(1\d{3})\b/i)?.[1] || null,
      says: noAddress(plain(body)).slice(0, 400),
    } : { bytes: body.length }),
  };
}

export async function checkDoors(feed, { browser = false } = {}) {
  const api = feed.kind === "wpjson";
  const url = api ? `${feed.api}/wp-json/wp/v2/posts?per_page=1&_fields=link` : (feed.urls || [])[0];
  const ask = api ? viaFetch : viaHttps, Accept = api ? "application/json" : ACCEPT_XML;
  const one = (ua) => ask(url, { "User-Agent": ua, Accept }).then(readAnswer).catch((err) => ({ ok: false, error: err?.message || "failed" }));
  const out = { name: feed.name, url };
  const names = [["ourName", HONEST_UA], ...(browser ? [["asBrowser", CHROME_UA]] : [])];
  if (browser === "first") names.reverse();
  for (const [key, ua] of names) { out[key] = await one(ua); if (browser) await wait(1500); }
  await wait(500);
  out.robots = await viaHttps(new URL("/robots.txt", url).href, { "User-Agent": HONEST_UA })
    .then((r) => (r.status === 200 && !/<html/i.test(r.body) ? r.body.replace(/\r/g, "").slice(0, 1500) : `status ${r.status}`)).catch((err) => err?.message || "failed");
  return out;
}
