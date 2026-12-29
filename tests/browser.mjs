/* The site in a real browser, on a phone-sized and a computer-sized screen,
   against a local build with made-up stories (see seed.mjs). Every request
   outside the site is blocked or answered here, so these checks never reach
   a newsroom or a council calendar, and never count as a visit.

   BASE=http://localhost:3000 node tests/browser.mjs    (exits 1 on any failure) */
import { chromium } from "playwright";
import { readFileSync } from "node:fs";
import { pastPicks, featuredPick } from "../app/lib/picks.js";
import { HOME_PER_DAY, TORONTO_PER_DAY, PER_SOURCE_PER_DAY, PER_SOURCE_PER_DAY_IN_TAB, BLOTTER_PER_DAY } from "../app/lib/feed-caps.js";

const BASE = process.env.BASE || "http://localhost:3000";
const PHOTO = readFileSync(new URL("../public/icons/apple-touch-icon.png", import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const storySel = 'button[aria-label^="Save \\""], button[aria-label^="Remove \\""]';
const failures = [];
let screen = "";

async function check(name, fn) {
  try {
    const problem = await fn();
    if (problem) throw new Error(problem);
    console.log(`PASS [${screen}] ${name}`);
  } catch (err) {
    failures.push(`[${screen}] ${name}`);
    console.log(`FAIL [${screen}] ${name} — ${String(err.message || err).split("\n")[0].slice(0, 300)}`);
  }
}

const sideways = (page) => page.evaluate(() => {
  const w = document.documentElement.clientWidth, sw = document.documentElement.scrollWidth;
  return sw > w + 1 ? `page is ${sw}px wide on a ${w}px screen` : null;
});

async function run({ name, width, height, phone }) {
  screen = name;
  // CHROMIUM: a browser already on the machine, instead of Playwright's own
  const browser = await chromium.launch(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {});
  const context = await browser.newContext({ viewport: { width, height }, ...(phone ? { isMobile: true, hasTouch: true } : {}) });
  await context.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.host === "images.test") return route.fulfill({ contentType: "image/png", body: PHOTO });
    if (url.pathname.startsWith("/api/council")) {
      const town = url.searchParams.get("town") === "toronto" ? "Toronto" : "Newmarket";
      return route.fulfill({ json: { town, available: true, portal: "https://example.test/council", meetings: [], checkedAt: new Date().toISOString() } });
    }
    if (url.pathname.startsWith("/_vercel/")) return route.abort();
    if (`${url.protocol}//${url.host}` !== new URL(BASE).origin) return route.abort();
    return route.continue();
  });
  const page = await context.newPage();
  const jsErrors = [], consoleErrors = [], badResponses = [];
  page.on("pageerror", (e) => jsErrors.push(e.message));
  page.on("console", (m) => {
    // The 404 check's own page logs its 404; blocked outside requests log ERR_FAILED
    if (m.type() === "error" && !/ERR_FAILED|_vercel/.test(m.text()) && !(m.location()?.url || "").includes("/no-such-page")) consoleErrors.push(m.text());
  });
  page.on("response", (r) => { if (r.url().startsWith(BASE) && r.status() >= 400 && !r.url().includes("/no-such-page")) badResponses.push(`${r.status()} ${r.url()}`); });

  await page.goto(BASE + "/", { waitUntil: "load" });
  const picker = page.getByRole("dialog", { name: "Choose your town" });

  await check("a first visit asks for a town, and picking Newmarket shows its stories", async () => {
    await picker.waitFor({ state: "visible", timeout: 15000 });
    await page.getByLabel("Search for your town").fill("newm");
    await picker.getByRole("button", { name: /^Newmarket/ }).first().click();
    await picker.waitFor({ state: "hidden", timeout: 5000 });
    await page.locator(storySel).first().waitFor({ timeout: 20000 });
    const n = await page.locator(storySel).count();
    if (n < 10) return `only ${n} stories shown`;
  });

  await check("story links open the publisher's page in a new tab, with rel=noopener", async () => {
    const links = await page.$$eval('main a[target="_blank"]', (as) => as.slice(0, 20).map((a) => ({ href: a.href, rel: a.rel })));
    if (!links.length) return "no story links";
    const bad = links.find((l) => new URL(l.href).origin === new URL(BASE).origin || !/noopener/.test(l.rel));
    if (bad) return `bad link: ${bad.href} rel=${bad.rel}`;
  });

  await check(`the first row's photos are fetched first (${phone ? "one" : "three"})`, async () => {
    const imgs = await page.$$eval("main img", (els) => els.slice(0, 5).map((i) => [i.getAttribute("loading"), i.getAttribute("fetchpriority")]));
    const early = imgs.filter(([l, f]) => l === "eager" && f === "high").length;
    if (early !== (phone ? 1 : 3)) return `early photos: ${early} (${JSON.stringify(imgs)})`;
  });

  await check("no sideways scrolling", async () => sideways(page));

  // The date and place filters live in the Sources panel, closed at first on a phone
  const sources = page.getByRole("button", { name: /^Sources/ });
  if ((await sources.getAttribute("aria-expanded")) !== "true") await sources.click();

  await check("Today, This Week and This Month all switch", async () => {
    for (const label of [/^Today$/, /^(This )?Week$/, /^(This )?Month$/]) {
      await page.getByRole("button", { name: label }).first().click();
      await sleep(400);
      const shown = await page.locator(storySel).count();
      if (!shown && !(await page.getByText(/No articles found|Nothing new/).count())) return `${label} shows nothing and says nothing`;
    }
  });

  await check("search narrows the stories, and says so when nothing matches", async () => {
    const before = await page.locator(storySel).count();
    await page.getByLabel("Search articles").fill("Library");
    await sleep(600);
    const after = await page.locator(storySel).count();
    if (!(after > 0 && after < before)) return `${before} stories before, ${after} after`;
    await page.getByLabel("Search articles").fill("zzqxjvplm");
    await page.getByText(/No articles found/).waitFor({ timeout: 3000 });
    await page.getByLabel("Search articles").fill("");
    await sleep(400);
  });

  await check("a saved story is listed under Saved, and still there after a reload", async () => {
    const save = page.locator('button[aria-label^="Save \\""]').first();
    const title = ((await save.getAttribute("aria-label")) || "").replace(/^Save "/, "").replace(/" to read later$/, "");
    await save.click();
    await page.reload({ waitUntil: "load" });
    await page.locator(storySel).first().waitFor({ timeout: 20000 });
    await page.getByRole("button", { name: /^Saved/ }).click();
    await page.waitForURL(/view=saved/, { timeout: 5000 });
    await page.getByText(title.slice(0, 30)).first().waitFor({ timeout: 5000 });
    await page.goBack();
    await page.getByLabel("Search articles").waitFor({ timeout: 5000 });
  });

  await check("About lists the newsrooms", async () => {
    await page.getByRole("button", { name: "Open About" }).click();
    await page.waitForURL(/view=about/);
    const n = await page.locator('a[target="_blank"]').count();
    if (n < 100) return `only ${n} newsroom links`;
    await page.goBack();
    await page.getByLabel("Search articles").waitFor({ timeout: 5000 });
  });

  /* The header, clicked through the way a reader does. `at` opens a view by
     its own header button; the feed is where every view closes to. */
  const head = page.locator("header");
  const viewButton = { saved: /^Saved/, about: "Open About", picks: "Editor's Picks" };
  const at = async (view) => {
    await head.getByRole("button", { name: viewButton[view], exact: view === "picks" }).click();
    await page.waitForURL(new RegExp(`view=${view}$`), { timeout: 5000 });
  };
  const onFeed = () => page.waitForURL((u) => !u.searchParams.has("view"), { timeout: 5000 });
  // On a phone "This Week" reads "Week"
  const timeButton = (time) => head.getByRole("button", { name: new RegExp(`^(This )?${time.replace("This ", "")}$`) });
  const pressed = (time) => timeButton(time).getAttribute("aria-pressed");

  await check("the header is the same on Saved, About and Editor's Picks, and nothing in it moves", async () => {
    // With the Sources panel closed: Saved and About close it (next check)
    const sources = await page.evaluate(() => localStorage.getItem("cp_showSources"));
    await page.evaluate(() => { localStorage.setItem("cp_categories", "[]"); localStorage.setItem("cp_timeFilter", "This Week"); localStorage.setItem("cp_showSources", "false"); });
    await page.goto(BASE + "/", { waitUntil: "load" });
    await page.locator(storySel).first().waitFor({ timeout: 20000 });
    const read = () => page.evaluate(() => {
      const parts = [...document.querySelectorAll("header, header h1, header h1 span, header button, header input")];
      return parts.map((e) => { const b = e.getBoundingClientRect(), c = getComputedStyle(e); return [e.textContent.trim().slice(0, 30), b.x, b.y, b.width, b.height, c.fontSize, c.fontFamily.slice(0, 20)].map((v) => (typeof v === "number" ? Math.round(v * 2) / 2 : v)).join(" "); });
    });
    const home = await read();
    if (home.length < 12) return `only ${home.length} things in the header`;
    for (const view of ["saved", "about", "picks"]) {
      await at(view);
      await sleep(250);   // the buttons' colours fade over 0.2 s
      const there = await read();
      const odd = home.findIndex((v, i) => v !== there[i]);
      if (odd >= 0 || there.length !== home.length) return `on ${view}: "${home[odd]}" became "${there[odd]}"`;
      await page.goBack();
      await onFeed();
    }
    await page.evaluate((v) => { if (v === null) localStorage.removeItem("cp_showSources"); else localStorage.setItem("cp_showSources", v); }, sources);
  });

  await check("Saved and About open with the Sources panel closed, and the feed's comes back as it was", async () => {
    const before = await page.evaluate(() => localStorage.getItem("cp_showSources"));
    const sources = head.getByRole("button", { name: "Sources", exact: true });
    const expanded = async () => (await sources.getAttribute("aria-expanded")) === "true";
    const panel = page.locator(".sources-panel");
    for (const open of [true, false]) {
      await page.evaluate((v) => { localStorage.setItem("cp_categories", "[]"); localStorage.setItem("cp_showSources", v); }, String(open));
      await page.goto(BASE + "/", { waitUntil: "load" });
      await page.waitForFunction(() => document.documentElement.hasAttribute("data-ready"), null, { timeout: 10000 });
      if ((await expanded()) !== open) return `the feed starts with it ${open ? "closed" : "open"}`;
      for (const view of ["saved", "about"]) {
        await at(view);
        if ((await expanded()) || (await panel.count())) return `${view} opened with the panel open`;
        // Opened there and left there, it's closed again next time
        await sources.click();
        if (!(await expanded()) || !(await panel.count())) return `Sources doesn't open on ${view}`;
        await page.goBack();
        await onFeed();
        if ((await expanded()) !== open) return `back from ${view}, the feed's panel is ${open ? "closed" : "open"}`;
      }
      // From one to the other, with the panel opened on the way
      await at("saved"); await sources.click(); await at("about");
      if (await expanded()) return "About, from Saved, opened with the panel open";
      await page.goBack(); await page.goBack(); await onFeed();
    }
    await page.evaluate((v) => { if (v === null) localStorage.removeItem("cp_showSources"); else localStorage.setItem("cp_showSources", v); }, before);
  });

  await check("every header button works from Saved, About and Editor's Picks", async () => {
    for (const view of ["saved", "about", "picks"]) {
      for (const time of ["Today", "This Month", "This Week"]) {
        await at(view);
        if ((await pressed(time)) !== "false") return `${time} looks picked on ${view}`;
        await timeButton(time).click();
        await onFeed();
        if ((await pressed(time)) !== "true") return `${time} from ${view} isn't picked on the feed`;
      }
      // Sources opens and closes in place; a source opens the feed on it
      await at(view);
      const sources = head.getByRole("button", { name: "Sources", exact: true });
      const open = async (want) => { if ((await sources.getAttribute("aria-expanded")) !== String(want)) await sources.click(); };
      const was = await sources.getAttribute("aria-expanded");
      await sources.click();
      if ((await sources.getAttribute("aria-expanded")) === was) return `Sources does nothing on ${view}`;
      await open(true);
      if (!page.url().includes(`view=${view}`)) return `Sources left ${view}`;
      await head.getByRole("button", { name: /^Canada/ }).first().click();
      await onFeed();
      await page.getByText(/· Canada$/).first().waitFor({ timeout: 5000 });
      // Picked already: the feed on it, not without it
      await at(view);
      await open(true);
      await head.locator(".cat-chip", { hasText: "Canada" }).click();
      await onFeed();
      await page.getByText(/· Canada$/).first().waitFor({ timeout: 5000 });
      // Its x takes it off (on a phone the x shows once Sources is closed)
      await open(false);
      await at(view);
      await head.getByRole("button", { name: "Remove the Canada filter" }).click();
      await onFeed();
      if (await head.locator(".active-pill").count()) return `the x on ${view} left the filter on`;
      await open(was === "true");
      // Dark, and the other views
      await at(view);
      const theme = () => page.evaluate(() => document.documentElement.getAttribute("data-theme"));
      const before = await theme();
      await head.getByRole("button", { name: /^(Dark|Light)$/ }).click();
      if ((await theme()) === before) return `Dark does nothing on ${view}`;
      await head.getByRole("button", { name: /^(Dark|Light)$/ }).click();
      for (const next of ["saved", "about", "picks"].filter((v) => v !== view)) await at(next);
      // An open view's own button closes it
      await head.getByRole("button", { name: "Editor's Picks", exact: true }).click();
      if (view === "picks") { await page.waitForURL(/view=picks$/); await head.getByRole("button", { name: "Editor's Picks", exact: true }).click(); }
      await onFeed();
    }
    for (const [view, close] of [["saved", /^Saved.*close/], ["about", /^Close About/]]) {
      await at(view);
      await head.getByRole("button", { name: close }).click();
      await onFeed();
      // The search box searches the stories, and keeps the cursor on the way
      await at(view);
      await head.getByLabel("Search articles").pressSequentially("bike lanes", { delay: 20 });
      await onFeed();
      if ((await head.getByLabel("Search articles").inputValue()) !== "bike lanes") return `searching from ${view} lost letters: "${await head.getByLabel("Search articles").inputValue()}"`;
      await page.locator("main").getByText(/bike lanes/i).first().waitFor({ timeout: 5000 });
      await head.getByLabel("Search articles").fill("");
    }
    // A link straight to About has no feed behind it to go back to
    await page.goto(BASE + "/?view=about", { waitUntil: "load" });
    await page.getByRole("heading", { name: "About Debrief.TO" }).waitFor({ timeout: 10000 });
    await timeButton("This Month").click();
    await onFeed();
    if ((await pressed("This Month")) !== "true") return "This Month, from a link to About, isn't picked";
  });

  // The site promises to say how it chooses what to show. The limits decide
  // that too, and until December 29, 2026 no page mentioned them.
  await check("About states the daily limits the feed really uses", async () => {
    await page.goto(BASE + "/?view=about", { waitUntil: "load" });
    const text = (await page.locator("main p", { hasText: "Daily limits." }).first().innerText()).replace(/\s+/g, " ");
    for (const part of [`up to ${HOME_PER_DAY} from`, `${TORONTO_PER_DAY} from a Toronto newsroom`, `${PER_SOURCE_PER_DAY} from an Ontario or Canada newsroom (${PER_SOURCE_PER_DAY_IN_TAB} when`, `${BLOTTER_PER_DAY} a day from your town`]) {
      if (!text.includes(part)) return `doesn't say "${part}": ${text}`;
    }
  });

  // The checks from here on use the places in the Sources panel
  await page.evaluate(() => localStorage.setItem("cp_showSources", "true"));

  await check("the logo goes to the front page with every filter cleared, on Today", async () => {
    const mess = async (path) => {
      await page.evaluate(() => { localStorage.setItem("cp_town", "newmarket"); localStorage.setItem("cp_categories", JSON.stringify(["Canada", "Environment"])); localStorage.setItem("cp_timeFilter", "This Month"); });
      await page.goto(BASE + path, { waitUntil: "load" });
      await page.waitForFunction(() => document.documentElement.hasAttribute("data-ready"), null, { timeout: 10000 });
    };
    const wrong = async (from) => {
      await page.waitForURL(BASE + "/", { timeout: 10000 });
      await page.locator(storySel).first().waitFor({ timeout: 15000 });
      if (await head.locator(".active-pill").count()) return `from ${from}: a filter is still on`;
      if ((await pressed("Today")) !== "true") return `from ${from}: not on Today`;
      if (await head.getByLabel("Search articles").inputValue()) return `from ${from}: the search is still there`;
      if (await page.evaluate(() => window.scrollY)) return `from ${from}: not at the top`;
      const kept = await page.evaluate(() => [localStorage.getItem("cp_categories"), localStorage.getItem("cp_timeFilter"), localStorage.getItem("cp_town")].join(" "));
      if (kept !== "[] Today newmarket") return `from ${from}: this browser remembers ${kept}`;
    };
    for (const path of ["/", "/?show=canada", "/?view=saved", "/?view=about", "/?view=picks", "/newmarket", "/newmarket?view=about"]) {
      await mess(path);
      if (path === "/") await head.getByLabel("Search articles").fill("made-up");
      await head.getByRole("button", { name: /^Debrief\.TO.*Home page$/ }).click();
      const problem = await wrong(path);
      if (problem) return problem;
    }
    await mess("/privacy");
    await page.getByRole("link", { name: "Debrief.TO, home page" }).click();
    const problem = await wrong("/privacy");
    await page.evaluate(() => localStorage.setItem("cp_timeFilter", "This Week"));
    return problem;
  });

  await check("a longer range says it's loading, and says so if it doesn't come", async () => {
    await page.evaluate(() => { localStorage.setItem("cp_categories", "[]"); localStorage.setItem("cp_timeFilter", "This Week"); });
    await page.goto(BASE + "/", { waitUntil: "load" });
    await page.locator(storySel).first().waitFor({ timeout: 20000 });
    await page.getByText(/^Showing 24 of/).first().waitFor({ timeout: 10000 });
    let answer = "slow";
    const month = async (route) => { if (answer === "fail") return route.abort(); if (answer === "slow") await sleep(1200); return route.continue(); };
    await page.route(/\/api\/feed\?.*range=month/, month);
    const reset = async () => { await timeButton("This Week").click(); await page.goto(BASE + "/", { waitUntil: "load" }); await page.getByText(/^Showing 24 of/).first().waitFor({ timeout: 10000 }); };
    await timeButton("This Month").click();
    await page.getByText("Loading this month’s stories…").waitFor({ timeout: 1000 });
    await page.getByText(/^Showing 24 of \d+ articles · this month$/).waitFor({ timeout: 10000 });
    await reset();
    answer = "fail";
    const logged = consoleErrors.length;
    await timeButton("This Month").click();
    const notice = page.getByRole("alert").filter({ hasText: "this month’s stories are missing here" });
    await notice.waitFor({ timeout: 5000 });
    await sleep(100);
    consoleErrors.length = logged;   // the failure asked for, not the site's
    // Under the notice the page counts what it has, so the same line, with
    // more in it, is what says the rest came
    const line = page.getByText(/^Showing 24 of \d+ articles · this month$/);
    const count = async () => Number((await line.innerText()).match(/of (\d+)/)[1]);
    const some = await count();
    answer = "ok";
    await notice.getByRole("button", { name: "Try again" }).click();
    await notice.waitFor({ state: "detached", timeout: 10000 });
    await line.waitFor({ timeout: 10000 });
    if ((await count()) <= some) return `still ${await count()} stories after trying again`;
    await page.unroute(/\/api\/feed\?.*range=month/, month);
    await reset();
  });

  await check("a Canada newsroom's extra stories show with Canada picked, and nowhere else", async () => {
    const extra = Array.from({ length: 5 }, (_, i) => ({ title: `Extra for the Canada tab ${i + 1}`, description: "", link: `https://extra.test/${i}`, source: "National Observer", sourcePlace: "Canada", sourceColor: "#0B7285", topics: ["Environment"], places: ["Canada"], pubDate: new Date(Date.now() - (i + 1) * 60000).toISOString() }));
    const add = async (route) => { const res = await route.fetch(); const body = await res.json(); return route.fulfill({ response: res, json: { ...body, tabOnly: extra } }); };
    await page.route(/\/api\/feed\?/, add);
    await page.evaluate(() => { localStorage.setItem("cp_categories", "[]"); localStorage.setItem("cp_timeFilter", "This Week"); });
    await page.goto(BASE + "/", { waitUntil: "load" });
    await page.getByText(/^Showing 24 of/).first().waitFor({ timeout: 15000 });
    const shown = () => page.locator('h3:has-text("Extra for the Canada tab")').count();
    const pick = async (cats) => { await page.evaluate((c) => localStorage.setItem("cp_categories", JSON.stringify(c)), cats); await page.reload({ waitUntil: "load" }); await page.getByText(new RegExp(`· ${cats.join(", ")}$`)).first().waitFor({ timeout: 15000 }); await page.locator(storySel).first().waitFor({ timeout: 15000 }); };
    const all = await shown();
    await pick(["Canada"]);
    const canada = await shown();
    await pick(["Canada", "Environment"]);
    const both = await shown();
    await page.unroute(/\/api\/feed\?/, add);
    await page.evaluate(() => localStorage.setItem("cp_categories", "[]"));
    if (all) return `${all} in the whole feed`;
    if (canada !== 5 || both !== 5) return `${canada} of 5 with Canada picked, ${both} with Canada and Environment`;
  });

  await check("Editor's Picks opens", async () => {
    // The header's button (the featured pick has an "All Editor's Picks" one)
    await page.getByRole("button", { name: "Editor's Picks", exact: true }).click();
    await page.waitForURL(/view=picks/);
    // Picks come and go with the calendar; either some, or the empty message
    await page.locator(`${storySel}, :text("No picks right now")`).first().waitFor({ timeout: 5000 });
    await page.goBack();
  });

  await check("dark mode switches and survives a reload", async () => {
    await page.getByRole("button", { name: /^Dark$/ }).click();
    await page.reload({ waitUntil: "load" });
    await page.getByRole("button", { name: /^Light$/ }).waitFor({ timeout: 5000 });
  });

  if (phone) {
    await check("on a phone, the first headline shows without scrolling, and Back to top works", async () => {
      // A reader who keeps the Sources panel closed, as phones start
      const sources = await page.evaluate(() => localStorage.getItem("cp_showSources"));
      await page.evaluate(() => { localStorage.setItem("cp_town", "newmarket"); localStorage.setItem("cp_categories", JSON.stringify(["Newmarket"])); localStorage.setItem("cp_showSources", "false"); });
      await page.goto(BASE + "/", { waitUntil: "load" });
      const first = page.locator(storySel).first();
      await first.waitFor({ timeout: 15000 });
      const box = await first.boundingBox();
      const vh = page.viewportSize().height;
      if (box.y + box.height > vh) return `first headline ends at ${Math.round(box.y + box.height)}px, below the ${vh}px screen`;
      // Dark, Saved and About fit beside the logo, on one row
      const tops = await page.locator(".nav-capsules > button").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
      if (new Set(tops).size !== 1) return `the three buttons are on ${new Set(tops).size} rows`;
      await page.evaluate(() => window.scrollTo(0, innerHeight * 3));
      const top = page.getByRole("button", { name: "Back to top" });
      await top.waitFor({ timeout: 3000 });
      await top.click();
      await page.waitForFunction(() => window.scrollY < 5, null, { timeout: 5000 });
      await page.evaluate((v) => { localStorage.setItem("cp_categories", "[]"); if (v === null) localStorage.removeItem("cp_showSources"); else localStorage.setItem("cp_showSources", v); }, sources);
    });

    await check("a dark-mode reader never sees the light page while it loads", async () => {
      const keep = await page.evaluate(() => localStorage.getItem("cp_darkMode"));
      await page.evaluate(() => localStorage.setItem("cp_darkMode", "true"));
      // The page's code never arrives: what shows is what the reader sees first
      const block = (r) => r.abort();
      await page.route(/\/_next\/static\/.*\.js/, block);
      await page.goto(BASE + "/newmarket", { waitUntil: "domcontentloaded" });
      const first = await page.evaluate(() => ({ bg: getComputedStyle(document.body).backgroundColor, shown: getComputedStyle([...document.body.children].find((x) => x.tagName === "DIV" && !x.hidden)).visibility }));
      await page.unroute(/\/_next\/static\/.*\.js/, block);
      await page.evaluate((v) => { if (v === null) localStorage.removeItem("cp_darkMode"); else localStorage.setItem("cp_darkMode", v); }, keep);
      if (first.bg !== "rgb(16, 16, 16)") return `background before the code ran: ${first.bg}`;
      if (first.shown !== "hidden") return "the light page showed before the code ran";
    });

    await check("dark mode is the same dark on every page", async () => {
      const keep = await page.evaluate(() => localStorage.getItem("cp_darkMode"));
      await page.evaluate(() => localStorage.setItem("cp_darkMode", "true"));
      const seen = {};
      for (const path of ["/", "/?view=about", "/privacy", "/no-such-page"]) {
        await page.goto(BASE + path, { waitUntil: "load" });
        await page.waitForFunction(() => document.documentElement.hasAttribute("data-ready"), null, { timeout: 10000 });
        seen[path] = await page.evaluate(() => {
          // The page's own ground: the first element tall enough to fill the screen
          const ground = [...document.querySelectorAll("body div")].find((e) => e.getBoundingClientRect().height >= innerHeight && getComputedStyle(e).backgroundColor !== "rgba(0, 0, 0, 0)");
          return ground ? getComputedStyle(ground).backgroundColor : "none";
        });
      }
      const { background_color } = await (await page.request.get(BASE + "/web-app-manifest?dark=1")).json();
      await page.evaluate((v) => { if (v === null) localStorage.removeItem("cp_darkMode"); else localStorage.setItem("cp_darkMode", v); }, keep);
      const wrong = Object.entries(seen).filter(([, bg]) => bg !== "rgb(11, 11, 11)");
      if (wrong.length) return wrong.map(([path, bg]) => `${path} is ${bg}`).join("; ");
      if (background_color !== "#0B0B0B") return `the Home Screen app opens on ${background_color}`;
    });

    await check("on a phone the council box is only its heading, and opens on tap", async () => {
      const meetings = (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ town: "Newmarket", available: true, portal: "https://pub-newmarket.escribemeetings.com", checkedAt: new Date().toISOString(), meetings: [
        { name: "Committee of Adjustment", when: "Wednesday, November 25, 2026 @ 9:30 AM", start: "2026/11/25 09:30:00", agenda: "https://pub-newmarket.escribemeetings.com/a" },
        { name: "Council", when: "Thursday, November 26, 2026 @ 1:00 PM", start: "2026/11/26 13:00:00", agenda: "https://pub-newmarket.escribemeetings.com/b" }] }) });
      await page.route(/\/api\/council/, meetings);
      await page.evaluate(() => { localStorage.setItem("cp_town", "newmarket"); localStorage.setItem("cp_categories", JSON.stringify(["Newmarket"])); });
      await page.goto(BASE + "/", { waitUntil: "load" });
      const toggle = page.locator(".council-toggle").first();
      await toggle.waitFor({ timeout: 10000 });
      await page.getByText("2 meetings").first().waitFor({ timeout: 10000 });
      const closed = await page.locator(".council-box").first().evaluate((e) => e.getBoundingClientRect().height);
      const agendaHidden = !(await page.getByRole("link", { name: "Agenda" }).first().isVisible());
      await toggle.click();
      const opened = await page.getByRole("link", { name: "Agenda" }).first().isVisible();
      const expanded = await toggle.getAttribute("aria-expanded");
      await page.unroute(/\/api\/council/, meetings);
      await page.evaluate(() => localStorage.setItem("cp_categories", "[]"));
      if (closed > 70) return `closed box is ${Math.round(closed)}px, more than its heading`;
      if (!agendaHidden) return "the meetings show before the box is opened";
      if (!opened || expanded !== "true") return "tapping didn't open the box";
    });

    await check("a long council name shows in full on a phone, and the box keeps its height as the calendar loads", async () => {
      let town, answer;
      const calendar = async (r) => { await answer; return r.fulfill({ json: { town, available: true, portal: "https://example.test/council", meetings: [], checkedAt: new Date().toISOString() } }); };
      await page.route(/\/api\/council/, calendar);
      await page.evaluate(() => { localStorage.setItem("cp_town", "newmarket"); localStorage.setItem("cp_categories", "[]"); });
      try {
        for (const [name, width] of [["Newmarket", 390], ["Bradford West Gwillimbury", 390], ["Alnwick/Haldimand", 360], ["Northern Bruce Peninsula", 344]]) {
          // The calendar is held back until the waiting box has been measured
          let go; answer = new Promise((done) => { go = done; }); town = name;
          await page.setViewportSize({ width, height });
          await page.goto(BASE + "/", { waitUntil: "load" });
          const box = page.locator(".council-box").first();
          await box.locator(".council-toggle", { hasText: "Checking" }).waitFor({ timeout: 10000 });
          const before = await box.evaluate((e) => e.getBoundingClientRect().height);
          go();
          await page.locator(".council-box", { hasText: `${name} council` }).locator(".council-toggle", { hasText: "None this week" }).waitFor({ timeout: 10000 });
          const got = await box.evaluate((e) => {
            const title = e.querySelector(".council-title"), text = document.createRange();
            text.selectNodeContents(title);
            return {
              after: e.getBoundingClientRect().height, shown: title.innerText,
              cut: title.scrollWidth > title.clientWidth + 1,
              touching: text.getBoundingClientRect().right > e.querySelector(".council-toggle").getBoundingClientRect().left - 4,
            };
          });
          if (got.shown !== `${name} council` || got.cut) return `"${name} council" is cut off at ${width}px`;
          if (got.touching) return `"${name} council" runs into its button at ${width}px`;
          if (got.after !== before) return `${name} at ${width}px: the box went from ${before}px to ${got.after}px`;
        }
      } finally {
        await page.setViewportSize({ width, height });
        await page.unroute(/\/api\/council/, calendar);
      }
    });

    await check("no sideways scrolling on a 320px screen", async () => {
      await page.setViewportSize({ width: 320, height: 640 });
      await sleep(300);
      return sideways(page);
    });
  }

  await check("Past picks lists earlier picks, each linking to its story", async () => {
    const past = pastPicks();
    await page.goto(BASE + "/?view=picks", { waitUntil: "load" });
    await page.locator(`${storySel}, :text("No picks right now")`).first().waitFor({ timeout: 5000 });
    const heading = page.getByRole("heading", { name: "Past picks" });
    if (!past.length) return (await heading.count()) ? "a Past picks list with nothing in it" : null;
    await heading.waitFor({ timeout: 5000 });
    const link = page.locator(`a[href="${past[0].url}"]`);
    if ((await link.count()) !== 1) return `newest past pick not listed: ${past[0].url}`;
    if ((await link.getAttribute("target")) !== "_blank") return "past pick doesn't open in a new tab";
  });

  await check("a story two newsrooms covered is one card, linking to the other's version", async () => {
    // The whole feed, not just the town picked earlier
    await page.evaluate(() => localStorage.setItem("cp_categories", "[]"));
    await page.goto(BASE + "/", { waitUntil: "load" });
    const cards = page.locator('h3:has-text("burn more garbage")');
    await cards.first().waitFor({ timeout: 15000 });
    if ((await cards.count()) !== 1) return `${await cards.count()} cards for one story`;
    const other = page.getByRole("link", { name: /version of this story/ }).first();
    if ((await other.getAttribute("target")) !== "_blank") return "the other version doesn't open in a new tab";
    if (!/landfills-test-story/.test(await other.getAttribute("href"))) return `links to ${await other.getAttribute("href")}`;
  });

  await check("a republished story says where it came from and links to the original", async () => {
    await page.evaluate(() => localStorage.setItem("cp_timeFilter", "This Month"));
    await page.goto(BASE + "/newmarket", { waitUntil: "load" });
    const label = page.getByRole("link", { name: "Republished from Be Giant" });
    await label.first().waitFor({ timeout: 15000 });
    if ((await label.count()) !== 1) return `${await label.count()} labels`;
    if ((await label.getAttribute("href")) !== "https://www.begiant.ca/stories/water-bomber-test-story") return `links to ${await label.getAttribute("href")}`;
    const cards = page.locator('h3:has-text("made-up water bomber")');
    if ((await cards.count()) !== 1) return `${await cards.count()} cards for one story`;
  });

  await check("a town's page opens on that town, under its own title and address", async () => {
    await page.goto(BASE + "/newmarket", { waitUntil: "load" });
    if (!/^Newmarket news/.test(await page.title())) return `title "${await page.title()}"`;
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    if (canonical !== "https://debrief.to/newmarket") return `canonical ${canonical}`;
    await page.getByRole("heading", { name: "Newmarket news" }).waitFor({ timeout: 5000 });
    await page.locator(storySel).first().waitFor({ timeout: 15000 });
  });

  await check("About and back, from a town's page, keep the town's address", async () => {
    await page.getByRole("button", { name: "Open About" }).click();
    await page.waitForURL(/\/newmarket\?view=about$/);
    await page.goBack();
    await page.waitForURL(/\/newmarket$/);
    await page.getByLabel("Search articles").waitFor({ timeout: 5000 });
  });

  await check("visiting another town's page leaves the reader's own filters as they were", async () => {
    // A reader whose town is Aurora, with Aurora's tab picked, opens Newmarket's page
    await page.evaluate(() => { localStorage.setItem("cp_town", "aurora"); localStorage.setItem("cp_categories", JSON.stringify(["Aurora"])); });
    await page.goto(BASE + "/newmarket", { waitUntil: "load" });
    await page.locator(storySel).first().waitFor({ timeout: 15000 });
    const kept = await page.evaluate(() => [localStorage.getItem("cp_town"), localStorage.getItem("cp_categories")]);
    // Back to Newmarket as the reader's town, for the checks that follow
    await page.evaluate(() => { localStorage.setItem("cp_town", "newmarket"); localStorage.setItem("cp_categories", "[]"); });
    if (kept[0] !== "aurora") return `own town became ${kept[0]}`;
    if (kept[1] !== JSON.stringify(["Aurora"])) return `own filters became ${kept[1]}`;
  });

  await check("on a town's page, a filter without the town goes to the main feed", async () => {
    const chip = (pressed, name) => page.locator(`button[aria-pressed="${pressed}"]`, { hasText: name });
    // The reader's own town is Newmarket, and they last left the main feed on Toronto
    await page.evaluate(() => { localStorage.setItem("cp_town", "newmarket"); localStorage.setItem("cp_categories", JSON.stringify(["Toronto"])); });
    await page.goto(BASE + "/newmarket", { waitUntil: "load" });
    // The town's page still opens on the town
    await chip("true", "Newmarket").first().waitFor({ timeout: 15000 });
    await chip("false", "Canada").first().click();
    await page.waitForURL((u) => new URL(u).pathname === "/", { timeout: 10000 });
    await chip("true", "Canada").first().waitFor({ timeout: 10000 });
    if (await page.getByRole("heading", { name: "Newmarket news" }).count()) return "still headed Newmarket news";
    // Newmarket is still the reader's town, just not selected
    if (!(await chip("false", "Newmarket").count())) return "Newmarket's tab is gone or still selected";
    const kept = await page.evaluate(() => [localStorage.getItem("cp_town"), localStorage.getItem("cp_categories")]);
    await page.evaluate(() => localStorage.setItem("cp_categories", "[]"));
    if (kept[0] !== "newmarket") return `own town became ${kept[0]}`;
    if (kept[1] !== JSON.stringify(["Canada"])) return `filters saved as ${kept[1]}`;
  });

  await check("every town's page is in the sitemap, and names its own town", async () => {
    const xml = await (await page.request.get(BASE + "/sitemap.xml")).text();
    const n = (xml.match(/<loc>https:\/\/debrief\.to\/[a-z0-9-]+<\/loc>/g) || []).length;
    if (n < 400) return `only ${n} town pages listed`;
    const html = await (await page.request.get(BASE + "/greater-napanee")).text();
    if (!html.includes("<title>Greater Napanee news — Debrief.TO</title>")) return "Greater Napanee's page has another title";
    if (!html.includes('href="https://debrief.to/greater-napanee"')) return "Greater Napanee's page has another canonical address";
  });

  await check("each town's page has its own share picture, and the front page the site's", async () => {
    const tag = (html, prop) => html.match(new RegExp(`<meta (?:property|name)="${prop}" content="([^"]+)"`))?.[1] || "";
    const town = await (await page.request.get(BASE + "/kingston")).text();
    const og = tag(town, "og:image"), x = tag(town, "twitter:image");
    if (!og.includes("/kingston/opengraph-image")) return `Kingston's picture is ${og}`;
    if (!x.includes("/kingston/twitter-image")) return `Kingston's picture for X is ${x}`;
    const img = await page.request.get(BASE + new URL(og).pathname);
    if (img.status() !== 200 || !/image\/png/.test(img.headers()["content-type"] || "")) return `the picture answered ${img.status()} ${img.headers()["content-type"]}`;
    const front = await (await page.request.get(BASE + "/")).text();
    if (!tag(front, "og:image").endsWith("/icons/og-image.png")) return "the front page lost the site's picture";
  });

  await check("a town whose tab falls back to its region stays selected", async () => {
    await page.evaluate(() => {
      localStorage.setItem("cp_town", "east-gwillimbury");
      localStorage.setItem("cp_townAsked", "1");
      localStorage.setItem("cp_categories", JSON.stringify(["East Gwillimbury"]));
      localStorage.setItem("cp_timeFilter", "This Week");
    });
    await page.goto(BASE + "/", { waitUntil: "load" });
    const chip = page.getByRole("button", { name: /York Region/, pressed: true });
    await chip.first().waitFor({ timeout: 15000 });
    await page.locator(storySel).first().waitFor({ timeout: 15000 });
    // Only the region's local stories, not the whole feed
    for (const name of ["CBC Toronto", "Toronto Star", "National Observer"]) {
      if (await page.getByText(name, { exact: true }).count()) return `${name} is showing, so the whole feed is`;
    }
    if (!(await page.getByText("Newmarket Today", { exact: true }).count())) return "the region's newsroom isn't showing";
    await page.evaluate(() => { localStorage.setItem("cp_town", "newmarket"); localStorage.setItem("cp_categories", "[]"); });
  });

  await check("a town whose newsroom is on a break shows its last stories, and says so", async () => {
    for (const time of ["This Week", "Today"]) {
      await page.evaluate((t) => {
        localStorage.setItem("cp_town", "minden-hills");
        localStorage.setItem("cp_townAsked", "1");
        localStorage.setItem("cp_categories", JSON.stringify(["Minden Hills"]));
        localStorage.setItem("cp_timeFilter", t);
      }, time);
      await page.goto(BASE + "/", { waitUntil: "load" });
      await page.getByText(/Nothing new in the last (7 days|24 hours)\. Here are the most recent articles instead/).waitFor({ timeout: 15000 });
      const names = await page.getByText("The Highlander", { exact: true }).count();
      if (names < 6) return `${time}: ${names} of The Highlander's stories, expected its last 6`;
      if (await page.getByText("CBC Toronto", { exact: true }).count()) return `${time}: another newsroom is showing on the town's tab`;
      // Unselecting the tab brings the news of the week back, without them
      await page.getByRole("button", { name: /Minden Hills/, pressed: true }).first().click();
      await page.getByText("CBC Toronto", { exact: true }).first().waitFor({ timeout: 15000 });
      if (await page.getByText("The Highlander", { exact: true }).count()) return `${time}: two-week-old stories among this week's`;
    }
    // Its own page, as the server draws it, before any script runs
    const html = await (await page.request.get(BASE + "/minden-hills")).text();
    if (!html.includes("Nothing new")) return "the page the server draws doesn't say there's nothing new";
    await page.evaluate(() => { localStorage.setItem("cp_town", "newmarket"); localStorage.setItem("cp_categories", "[]"); localStorage.setItem("cp_timeFilter", "This Week"); });
  });

  // Runs a check from a blank first visit, then puts the reader's saved
  // settings back for the checks that follow
  const asNewReader = async (fn) => {
    const before = await page.evaluate(() => JSON.stringify({ ...localStorage }));
    try {
      await page.evaluate(() => localStorage.clear());
      return await fn();
    } finally {
      await page.evaluate((s) => { localStorage.clear(); for (const [k, v] of Object.entries(JSON.parse(s))) localStorage.setItem(k, v); }, before);
    }
  };

  await check("until the full list arrives, another view shows placeholders rather than a few stories", () => asNewReader(async () => {
    // The page arrives with its first 30 stories; the full list is held back
    // here, as on a slow connection
    const slow = async (route) => { await sleep(3000); return route.fallback(); };
    await page.route(/\/api\/feed/, slow);
    try {
      await page.goto(BASE + "/", { waitUntil: "load" });
      await picker.waitFor({ state: "visible", timeout: 15000 });
      await page.getByLabel("Search for your town").fill("newm");
      await picker.getByRole("button", { name: /^Newmarket/ }).first().click();
      await picker.waitFor({ state: "hidden", timeout: 5000 });
      // Newmarket's tab is on now, which isn't the view the page was drawn with
      const early = await page.locator(storySel).count();
      if (early) return `${early} stories shown before the full list arrived`;
      await page.locator(storySel).first().waitFor({ timeout: 15000 });
      const n = await page.locator(storySel).count();
      if (n < 10) return `only ${n} stories once it arrived`;
    } finally {
      await page.unroute(/\/api\/feed/, slow);
    }
  }));

  await check("a Toronto reader finds Toronto in the picker, by a borough's name too, and gets the Toronto tab", () => asNewReader(async () => {
    await page.evaluate(() => localStorage.setItem("cp_showSources", "true"));
    await page.goto(BASE + "/", { waitUntil: "load" });
    await picker.waitFor({ state: "visible", timeout: 15000 });
    const search = page.getByLabel("Search for your town");
    const rows = picker.locator("button.town-row");
    // Each search's own answer, waited for: the list redraws after typing.
    // An old borough's name says it is part of Toronto.
    // (textContent, not innerText: rows not yet laid out read as empty)
    for (const [q, shows] of [["Toronto", /^1 match$/], ["North York", "includes North York"], ["Scarborough", "includes Scarborough"]]) {
      await search.fill(q);
      await picker.getByText(shows).first().waitFor({ timeout: 5000 });
      const found = await rows.allTextContents();
      if (found.length !== 1 || !found[0].startsWith("Toronto")) return `"${q}" found ${found.length ? found.join(", ").slice(0, 120) : "nothing"}`;
    }
    // A town comes up by its own name, not under others in a region named for it
    await search.fill("ottawa");
    await picker.getByText(/^1 match$/).waitFor({ timeout: 5000 });
    if (!(await rows.first().textContent()).startsWith("Ottawa")) return `"ottawa" found ${(await rows.allTextContents()).join(", ").slice(0, 120)}`;
    await search.fill("Peel");
    await picker.getByText("No town has that name").waitFor({ timeout: 5000 });
    if (!(await rows.first().textContent()).startsWith("Brampton")) return `"Peel" found ${(await rows.allTextContents()).join(", ").slice(0, 120)}`;
    await search.fill("Scarborough");
    await picker.getByText("includes Scarborough").waitFor({ timeout: 5000 });
    await rows.first().click();
    await picker.waitFor({ state: "hidden", timeout: 5000 });
    await page.getByRole("button", { name: "Change your town, currently Toronto" }).waitFor({ timeout: 10000 });
    if (!(await page.locator('button[aria-pressed="true"]', { hasText: "Toronto" }).count())) return "the Toronto tab isn't selected";
    if (await page.getByRole("button", { name: "Set your town" }).count()) return "it still asks for a town";
    await page.locator(".council-box", { hasText: "Toronto council" }).first().waitFor({ timeout: 10000 });
    const boxes = await page.locator(".council-box").count();
    if (boxes !== 1) return `${boxes} council boxes, expected Toronto's alone`;
    const saved = await page.evaluate(() => [localStorage.getItem("cp_town"), localStorage.getItem("cp_categories")]);
    if (saved[0] !== "toronto" || saved[1] !== JSON.stringify(["Toronto"])) return `saved as ${saved.join(" ")}`;
  }));

  await check("a community's name finds its town, and choosing it sets that town", () => asNewReader(async () => {
    await page.evaluate(() => localStorage.setItem("cp_showSources", "true"));
    await page.goto(BASE + "/", { waitUntil: "load" });
    await picker.waitFor({ state: "visible", timeout: 15000 });
    const search = page.getByLabel("Search for your town");
    const rows = picker.locator("button.town-row");
    for (const [q, count, first, also] of [
      ["Kanata", "1 match", "Ottawa (includes Kanata)"],
      ["bowmanville", "1 match", "Clarington (includes Bowmanville)"],
      ["Ravenswood", "1 match", "Lambton Shores (includes Ravenswood)"],
      ["Hamilton", "2 matches", "Hamilton", "Hamilton Township"],
      ["Bancroft", "4 matches", "Bancroft", "Hastings Highlands (near Bancroft)"],
      ["St. Catherines", "Nothing is spelled that way. Closest \u2014 1", "St. Catharines"],
      ["Thornhill", "2 matches", "Markham (includes part of Thornhill)"],
      ["Durham", "1 match, and 8 towns in the region of that name", "West Grey (includes Durham)"],
      ["Little Current", "1 match", "Northeastern Manitoulin and the Islands (includes Little Current)"],
      ["Holland Landing", "1 match", "East Gwillimbury (includes Holland Landing)"],
    ]) {
      await search.fill(q);
      await rows.filter({ hasText: first }).first().waitFor({ timeout: 5000 });
      const top = await rows.first().textContent();
      if (!top.startsWith(first)) return `"${q}" puts ${top} first`;
      if (!(await picker.getByText(count, { exact: true }).count())) return `"${q}" doesn't say "${count}"`;
      if (also && !(await rows.filter({ hasText: also }).count())) return `"${q}" doesn't list ${also}`;
    }
    await rows.first().click();
    await picker.waitFor({ state: "hidden", timeout: 5000 });
    // (East Gwillimbury's tab is named "York Region" while its own newsroom has nothing this week: see seed.mjs)
    await page.getByRole("button", { name: /^Change your town, currently (East Gwillimbury|York Region)$/ }).waitFor({ timeout: 10000 });
    const saved = await page.evaluate(() => localStorage.getItem("cp_town"));
    if (saved !== "east-gwillimbury") return `saved as ${saved}`;
  }));

  await check("the list of communities and hamlets loads with the town search, not with every page", () => asNewReader(async () => {
    const holds = () => page.evaluate(async () => {
      const files = [...new Set([...performance.getEntriesByType("resource").map((r) => r.name), ...[...document.scripts].map((x) => x.src)])]
        .filter((u) => u.startsWith(`${location.origin}/_next/`) && /\.js(?:$|\?)/.test(u));   // the site's own, not analytics
      const text = await Promise.all(files.map((u) => fetch(u).then((r) => r.text())));
      return { files: files.length, with: text.filter((t) => t.includes("Punkeydoodles")).length };
    });
    await page.evaluate(() => { localStorage.setItem("cp_town", "newmarket"); localStorage.setItem("cp_townAsked", "1"); localStorage.setItem("cp_showSources", "true"); });
    await page.goto(BASE + "/", { waitUntil: "networkidle" });
    const before = await holds();
    if (!before.files) return "found no scripts to look in";
    if (before.with) return "a page without the town search loaded the list";
    await page.getByRole("button", { name: /^Change your town/ }).click();
    await picker.waitFor({ state: "visible", timeout: 5000 });
    await page.getByLabel("Search for your town").fill("Punkeydoodles Corners");
    await picker.getByText("part of Punkeydoodles Corners").first().waitFor({ timeout: 5000 });
    if (!(await holds()).with) return "the town search didn't load the list from a file of its own";
  }));

  await check("debrief.to/toronto opens on the Toronto tab, under its own title", () => asNewReader(async () => {
    // A reader whose own town is Newmarket
    await page.evaluate(() => { localStorage.setItem("cp_town", "newmarket"); localStorage.setItem("cp_townAsked", "1"); localStorage.setItem("cp_categories", "[]"); });
    await page.goto(BASE + "/toronto", { waitUntil: "load" });
    await page.getByRole("heading", { name: "Toronto news" }).waitFor({ timeout: 15000 });
    if ((await page.title()) !== "Toronto news — Debrief.TO") return `title is "${await page.title()}"`;
    await page.locator(storySel).first().waitFor({ timeout: 15000 });
    if (!/· Toronto\b/.test(await page.locator("main").innerText())) return "the Toronto tab isn't selected";
    if (await page.getByText("Newmarket Today", { exact: true }).count()) return "Newmarket's stories are showing";
    const kept = await page.evaluate(() => [localStorage.getItem("cp_town"), localStorage.getItem("cp_categories")]);
    if (kept[0] !== "newmarket" || kept[1] !== "[]") return `the reader's own settings became ${kept.join(" ")}`;
    const html = await (await page.request.get(BASE + "/toronto")).text();
    if (!html.includes('href="https://debrief.to/toronto"')) return "the page has another canonical address";
    if (!/CBC Toronto/.test(html.match(/<meta name="description" content="([^"]*)"/)?.[1] || "")) return "the description doesn't name Toronto's newsrooms";
  }));

  /* Sharing: the page is given a share menu that records what it was asked
     to share, so the links can be checked and opened */
  const recordShares = () => page.addInitScript(() => {
    navigator.share = async (d) => { window.__shared = d; };
  });
  const lastShared = () => page.evaluate(() => window.__shared);

  await check("sharing a story gives a Debrief.TO link that opens with the story pinned, once", () => asNewReader(async () => {
    await recordShares();
    await page.evaluate(() => { localStorage.setItem("cp_town", "newmarket"); localStorage.setItem("cp_townAsked", "1"); });
    await page.goto(BASE + "/", { waitUntil: "load" });
    const button = page.locator("button.share-story").first();
    await button.waitFor({ timeout: 15000 });
    const title = (await button.getAttribute("aria-label")).replace(/^Share "/, "").replace(/"$/, "");
    await button.click();
    const shared = await lastShared();
    if (!shared?.url?.startsWith(`${BASE}/newmarket?story=`)) return `shared ${shared?.url}`;
    if (shared.title !== title) return `shared the title "${shared.title}"`;
    // Opened by someone whose own town is Aurora
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("cp_town", "aurora"); localStorage.setItem("cp_townAsked", "1"); localStorage.setItem("cp_categories", JSON.stringify(["Aurora"])); });
    await page.goto(shared.url, { waitUntil: "load" });
    const pinned = page.locator("section.shared-story");
    await pinned.waitFor({ timeout: 15000 });
    if (!(await pinned.innerText()).includes(title)) return "a different story is pinned";
    await page.locator(storySel).first().waitFor({ timeout: 15000 });
    const copies = await page.locator("main h3", { hasText: title }).count();
    if (copies !== 1) return `the story shows ${copies} times`;
    const own = await page.evaluate(() => [localStorage.getItem("cp_town"), localStorage.getItem("cp_categories")]);
    if (own[0] !== "aurora" || own[1] !== JSON.stringify(["Aurora"])) return `the reader's own settings became ${own.join(" ")}`;
    await pinned.getByRole("button", { name: "Close" }).click();
    if (await pinned.count()) return "Close didn't close it";
    if (page.url().includes("story=")) return "the story stayed in the address";
  }));

  await check("sharing a page keeps its tabs, and opening it doesn't change the reader's own", () => asNewReader(async () => {
    await recordShares();
    await page.evaluate(() => { localStorage.setItem("cp_town", "newmarket"); localStorage.setItem("cp_townAsked", "1"); localStorage.setItem("cp_categories", JSON.stringify(["Newmarket", "Urbanism & Transit"])); });
    await page.goto(BASE + "/", { waitUntil: "load" });
    await page.locator("button.share-view").click({ timeout: 15000 });
    const shared = await lastShared();
    if (shared?.url !== `${BASE}/newmarket?show=Urbanism%20%26%20Transit`) return `shared ${shared?.url}`;
    await page.evaluate(() => { localStorage.clear(); localStorage.setItem("cp_town", "aurora"); localStorage.setItem("cp_townAsked", "1"); });
    await page.goto(shared.url, { waitUntil: "load" });
    await page.locator(storySel).first().waitFor({ timeout: 15000 });
    if (!/· Newmarket, Urbanism & Transit/.test(await page.locator("main").innerText())) return "the tabs didn't come with the link";
    const own = await page.evaluate(() => [localStorage.getItem("cp_town"), localStorage.getItem("cp_categories")]);
    if (own[0] !== "aurora" || (own[1] && own[1] !== "[]")) return `the reader's own settings became ${own.join(" ")}`;
  }));

  await check("a shared story that has left the archive opens the town's page with a note", () => asNewReader(async () => {
    await page.goto(BASE + "/newmarket?story=zzzzzzzzzz", { waitUntil: "load" });
    await page.locator(".shared-gone").waitFor({ timeout: 20000 });
    if (!(await page.locator(storySel).count())) return "no stories under the note";
  }));

  await check("a place and a topic narrow the feed; two places widen it", async () => {
    const cards = () => page.locator(storySel).evaluateAll((els) => els.map((b) => {
      let el = b; while (el && !(el.style && el.style.borderRadius === "14px")) el = el.parentElement;
      return (el || b).innerText;
    }));
    const open = async (cats) => {
      await page.evaluate((c) => { localStorage.setItem("cp_town", "newmarket"); localStorage.setItem("cp_categories", JSON.stringify(c)); localStorage.setItem("cp_timeFilter", "This Month"); }, cats);
      await page.goto(BASE + "/", { waitUntil: "load" });
      await page.waitForTimeout(1500);
    };
    // Newmarket + Urbanism & Transit: only Newmarket's transit stories
    await open(["Newmarket", "Urbanism & Transit"]);
    const both = await cards();
    if (!both.length) return "no Newmarket transit stories";
    const off = both.find((t) => !t.includes("Urbanism & Transit") || !/NEWMARKET TODAY|Newmarket Today/i.test(t));
    if (off) return `a story outside Newmarket transit: ${off.slice(0, 80)}`;
    // Toronto + Canada: stories from either
    await open(["Toronto", "Canada"]);
    const either = (await cards()).join("\n");
    if (!/CBC Toronto/i.test(either) || !/National Observer/i.test(either)) return "two places didn't widen to both";
    // A combination with nothing: the way out shows the town's stories
    await open(["Newmarket", "Investigative"]);
    if ((await cards()).length) return "expected no Newmarket investigative stories in the test data";
    await page.getByRole("button", { name: "Show all Newmarket stories" }).click();
    await page.locator(storySel).first().waitFor({ timeout: 5000 });
    const pressed = (await page.locator('button[aria-pressed="true"]').allInnerTexts()).join(" ");
    if (!/Newmarket/.test(pressed) || /Investigative/.test(pressed)) return `filters after the way out: ${pressed}`;
    await page.evaluate(() => localStorage.setItem("cp_categories", "[]"));
  });

  await check("the newest Editor's Pick shows once in the feed in its first week, and Hide keeps it hidden", async () => {
    const pick = featuredPick();
    await page.evaluate(() => { localStorage.setItem("cp_town", "newmarket"); localStorage.setItem("cp_categories", "[]"); localStorage.removeItem("cp_pickHidden"); });
    await page.goto(BASE + "/", { waitUntil: "load" });
    await page.locator(storySel).first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(500);
    const card = page.locator("section.pick-feature");
    // Which pick is new depends on the day the checks run
    if (!pick) return (await card.count()) ? "a pick is featured though none was added in the last week" : null;
    await card.waitFor({ timeout: 5000 });
    const copies = await page.locator(`main a[href="${pick.url}"]`).count();
    if (copies !== 1) return `the pick's story is linked ${copies} times`;
    // Outside photos are blocked here, so the pick's photo fails to load: the
    // card should then go without it, not show the browser's broken picture
    if (pick.image) {
      await card.scrollIntoViewIfNeeded();
      const settled = await page.waitForFunction(() => {
        const img = document.querySelector("section.pick-feature img");
        return !img || (img.complete && img.naturalWidth > 0);
      }, null, { timeout: 5000 }).then(() => true, () => false);
      if (!settled) return "the pick's photo didn't load and its broken picture still shows";
      if (!(await card.locator("h3").count())) return "the card lost its headline when the photo failed";
    }
    await card.getByRole("button", { name: /^Hide this/ }).click();
    await page.reload({ waitUntil: "load" });
    await page.locator(storySel).first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(500);
    const after = await card.count();
    await page.evaluate(() => localStorage.removeItem("cp_pickHidden"));
    if (after) return "still shown after Hide and a reload";
  });

  await check("a picture that doesn't load leaves its card without one", async () => {
    const refuse = (route) => route.abort();
    await page.route("https://images.test/**", refuse);
    try {
      await page.goto(BASE + "/newmarket", { waitUntil: "load" });
      await page.locator(storySel).first().waitFor({ timeout: 15000 });
      await page.waitForTimeout(500);
      const seen = await page.evaluate(() => {
        const failed = [...document.querySelectorAll('main img[src*="images.test"]')].filter((i) => i.complete && !i.naturalWidth);
        return { failed: failed.length, showing: failed.filter((i) => getComputedStyle(i).visibility !== "hidden").length };
      });
      if (!seen.failed) return "no picture failed, so this checked nothing";
      if (seen.showing) return `${seen.showing} of ${seen.failed} broken pictures still show`;
    } finally { await page.unroute("https://images.test/**", refuse); }
    // And with the pictures back, they show
    await page.goto(BASE + "/newmarket", { waitUntil: "load" });
    await page.locator(storySel).first().waitFor({ timeout: 15000 });
    await page.waitForTimeout(500);
    if (!(await page.evaluate(() => [...document.querySelectorAll('main img[src*="images.test"]')].some((i) => i.naturalWidth && getComputedStyle(i).visibility === "visible")))) return "pictures that load don't show";
  });

  await check("the front page and a town's page arrive with their first headlines in them", async () => {
    // As a search engine or a phone reads them, before any script runs
    const front = await (await page.request.get(BASE + "/")).text();
    const town = await (await page.request.get(BASE + "/newmarket")).text();
    if (!front.includes("Newmarket approves new bike lanes on Davis Drive")) return "the front page has no headlines in it";
    if (!town.includes("Newmarket approves new bike lanes on Davis Drive")) return "Newmarket's page has no headlines in it";
    // A town with no stories in the test data still arrives, with placeholders
    const empty = await page.request.get(BASE + "/kingston");
    if (empty.status() !== 200) return `Kingston's page answered ${empty.status()}`;
  });

  await check("a returning reader whose own view differs never sees the drawn stories first", async () => {
    // Storage is set from a page where the site isn't running (robots.txt),
    // so the page before can't save its own settings over it as it starts
    const setStore = async (st) => {
      await page.goto(BASE + "/robots.txt");
      await page.evaluate((x) => { localStorage.clear(); for (const [k, v] of Object.entries(x)) localStorage.setItem(k, v); }, st);
    };
    const marked = async (path, store) => {
      await setStore(store);
      await page.goto(BASE + path, { waitUntil: "load" });
      return page.evaluate(() => document.documentElement.hasAttribute("data-own-view"));
    };
    const before = await page.evaluate(() => JSON.stringify({ ...localStorage }));
    try {
      const own = { cp_town: "aurora", cp_townAsked: "1" };
      if (!(await marked("/", own))) return "an Aurora reader on the front page isn't held back";
      if (!(await marked("/", { cp_town: "newmarket", cp_townAsked: "1", cp_timeFilter: "Today" }))) return "a reader on Today isn't held back";
      if (!(await marked("/", { cp_town: "newmarket", cp_townAsked: "1", cp_categories: JSON.stringify(["Environment"]) }))) return "a reader with a filter isn't held back";
      if (await marked("/", {})) return "a first-time visitor is held back";
      if (await marked("/", { cp_town: "newmarket", cp_townAsked: "1", cp_timeFilter: "This Week", cp_categories: "[]" })) return "a Newmarket reader with no filters is held back";
      if (await marked("/kingston", own)) return "a visitor to another town's page is held back";
      // Held back only until the page is ready: their own stories then show
      await marked("/", own);
      await page.locator(storySel).first().waitFor({ timeout: 15000 });
      if (!(await page.locator("main.feed-main").isVisible())) return "the feed stayed hidden";
    } finally {
      await setStore(JSON.parse(before));
    }
  });

  await check("a first visit opens on This Week", async () => {
    await page.evaluate(() => localStorage.removeItem("cp_timeFilter"));
    const asked = page.waitForRequest((r) => r.url().includes("/api/feed?") && r.url().includes("range=week"), { timeout: 15000 });
    await page.goto(BASE + "/newmarket", { waitUntil: "load" });
    await asked;
  });

  await check("stories come 24 at a time, and the footer can be reached", async () => {
    await page.evaluate(() => { localStorage.setItem("cp_categories", "[]"); localStorage.setItem("cp_timeFilter", "This Month"); });
    await page.goto(BASE + "/", { waitUntil: "load" });
    await page.locator(storySel).first().waitFor({ timeout: 15000 });
    const count = () => page.locator(storySel).count();
    if ((await count()) !== 24) return `${await count()} stories at first`;
    // Scrolling to the bottom doesn't load more by itself
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(800);
    if ((await count()) !== 24) return `${await count()} after scrolling to the bottom`;
    if (!(await page.locator("footer").isVisible())) return "footer not reachable";
    const more = page.getByRole("button", { name: /^Show \d+ more stories$/ });
    await more.click();
    await page.waitForTimeout(300);
    if ((await count()) !== 48) return `${await count()} after Show more`;
  });

  await check("the Privacy page opens from the footer, and Feedback goes to GitHub", async () => {
    await page.goto(BASE + "/", { waitUntil: "load" });
    const privacy = page.locator("footer").getByRole("link", { name: "Privacy" });
    await privacy.waitFor({ timeout: 10000 });
    const feedback = page.locator("footer").getByRole("link", { name: /Feedback/ });
    if (!/^https:\/\/github\.com\/raj-bw\/debrief-to\/issues/.test(await feedback.getAttribute("href"))) return `feedback goes to ${await feedback.getAttribute("href")}`;
    if ((await feedback.getAttribute("target")) !== "_blank") return "feedback doesn't open in a new tab";
    await privacy.click();
    await page.getByRole("heading", { name: "Privacy", level: 1 }).waitFor({ timeout: 10000 });
    if (!/^Privacy/.test(await page.title())) return `title "${await page.title()}"`;
    for (const h of ["What we collect", "Cookies", "Third parties", "Contact"]) {
      if (!(await page.getByRole("heading", { name: h }).count())) return `no "${h}" section`;
    }
    const xml = await (await page.request.get(BASE + "/sitemap.xml")).text();
    if (!xml.includes("<loc>https://debrief.to/privacy</loc>")) return "not in the sitemap";
  });

  await check("a missing page answers 404 with a way back", async () => {
    const res = await page.goto(BASE + "/no-such-page", { waitUntil: "load" });
    if (res.status() !== 404) return `status ${res.status()}`;
    await page.getByRole("link", { name: /Go to the news/ }).waitFor({ timeout: 5000 });
  });

  await check("the app manifest is valid JSON", async () => {
    const res = await page.request.get(BASE + "/web-app-manifest");
    const m = await res.json();
    if (!m.name || !m.icons?.length) return "manifest without a name or icons";
  });

  await check("no JavaScript errors", async () => (jsErrors.length ? jsErrors.slice(0, 3).join(" | ") : null));
  await check("no console errors", async () => (consoleErrors.length ? consoleErrors.slice(0, 3).join(" | ") : null));
  await check("no failed requests to the site", async () => (badResponses.length ? badResponses.slice(0, 3).join(" | ") : null));
  await browser.close();
}

await run({ name: "phone", width: 390, height: 844, phone: true });
await run({ name: "computer", width: 1366, height: 900, phone: false });
console.log(failures.length ? `\n${failures.length} failed:\n${failures.join("\n")}` : "\nAll browser checks passed.");
process.exit(failures.length ? 1 : 0);
