import { pickerOptions } from "../../lib/towns";
import { councilPortal } from "../../lib/councils";

/* TEMPORARY, previews only: which meeting system each town without a
   council box uses, found by trying its name against each system's
   address pattern (as the eSCRIBE list was found, see councils.js).
   Reads public pages only, a few at a time. Removed before merging.

     /api/council-survey?controls=1        known portals and made-up names
     /api/council-survey?offset=0&limit=20 a batch of towns */

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const UA = "DebriefTO/1.0 (+https://debrief.to; free local news reader)";

const SYSTEMS = {
  escribe: (n) => `https://pub-${n}.escribemeetings.com/`,
  civicweb: (n) => `https://${n}.civicweb.net/Portal/`,
  legistar: (n) => `https://${n}.legistar.com/Calendar.aspx`,
  diligent: (n) => `https://${n}.community.diligentoneplatform.com/`,
};

function variants(name) {
  const c = name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]/g, "");
  return [...new Set([c, `townof${c}`, `cityof${c}`, `townshipof${c}`, `${c}township`, `municipalityof${c}`])];
}

async function probe(url) {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, redirect: "follow", signal: AbortSignal.timeout(6000) });
    const text = res.ok ? (await res.text()).slice(0, 4000) : "";
    const title = (text.match(/<title[^>]*>([^<]*)<\/title>/i)?.[1] || "").replace(/\s+/g, " ").trim().slice(0, 120);
    return { status: res.status, final: res.url, title };
  } catch (err) {
    return { error: String(err?.cause?.code || err?.name || err?.message || "failed").slice(0, 40) };
  }
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) { const k = i++; out[k] = await fn(items[k]); }
  }));
  return out;
}

export async function GET(request) {
  if (process.env.VERCEL_ENV === "production") return new Response("Not found", { status: 404 });
  const { searchParams } = new URL(request.url);

  if (searchParams.get("controls") === "1") {
    // Known portals (from councils.js and public knowledge) and made-up names
    const checks = [
      ["escribe", "newmarket"], ["escribe", "zzqqnotatown"],
      ["civicweb", "zzqqnotatown"], ["legistar", "zzqqnotatown"], ["diligent", "zzqqnotatown"],
      ...(searchParams.get("try") || "").split(",").filter(Boolean).map((x) => x.split(":")),
    ];
    const results = await mapLimit(checks, 4, async ([sys, n]) => ({ sys, n, ...(await probe(SYSTEMS[sys](n))) }));
    return Response.json(results, { headers: { "Cache-Control": "no-store" } });
  }

  const towns = pickerOptions().filter((t) => t.slug !== "toronto" && !councilPortal(t.name));
  const offset = Number(searchParams.get("offset") || 0);
  const limit = Math.min(Number(searchParams.get("limit") || 10), 25);
  const systems = (searchParams.get("systems") || "escribe,civicweb").split(",").filter((s) => SYSTEMS[s]);
  const batch = towns.slice(offset, offset + limit);
  const jobs = [];
  for (const t of batch) {
    for (const sys of systems) {
      for (const n of variants(t.name)) {
        // The plain name on eSCRIBE was already tried in September
        if (sys === "escribe" && n === variants(t.name)[0]) continue;
        jobs.push({ town: t.name, sys, n });
      }
    }
  }
  const results = await mapLimit(jobs, 6, async (j) => ({ ...j, ...(await probe(SYSTEMS[j.sys](j.n))) }));
  return Response.json({
    of: towns.length, offset, next: offset + limit < towns.length ? offset + limit : null,
    found: results.filter((r) => r.status === 200),
    answered: results.filter((r) => r.status && r.status !== 200).map((r) => `${r.sys}:${r.n} ${r.status}`),
    errors: [...new Set(results.filter((r) => r.error).map((r) => `${r.sys} ${r.error}`))],
  }, { headers: { "Cache-Control": "no-store" } });
}
