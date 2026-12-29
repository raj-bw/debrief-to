"use client";
import React, { useState, useEffect, useCallback, useRef, useMemo, startTransition } from "react";
import { useRouter } from "next/navigation";
import { pickerOptions, searchTowns, DEFAULT_TOWN, resolveTown, homeTab, localNewsrooms } from "./lib/towns";
import { cardImage } from "./lib/pictures";
import { REGION_ORDER, NEWSROOM_REGION, HOMEPAGE_OVERRIDE } from "./lib/regions";
import { currentPicks, pastPicks, featuredPick, PICKS_LABEL, PICKS_DAYS } from "./lib/picks";
import { councilPortal } from "./lib/councils";
import { TORONTO_PORTAL } from "./lib/toronto-council";
import { FEEDBACK_URL } from "./lib/links";
import { storyId, viewPath, storyPath, shownTabs, STORY_ID } from "./lib/share";
import { clearSavedFilters, HOME_TIME } from "./lib/saved-filters";
import { HOME_PER_DAY, TORONTO_PER_DAY, PER_SOURCE_PER_DAY, PER_SOURCE_PER_DAY_IN_TAB, BLOTTER_PER_DAY } from "./lib/feed-caps";

/* The newsrooms Debrief.TO carries. This list is the credit roll on the About
   page — it is no longer what drives the filters, because categories now
   belong to individual articles rather than to whole publications. */
/* `funding` is the newsroom's funding MODEL, not a judgment of it:
     reader     — runs on memberships, donations or subscriptions rather than
                  an owner. Includes registered non-profits and charities.
     public     — funded by government (in practice, the CBC).
     commercial — privately owned and advertising- or subscriber-funded.
     private    — a non-profit paid for by one private donor (Be Giant: the
                  Weston family). `note` says who, beside its name.
   Kept coarse on purpose. Anything finer than this we could not state
   accurately for fifteen organisations, and each one publishes its own
   funding on its own site — which is where the links go. */
const PUBLISHERS = [
  { name: "CBC Toronto", color: "#E03C31", url: "https://www.cbc.ca/news/canada/toronto", place: "Toronto", funding: "public", owner: "CBC/Radio-Canada" },
  { name: "TorontoToday", color: "#0F7B6C", url: "https://www.torontotoday.ca", place: "Toronto", funding: "commercial", owner: "Village Media" },
  { name: "The Green Line", color: "#4C8C2B", url: "https://thegreenline.to", place: "Toronto", funding: "reader" },
  { name: "thelocal.to", color: "#3A9B7A", url: "https://thelocal.to", place: "Toronto", funding: "reader" },
  { name: "Spacing Toronto", color: "#0F2E4A", url: "https://spacing.ca/toronto", place: "Toronto", funding: "commercial" },
  { name: "Toronto Star", color: "#003DA5", url: "https://www.thestar.com", place: "Toronto", paywall: true, funding: "commercial", owner: "Torstar, owned by NordStar Capital" },
  { name: "The Trillium", color: "#7B2D8E", url: "https://www.thetrillium.ca", place: "Ontario", paywall: true, funding: "commercial", owner: "Village Media" },
  { name: "The Narwhal", color: "#2D6A4F", url: "https://thenarwhal.ca", place: "Ontario", funding: "reader", nonprofit: true },
  { name: "National Observer", color: "#0B7285", url: "https://www.nationalobserver.com", place: "Canada", funding: "reader" },
  { name: "The Breach", color: "#1565C0", url: "https://breachmedia.ca", place: "Canada", funding: "reader" },
  { name: "IJF", color: "#8B5E00", url: "https://theijf.org", place: "Canada", funding: "reader", nonprofit: true },
  { name: "Ricochet", color: "#B3261E", url: "https://ricochet.media", place: "Canada", funding: "reader" },
  { name: "The Maple", color: "#A8324A", url: "https://www.readthemaple.com", place: "Canada", funding: "reader" },
  { name: "The Walrus", color: "#D4872C", url: "https://thewalrus.ca", place: "Canada", funding: "reader", nonprofit: true },
  { name: "Be Giant", color: "#9C2F6B", url: "https://www.begiant.ca", place: "Canada", funding: "private", owner: "Weston family (Wittington Investments)", note: "non-profit, funded by the Weston family" },
  { name: "APTN News", color: "#8A3B12", url: "https://www.aptnnews.ca", place: "Canada", owner: "Aboriginal Peoples Television Network", note: "non-profit broadcaster, funded mainly by TV subscriber fees" },
  { name: "Xtra", color: "#7A2E8E", url: "https://xtramagazine.com", place: "Canada", owner: "Pink Triangle Press", note: "non-profit, published by Pink Triangle Press" },
];

const FUNDING_LABEL = { reader: "Reader-funded", public: "Publicly funded", commercial: "Commercially owned", private: "Funded by one private donor" };

/* The short note after each newsroom's name on the About page: who owns or
   funds it. Facts we can check (ownership, funding model), never a judgment
   of politics or bias. A local newsroom whose owner we haven't confirmed gets
   no note rather than a guess. */
const OWNER_NOTE = {
  "CBC/Radio-Canada": "public broadcaster",
  "Metroland Media (Torstar)": "Metroland, part of Torstar",
  "Torstar (NordStar Capital)": "Torstar, owned by NordStar Capital",
};
function fundingNote(n) {
  if (n.note) return n.note;
  if (OWNER_NOTE[n.owner]) return OWNER_NOTE[n.owner];
  if (n.funding === "public") return "public broadcaster";
  if (n.owner) return n.owner;
  if (n.funding === "reader") return n.nonprofit ? "non-profit, reader-funded" : "reader-funded";
  if (n.funding === "commercial") return "independent, commercially owned";
  return null;
}

/* Two kinds of filter, shown as two rows in the Sources panel: WHERE the news
   is from, and WHAT it covers.

   These are separate axes, not alternatives. An article about a highway's
   environmental assessment is Toronto AND Environment, and selecting either
   one finds it. Selecting both still shows it once — the feed is deduplicated
   by link long before it reaches the page.

   The first place is whatever the reader's local tab is called: their town if
   it has a publisher of its own, otherwise the region that covers it. */
function buildCategories(homeLabel, torontoIsHome = false) {
  return [
    // No newsroom covers this town yet? Then there is no local tab. A tab that
    // is always empty is worse than no tab, and the picker has already said so.
    ...(homeLabel ? [{ label: homeLabel, icon: "\u{1F4CD}", group: "place", kind: "place", color: "#1A73E8", home: true }] : []),
    // A Toronto reader's local tab is this one, so it carries the Change button
    { label: "Toronto", icon: "\u{1F3D9}", group: "place", kind: "place", color: "#0F7B6C", ...(torontoIsHome ? { home: true } : {}) },
    { label: "Ontario", icon: "\u{1F341}", group: "place", kind: "place", color: "#7B2D8E" },
    // Canada-wide reporting: The Maple, The Breach, IJF and the rest. Before
    // this chip existed their stories showed only with no filters on, which
    // anyone with a hometown chip selected never saw.
    { label: "Canada", icon: "\u{1F1E8}\u{1F1E6}", group: "place", kind: "place", color: "#A8324A" },
    { label: "Environment", icon: "\u{1F33F}", group: "topic", kind: "topic", color: "#2D6A4F" },
    { label: "Investigative", icon: "\u{1F50D}", group: "topic", kind: "topic", color: "#8B5E00" },
    { label: "National Politics", icon: "\u{1F3DB}", group: "topic", kind: "topic", color: "#B3261E" },
    { label: "Urbanism & Transit", icon: "\u{1F687}", group: "topic", kind: "topic", color: "#0F2E4A" },
  ];
}

const TIME_OPTIONS = ["Today", "This Week", "This Month"];
// What each view asks the server for. The server reaches into the archive for
// anything longer than a day.
const RANGE_FOR = { "Today": "today", "This Week": "week", "This Month": "month" };
const RANGE_ORDER = ["today", "week", "month"];   // each holds the one before it

// Helper: get a visible tint for category pill backgrounds
// Dark source colours like #0F2E4A need stronger opacity to show up
// Brand colours like Spacing's navy are too dark to read on a dark background,
// so in dark mode we mix the colour with white until it's legible.
function lightenForDark(hexColor, amount = 0.55) {
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);
  const mix = (c) => Math.round(c + (255 - c) * amount);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

function getCatTint(hexColor, opacity) {
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${opacity})`;
}

/* Text set in a newsroom's or a tab's own colour, on a white card or on that
   colour's own pale tint (getCatTint), in light mode. Most of these colours
   are dark enough to read; a few brand oranges and greens are not, at the
   small sizes they're used at. Those are darkened just enough to reach the
   4.5:1 contrast that WCAG AA asks of small text, keeping their hue. */
function readableInk(hexColor, tint = 0) {
  if (!/^#[0-9a-f]{6}$/i.test(hexColor || "")) return hexColor;
  const rgb = [1, 3, 5].map((i) => parseInt(hexColor.slice(i, i + 2), 16));
  const lum = (c) => {
    const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const bg = lum(rgb.map((v) => v * tint + 255 * (1 - tint)));
  for (let k = 1; k > 0.3; k -= 0.04) {
    const ink = rgb.map((v) => Math.round(v * k));
    if ((bg + 0.05) / (lum(ink) + 0.05) >= 4.6) return `rgb(${ink.join(", ")})`;
  }
  return "#1A1A1A";
}

/* `now` is passed in where the page's first frame must match the page the
   server drew (see renderNow in Home); everywhere else it's the clock. */
function timeAgo(dateString, now = Date.now()) {
  const date = new Date(dateString);
  const seconds = Math.floor((now - date) / 1000);
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return date.toLocaleDateString("en-CA", { month: "short", day: "numeric", timeZone: "America/Toronto" });
}

function filterByTime(articles, timeFilter, now = Date.now()) {
  // Rolling windows (not calendar boundaries) so the feed is never empty just
  // because it's early in a new day/week/month. "This Month" is the last 31 days.
  const DAY = 24 * 60 * 60 * 1000;
  const cutoff =
    timeFilter === "Today" ? now - DAY :
    timeFilter === "This Week" ? now - 7 * DAY :
    now - 31 * DAY;
  return articles.filter((a) => new Date(a.pubDate).getTime() >= cutoff);
}

function formatDateHeading(dateStr) {
  const d = new Date(dateStr);
  const today = new Date();
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-CA", { weekday: "long", month: "long", day: "numeric" });
}

function groupByDate(articles) {
  const groups = {};
  articles.forEach((a) => {
    const key = new Date(a.pubDate).toDateString();
    if (!groups[key]) groups[key] = [];
    groups[key].push(a);
  });
  return Object.entries(groups)
    .sort(([a], [b]) => new Date(b) - new Date(a))
    .map(([dateKey, arts]) => ({ label: formatDateHeading(dateKey), articles: arts }));
}

/* ---- Header pieces ----
   One header for the feed, Editor's Picks, Saved and About (see <header> in
   Home): nothing in it moves or changes size from one to the next, and all of
   it works on each. On December 28, 2026 Saved and About still had their own,
   with a smaller logo and no second row, and the page jumped. ---- */

/* When the council calendar was read, in Toronto time: "Checked 11:42 p.m.",
   or "Checked Thu 11:42 p.m." if that was on an earlier day. */
function checkedNote(iso) {
  const at = new Date(iso);
  if (!Number.isFinite(at.getTime())) return "Checked recently.";
  const tz = { timeZone: "America/Toronto" };
  const sameDay = at.toLocaleDateString("en-CA", tz) === new Date().toLocaleDateString("en-CA", tz);
  const when = at.toLocaleString("en-CA", { ...tz, ...(sameDay ? {} : { weekday: "short" }), hour: "numeric", minute: "2-digit" });
  return `Checked ${when}${when.endsWith(".") ? "" : "."}`;
}

// The logo: the page's heading, and the way back to the front page
function Wordmark({ dm, onClick }) {
  return (
    <h1 style={{ flex: "0 0 auto", display: "flex", margin: 0, fontSize: "inherit", fontWeight: "inherit" }}>
      <button onClick={onClick}
        style={{ display: "block", textAlign: "left", background: "none", border: "none", padding: 0, cursor: "pointer", font: "inherit", color: "inherit" }}>
        <span style={{ display: "block", fontFamily: "'Georgia', serif", fontSize: 28, fontWeight: 700, letterSpacing: "-0.5px", lineHeight: 1 }}>
          {/* The brand green is too dark to read on the dark header (2.6:1), so
              dark mode uses a lighter green from the same family (6.2:1). */}
          <span style={{ color: dm ? "#4CAF83" : "#2D6A4F" }}>Debrief</span>
          <span style={{ color: dm ? "#DEDAD4" : "#2C2C2C" }}>.TO</span>
        </span>
        <span style={{ display: "block", fontSize: 12, color: dm ? "#C8C4BE" : "#000", marginTop: 4, fontWeight: 400 }}>Local news, in one place</span>
        <span className="sr-only">. Home page</span>
      </button>
    </h1>
  );
}

// The three capsules. On the Saved and About pages the matching capsule is
// filled in and shows an x — clicking it takes you back to the feed. It keeps
// its size when filled (same weight, same count), so its neighbours stay put.
function NavCapsules({ dm, page, savedCount, onToggleDark, onGo }) {
  // All three share one size: a common minimum width, centred content. On the
  // narrowest phones the minimum eases off so the row still fits.
  const base = { display: "inline-flex", alignItems: "center", justifyContent: "center", minWidth: "min(96px, 27vw)", gap: 6, padding: "12px 14px", borderRadius: 20, fontSize: 13, fontWeight: 500, fontFamily: "inherit", cursor: "pointer", transition: "all 0.2s ease", whiteSpace: "nowrap" };
  const X = () => (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
  );
  const savedOpen = page === "bookmarks";
  const aboutOpen = page === "about";
  return (
    <div className="nav-capsules" style={{ display: "flex", alignItems: "center", gap: 10, margin: "0 auto", flexShrink: 0 }}>
      <button onClick={onToggleDark} style={{ ...base, background: dm ? "#2D6A4F" : "transparent", border: `1.5px solid ${dm ? "#2D6A4F" : "#DAD6D0"}`, color: dm ? "#FFF" : "#6B665F" }}>
        {dm ? (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>
        ) : (
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>
        )}
        <span className="nav-label">{dm ? "Light" : "Dark"}</span>
      </button>

      <button onClick={() => onGo(savedOpen ? "feed" : "bookmarks")} aria-pressed={savedOpen}
        aria-label={savedOpen ? `Saved ${savedCount || ""}, close and go back to the feed` : undefined}
        style={{ ...base, background: savedOpen ? "#C0354A" : "transparent", border: `1.5px solid ${savedOpen ? "#C0354A" : (dm ? "#4A2634" : "#E8D0D6")}`, color: savedOpen ? "#FFF" : (dm ? "#F2788C" : "#C0354A") }}>
        {savedOpen ? <X /> : <svg width="15" height="15" viewBox="0 0 24 24" fill="#E63956" stroke="#2B2D5B" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>}
        <span className="nav-label">Saved</span>{" "}
        {savedCount > 0 && (
          <span className="saved-count" style={{ fontSize: 12, fontWeight: 700, background: savedOpen ? "#FFF" : "#C0354A", color: savedOpen ? "#C0354A" : "#FFF", padding: "1px 6px", borderRadius: 9, lineHeight: "17px" }}>{savedCount}</span>
        )}
      </button>

      <button onClick={() => onGo(aboutOpen ? "feed" : "about")} aria-pressed={aboutOpen}
        aria-label={aboutOpen ? "Close About and go back to the feed" : "Open About"}
        style={{ ...base, background: aboutOpen ? "#2D6A4F" : "transparent", border: `1.5px solid ${aboutOpen ? "#2D6A4F" : (dm ? "#2E5A47" : "#CDE3D7")}`, color: aboutOpen ? "#FFF" : (dm ? "#7FD3A8" : "#2D6A4F") }}>
        {aboutOpen ? <X /> : <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>}
        <span className="nav-label">About</span>
      </button>
    </div>
  );
}

/* A dialog keeps the keyboard inside it, closes on Escape, and hands focus
   back to whatever opened it when it closes: the WAI-ARIA dialog pattern.
   Without this, Tab walked out of the town picker into the page hidden
   behind it, and Escape did nothing. */
function useDialog(ref, onClose) {
  const close = useRef(onClose);
  useEffect(() => { close.current = onClose; });
  useEffect(() => {
    const opener = document.activeElement;
    const box = ref.current;
    if (box && !box.contains(document.activeElement)) box.querySelector("input, button")?.focus();
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); close.current(); return; }
      if (e.key !== "Tab" || !box) return;
      const items = [...box.querySelectorAll("a[href], button:not([disabled]), input:not([disabled])")];
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (opener && opener !== document.body && opener.isConnected) opener.focus?.();
    };
  }, [ref]);
}

/* ---- Choosing your town ----
   Asked once, on a reader's first visit. The list is the towns Debrief.TO
   knows about, searched as you type — not every place in Canada, because
   offering a town we have no publisher for and then showing an empty page
   would be worse than not offering it.

   A town with no publisher of its own is still listed, greyed out, saying
   which region it will fall back to. Skipping leaves the site on Newmarket,
   the town it was built for. ---- */
function TownPicker({ dm, onPick, onSkip }) {
  const [query, setQuery] = useState("");
  const dialogRef = useRef(null);
  // Escape is the same as Skip: nothing changes
  useDialog(dialogRef, onSkip);
  const options = useMemo(() => pickerOptions(), []);
  const q = query.trim();
  // Every town, always — the list scrolls. Showing only the first handful made
  // it look like those were the only places on offer.
  /* The communities and hamlets people write instead of their town are a list
     of their own, which only this search needs, so it loads when this opens.
     Until it has, a town's own name works, and nothing is called missing. */
  const [known, setKnown] = useState(null);
  useEffect(() => {
    let open = true;
    import("./lib/communities").then((m) => { if (open) setKnown(m.KNOWN); }, () => { if (open) setKnown([]); });
    return () => { open = false; };
  }, []);
  const { towns, area, guess } = useMemo(() => searchTowns(options, q, known || []), [options, q, known]);
  const looking = q && !known && (guess || !towns.length);
  const matches = looking ? [] : towns;
  /* All 414 rows at once held up a phone's first visit by about a second,
     with the dialog itself waiting behind them. So the first screenful
     comes at once and the rest a moment later, drawn in the background
     (a transition, which React does in small steps between taps and
     scrolls), before anyone could have scrolled that far. Rows out of
     sight aren't laid out until scrolled to (content-visibility). */
  const [allRows, setAllRows] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => startTransition(() => setAllRows(true)));
    return () => cancelAnimationFrame(id);
  }, []);
  const shown = q || allRows ? matches : matches.slice(0, 30);

  const c = {
    panel: dm ? "#171717" : "#FFF",
    border: dm ? "#2C2C2C" : "#E8E5E0",
    text: dm ? "#E8E4DE" : "#1A1A1A",
    body: dm ? "#C8C4BE" : "#3C3A37",
    muted: dm ? "#9A958E" : "#6B665F",
    inputBg: dm ? "#1F1F1F" : "#FFF",
    inputBorder: dm ? "#444" : "#8A8580",
    rowHover: dm ? "#242424" : "#F4F1EC",
  };

  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Choose your town"
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}>
      <div style={{ background: c.panel, border: `1px solid ${c.border}`, borderRadius: 16, width: "100%", maxWidth: 460, maxHeight: "min(640px, 92vh)", display: "flex", flexDirection: "column", overflow: "hidden", boxShadow: "0 24px 60px rgba(0,0,0,0.3)" }}>
        <div style={{ padding: "26px 24px 16px" }}>
          <h2 style={{ fontFamily: "'Georgia', serif", fontSize: 22, fontWeight: 700, color: c.text, margin: "0 0 8px" }}>Where do you live?</h2>
          <p style={{ fontSize: 14.5, lineHeight: 1.6, color: c.body, margin: "0 0 16px" }}>
            We&apos;ll show news from your town first. If we don&apos;t carry a newsroom for your town, you&apos;ll see the one that covers your area. Your choice is saved on this device, so there&apos;s no account to make.
          </p>
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search for your town..."
            aria-label="Search for your town"
            className="search-box"
            style={{ "--focus-ring": dm ? "#7FD3A8" : "#2D6A4F", width: "100%", boxSizing: "border-box", border: `1px solid ${c.inputBorder}`, borderRadius: 24, padding: "12px 18px", fontSize: 15, fontFamily: "inherit", background: c.inputBg, color: c.text, outline: "none" }}
          />
          <p style={{ fontSize: 12, color: c.muted, margin: "10px 2px 0" }}>
            {looking
              ? "Looking\u2026"
              : guess
              ? `Nothing is spelled that way. Closest \u2014 ${matches.length}`
              : area === matches.length && area > 0
              ? `No town has that name. Towns in that area \u2014 ${area}`
              : q
              ? `${matches.length - area} ${matches.length - area === 1 ? "match" : "matches"}${area ? `, and ${area} ${area === 1 ? "town" : "towns"} in the region of that name` : ""}`
              : `Every municipality in Ontario \u2014 ${options.length}`}
          </p>
        </div>

        <div style={{ overflowY: "auto", padding: "0 12px", flex: 1, minHeight: 180, WebkitOverflowScrolling: "touch" }}>
          {matches.length === 0 ? !looking && (
            <p style={{ fontSize: 14, color: c.muted, padding: "18px 12px 24px", lineHeight: 1.6, margin: 0 }}>
              Nothing matches that. Try fewer letters, or a bigger place nearby.
            </p>
          ) : (
            shown.map((t) => (
              <button key={t.slug} onClick={() => onPick(t.slug)} className="town-row"
                style={{ display: "flex", width: "100%", alignItems: "baseline", justifyContent: "space-between", gap: 10, textAlign: "left", background: "transparent", border: "none", borderRadius: 10, padding: "12px 12px", cursor: "pointer", fontFamily: "inherit", color: c.text, contentVisibility: "auto", containIntrinsicSize: "auto 46px" }}
                onMouseEnter={(e) => { e.currentTarget.style.background = c.rowHover; }}
                onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
                <span style={{ fontSize: 15.5, fontWeight: t.tier === "town" ? 600 : 500, color: t.tier === "province" ? c.muted : c.text }}>
                  {t.name}
                  {/* Which community matched, so "Kanata" doesn't look ignored in Ottawa's row */}
                  {t.via && <span style={{ fontWeight: 400, color: c.muted }}> ({t.via.startsWith("near ") ? "" : "includes "}{t.via})</span>}
                </span>
                <span className="town-row-source" style={{ fontSize: 12, color: c.muted, textAlign: "right", flexShrink: 0, maxWidth: "58%" }}>
                  {t.tier === "town"
                    ? t.sourceName
                    : t.tier === "region"
                      ? `${t.sourceName} — ${t.regionName}`
                      : "No local publisher yet"}
                </span>
              </button>
            ))
          )}
        </div>

        <div style={{ borderTop: `1px solid ${c.border}`, padding: "14px 24px", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
          <span style={{ fontSize: 12, color: c.muted }}>You can change this any time.</span>
          <button onClick={onSkip} style={{ background: "transparent", border: `1.5px solid ${dm ? "#444" : "#D4D0CA"}`, borderRadius: 20, padding: "9px 18px", fontSize: 14, fontWeight: 500, fontFamily: "inherit", cursor: "pointer", color: c.body }}>
            Skip
          </button>
        </div>
      </div>
    </div>
  );
}

function SiteIcons({ dark, town }) {
  const dir = dark ? "/icons/dark" : "/icons";
  /* The manifest carries the reader's town and theme, so the Home Screen app
     starts with them. On iPhone the app keeps its own storage, separate from
     Safari, and would otherwise start with no town and in light mode. */
  const q = new URLSearchParams();
  if (town) q.set("town", town);
  if (dark) q.set("dark", "1");
  const manifest = `/web-app-manifest${q.size ? `?${q}` : ""}`;
  return (
    <>
      <link rel="manifest" href={manifest} />
      <link rel="icon" type="image/png" sizes="16x16" href={`${dir}/favicon-16.png`} />
      <link rel="icon" type="image/png" sizes="32x32" href={`${dir}/favicon-32.png`} />
      <link rel="icon" type="image/png" sizes="192x192" href={`${dir}/favicon-192.png`} />
      {/* Colours the phone's status bar to match the header, in either theme */}
      <meta name="theme-color" content={dark ? "#101010" : "#FFFFFF"} />
    </>
  );
}

/* ---- Add to Home Screen ----
   Added to a phone's Home Screen, the site opens full-screen like an app (the
   manifest is app/web-app-manifest/route.js). Android browsers show their own install
   dialog when asked, so there a button can do it in one tap. Safari on iPhone
   has no such dialog, so there we explain the two taps instead. */
function useInstall() {
  const [platform, setPlatform] = useState(null); // "prompt" | "ios" | null
  const [installed, setInstalled] = useState(false);
  const deferred = useRef(null);
  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches || window.navigator.standalone === true);
    const ua = navigator.userAgent;
    // iPads report themselves as Macs; the touch screen gives them away.
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) setPlatform("ios");
    const onPrompt = (e) => { e.preventDefault(); deferred.current = e; setPlatform("prompt"); };
    const onInstalled = () => { deferred.current = null; setInstalled(true); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  const prompt = async () => {
    const e = deferred.current;
    if (!e) return;
    deferred.current = null; // each prompt can only be shown once
    e.prompt();
    const { outcome } = await e.userChoice;
    if (outcome === "accepted") setInstalled(true);
    else setPlatform(null);
  };
  return { platform: installed ? null : platform, prompt };
}

// The Share icon as Safari draws it: a box with an arrow coming out of the top.
const ShareIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ verticalAlign: "-3px" }}>
    <path d="M8 10H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8a2 2 0 0 0-2-2h-2"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/>
  </svg>
);

// iPhone instructions, as a sheet that rises from the bottom of the screen.
function InstallSheet({ dm, onClose }) {
  const c = {
    panel: dm ? "#171717" : "#FFF",
    border: dm ? "#2C2C2C" : "#E8E5E0",
    title: dm ? "#E8E4DE" : "#1A1A1A",
    body: dm ? "#C8C4BE" : "#3C3A37",
    muted: dm ? "#9A958E" : "#6B665F",
    step: dm ? "#2E5A47" : "#E3F0E9",
    accent: dm ? "#7FD3A8" : "#2D6A4F",
  };
  const dialogRef = useRef(null);
  useDialog(dialogRef, onClose);
  const Step = ({ n, children }) => (
    <li style={{ display: "flex", gap: 12, alignItems: "flex-start", marginBottom: 14 }}>
      <span aria-hidden="true" style={{ flexShrink: 0, width: 26, height: 26, borderRadius: 13, background: c.step, color: c.accent, fontSize: 13, fontWeight: 700, display: "flex", alignItems: "center", justifyContent: "center" }}>{n}</span>
      <span style={{ fontSize: 15, lineHeight: 1.55, color: c.body, paddingTop: 2 }}>{children}</span>
    </li>
  );
  return (
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Add Debrief.TO to your Home Screen" onClick={onClose}
      style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "flex-end", justifyContent: "center" }}>
      <div onClick={(e) => e.stopPropagation()}
        style={{ background: c.panel, borderTop: `1px solid ${c.border}`, borderRadius: "18px 18px 0 0", width: "100%", maxWidth: 520, padding: "22px 20px calc(22px + env(safe-area-inset-bottom))", boxShadow: "0 -12px 40px rgba(0,0,0,0.25)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
          <img src="/icons/apple-touch-icon.png" alt="" width={44} height={44} style={{ borderRadius: 10, border: `1px solid ${c.border}` }} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 17, fontWeight: 700, color: c.title }}>Add to Home Screen</div>
            <div style={{ fontSize: 13, color: c.muted }}>Debrief.TO opens full-screen, like an app.</div>
          </div>
          <button onClick={onClose} aria-label="Close" style={{ background: "none", border: "none", padding: 8, cursor: "pointer", color: c.muted }}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
          </button>
        </div>
        <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
          <Step n={1}>Tap <strong style={{ color: c.title }}>Share</strong> <ShareIcon /> in Safari. On newer iPhones it is inside the <strong style={{ color: c.title }}>⋯</strong> menu.</Step>
          <Step n={2}>Scroll down and choose <strong style={{ color: c.title }}>Add to Home Screen</strong>.</Step>
          <Step n={3}>Tap <strong style={{ color: c.title }}>Add</strong>. If you see <strong style={{ color: c.title }}>Open as Web App</strong>, leave it on.</Step>
        </ol>
        <p style={{ fontSize: 13, lineHeight: 1.6, color: c.muted, margin: "4px 0 0" }}>
          The app keeps its own saved stories, separate from Safari.
        </p>
      </div>
    </div>
  );
}

/* ---- About ----
   The site argues that opaque algorithms decide too much of what people see.
   Publishing our own rules is the consistent thing to do — and it is a
   promise we can be held to. ---- */
function AboutPage({ darkMode, homeLabel, localFeeds = [] }) {
  const dm = darkMode;
  const c = {
    bg: dm ? "#0B0B0B" : "#FAF8F5",
    cardBg: dm ? "#171717" : "#FFF",
    cardBorder: dm ? "#2C2C2C" : "#E8E5E0",
    text: dm ? "#DEDAD4" : "#2C2C2C",
    title: dm ? "#E8E4DE" : "#1A1A1A",
    // Body text: black on light, near-white on dark, for reading comfort
    body: dm ? "#ECE8E2" : "#000000",
    muted: dm ? "#B8B3AC" : "#5A5550",
    accent: dm ? "#7FD3A8" : "#2D6A4F",
  };
  /* Type and spacing. Section headings are large and bold; a thin rule
     separates every section, and every topic within "How stories are sorted". */
  const H2 = ({ children }) => (
    <h2 style={{ fontFamily: "'Georgia', serif", fontSize: "clamp(22px, 4.6vw, 26px)", fontWeight: 700, color: c.title, lineHeight: 1.25, margin: "0 0 14px" }}>{children}</h2>
  );
  const H3 = ({ children, icon }) => (
    <h3 style={{ fontSize: 17, fontWeight: 700, color: c.title, margin: "0 0 8px", display: "flex", alignItems: "center", gap: 8 }}>
      {icon && <span aria-hidden="true" style={{ fontSize: 17 }}>{icon}</span>}{children}
    </h3>
  );
  const P = ({ children, muted }) => (
    <p style={{ fontSize: 15.5, lineHeight: 1.75, color: muted ? c.muted : c.body, margin: "0 0 14px" }}>{children}</p>
  );
  const Divider = ({ thin }) => (
    <hr style={{ border: 0, borderTop: `1px solid ${thin ? (dm ? "#1F1F1F" : "#EEEBE6") : c.cardBorder}`, margin: thin ? "18px 0" : "34px 0" }} />
  );
  const Strong = ({ children }) => <strong style={{ color: c.title, fontWeight: 600 }}>{children}</strong>;
  const Sub = () => (
    <span style={{ marginLeft: 5, fontSize: 12, fontWeight: 600, letterSpacing: "0.3px", textTransform: "uppercase", padding: "1px 6px", borderRadius: 8, color: dm ? "#E0B978" : "#8A5A12", background: dm ? "#261D10" : "#F6ECD9", border: `1px solid ${dm ? "#4A381E" : "#E8D5B0"}`, whiteSpace: "nowrap" }}>Subscription</span>
  );

  /* A list of newsrooms as a run of linked names, spaced rather than
     separated by dots (dots end up at the start of wrapped lines). Every
     name goes to the newsroom's own site. */
  const Newsrooms = ({ list }) => (
    <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6, fontSize: 15, lineHeight: 1.6, color: c.body }}>
      {list.map((n) => (
        <li key={n.name} style={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 6, rowGap: 2 }}>
          <a href={n.url} target="_blank" rel="noopener" style={{ color: c.body, textDecorationColor: dm ? "#4F4F4F" : "#CFCAC2", textUnderlineOffset: 3 }}>{n.label || n.name}</a>
          {n.paywall && <Sub />}
          {fundingNote(n) && <span style={{ fontSize: 13, color: c.muted }}>({fundingNote(n)})</span>}
        </li>
      ))}
    </ul>
  );

  // Toronto, Ontario and Canada: the newsrooms every reader sees.
  const LONG_NAMES = { IJF: "Investigative Journalism Foundation (IJF)" };
  const standing = (place) => PUBLISHERS.filter((p) => p.place === place).map((p) => ({ ...p, label: LONG_NAMES[p.name] }));

  // Local newsrooms, by region, straight from the registry the towns use.
  const byRegion = {};
  for (const n of localNewsrooms()) {
    const region = NEWSROOM_REGION[n.name] || "Other Ontario newsrooms";
    (byRegion[region] ||= []).push({ ...n, url: HOMEPAGE_OVERRIDE[n.name] || n.url });
  }
  const regions = [...REGION_ORDER, "Other Ontario newsrooms"]
    .filter((r) => byRegion[r]?.length)
    .map((r) => ({ name: r, list: byRegion[r].sort((a, b) => a.name.localeCompare(b.name)) }));

  const topics = [
    { name: "Environment", icon: "\u{1F33F}", text: "Climate, energy, conservation, pollution and land use." },
    { name: "Investigative", icon: "\u{1F50D}", text: "Long-form and investigative reporting, mostly from non-profit and independent newsrooms." },
    { name: "National Politics", icon: "\u{1F3DB}", text: "Federal government, Parliament, federal elections and national policy. Provincial politics is filed under Ontario." },
    { name: "Urbanism & Transit", icon: "\u{1F687}", text: "Housing, planning, development, public transit and roads." },
  ];
  // Counted from the registry, so the page never states an old number.
  const townCount = pickerOptions().length;
  const newsroomCount = localNewsrooms().length;

  return (
    <main style={{ maxWidth: 760, margin: "0 auto", padding: "44px clamp(16px, 4vw, 24px) 96px", minHeight: "100vh", color: c.text }}>

        <section>
          <H2>About Debrief.TO</H2>
          <P>
            Debrief.TO is a free news reader for Ontario. It gathers headlines from local and independent newsrooms
            and lists them on one page, newest first. Each headline opens the full story on the newsroom&apos;s own website.
          </P>
          <P>
            Debrief.TO doesn&apos;t write or edit the news. Every story belongs to the newsroom that reported it.
          </P>
          <ul aria-label="Debrief.TO at a glance" style={{ listStyle: "none", padding: 0, margin: "4px 0 14px", display: "flex", flexWrap: "wrap", gap: "8px 10px" }}>
            {[`${townCount} Ontario towns and cities`, `${newsroomCount} local newsrooms`, "No account, no ads"].map((fact) => (
              <li key={fact} style={{ fontSize: 14, fontWeight: 600, color: c.title, padding: "6px 12px", borderRadius: 16, background: dm ? "#15201B" : "#EEF4F0", border: `1px solid ${dm ? "#28382F" : "#D5E3DA"}` }}>{fact}</li>
            ))}
          </ul>
          <P>
            <a href="#publications" onClick={(e) => { e.preventDefault(); document.getElementById("publications")?.scrollIntoView({ behavior: "smooth" }); }}
              style={{ color: c.accent, fontWeight: 600, textDecorationColor: dm ? "#4F4F4F" : "#CFCAC2", textUnderlineOffset: 3 }}>
              See every newsroom we carry <span aria-hidden="true">↓</span>
            </a>
          </P>
        </section>

        <Divider />

        <section>
          <H2>Why it exists</H2>
          <P>
            Local news in Ontario is spread across hundreds of websites, and on social media it competes with
            everything else in the feed. Debrief.TO puts it in one place, in the order it was published, so it is easy
            to keep up with what is happening where you live.
          </P>
          <P>
            Every headline sends you to the newsroom that reported it. Local journalism depends on readers who visit,
            subscribe and donate, and Debrief.TO is built to send them there.
          </P>
        </section>

        <Divider />

        <section>
          <H2>How it works</H2>
          <P>
            <Strong>Your town.</Strong> Choose your town and the local tab shows the newsroom that covers it
            {homeLabel ? <> (yours is set to <Strong>{homeLabel}</Strong>)</> : null}. If we don&apos;t carry a newsroom for your
            town, or it has nothing new, the tab shows the one covering your region and is named after the region. If there
            is nothing new there either, it shows the latest stories there are and says so. Everyone also sees newsrooms
            covering Toronto, Ontario and Canada.
          </P>
          <P>
            <Strong>The newsrooms.</Strong> The list is chosen by hand: local papers, independent outlets and non-profit
            newsrooms. It is published in full at the bottom of this page.
          </P>
          <P>
            <Strong>The order.</Strong> Stories are listed newest first. The one exception is the newest Editor&apos;s Pick,
            which can sit after the first few stories, labelled as a pick, for its first week. Nothing is ranked by
            popularity or personalized.
            New stories are collected about once an hour and kept for up to 31 days.
          </P>
          {/* The numbers come from the rules themselves (feed-caps.js), so
              this can't fall behind them. */}
          <P>
            <Strong>Daily limits.</Strong> So that no newsroom fills the page, each one shows only its newest stories of the
            day: up to {HOME_PER_DAY} from a newsroom covering your town, {TORONTO_PER_DAY} from a Toronto newsroom, and{" "}
            {PER_SOURCE_PER_DAY} from an Ontario or Canada newsroom ({PER_SOURCE_PER_DAY_IN_TAB} when you pick the Ontario or
            Canada filter). Police and crime items have a limit of their own: {BLOTTER_PER_DAY} a day from your town&apos;s
            newsrooms and {BLOTTER_PER_DAY} from all the others. A story several newsrooms covered stays, whatever the limit.
          </P>
          <P>
            <Strong>Filters.</Strong> Each story is filed under the places it concerns: your town, Toronto, Ontario or
            Canada. A story is also filed under a topic when the newsroom&apos;s section or the headline makes the subject
            clear. Pick a place and a topic to see stories that match both, such as Toronto stories about transit. Pick
            two places, or two topics, to see stories from either. The topics are:
          </P>
          <ul style={{ margin: "0 0 14px", paddingLeft: 20, fontSize: 15.5, lineHeight: 1.75, color: c.body }}>
            {topics.map((tp) => (
              <li key={tp.name} style={{ marginBottom: 4 }}><Strong>{tp.name}:</Strong> {tp.text}</li>
            ))}
          </ul>
        </section>

        <Divider />

        <section>
          <H2>Editor&apos;s Picks</H2>
          <P>
            Editor&apos;s Picks are stories we chose by hand because the reporting is strong or the subject matters to
            Ontarians. Many are investigations and explainers from independent newsrooms. Each pick stays at the top for
            {" "}{PICKS_DAYS} days, then moves to Past picks.
          </P>
        </section>

        <Divider />

        <section>
          <H2>Labels on stories</H2>
          <ul style={{ margin: "4px 0 0", paddingLeft: 20, fontSize: 15.5, lineHeight: 1.75, color: c.body }}>
            <li style={{ marginBottom: 8 }}>
              <Strong>Subscription:</Strong> the story may need a subscription to read. Either the newsroom keeps it for
              subscribers, or the newsroom limits how many free stories you can read each month.
            </li>
            <li style={{ marginBottom: 8 }}><Strong>Opinion:</Strong> commentary rather than news reporting.</li>
            <li style={{ marginBottom: 8 }}>
              <Strong>Republished from:</Strong> one newsroom is carrying another&apos;s story. The label names the newsroom
              that wrote it and links to the original when we have it.
            </li>
            <li>
              <Strong>Also covered by:</Strong> several newsrooms reported the same story. It is shown once, from the
              most local newsroom (or, between equally local ones, the first to publish), with links to the others.
            </li>
          </ul>
        </section>

        <Divider />

        <section>
          <H2>What we leave out</H2>
          <P>To keep the feed focused on local reporting, Debrief.TO leaves out:</P>
          <ul style={{ margin: "0 0 14px", paddingLeft: 20, fontSize: 15.5, lineHeight: 1.75, color: c.body }}>
            <li>news agency stories (such as The Canadian Press) that aren&apos;t about Ontario</li>
            <li>stories a local CBC station carries from other CBC newsrooms</li>
            <li>stories newsrooms file under sports or entertainment, and daily weather posts</li>
            <li>obituaries and other notices, such as cards of thanks</li>
            <li>press releases, sponsored content, contests, and job and real estate ads</li>
            <li>event listings, round-ups and daily morning posts</li>
            <li>automatic notices, such as highway closures, weekly crime maps, gas prices and lists of sports scores</li>
            <li>video clips, podcasts and newscasts</li>
            <li>lottery results</li>
            <li>columns that run in many papers at once</li>
          </ul>
          <P>
            We filter by the kind of item, never by which side a story takes. Crime is the one subject with a daily limit
            of its own (see Daily limits, above).
          </P>
        </section>

        <Divider />

        <section>
          <H2>Council meetings</H2>
          <P>
            If your town posts its meetings online, the local tab lists upcoming council and committee meetings, with a
            link to each agenda. These come from the town itself, not a newsroom, so they&apos;re kept apart from the news.
          </P>
        </section>

        <Divider />

        <section>
          <H2>Privacy</H2>
          <P>
            No accounts, no ads and no cookies. Your town, saved stories and settings stay in your own browser, and
            Debrief.TO doesn&apos;t track what you read.{" "}
            <a href="/privacy" style={{ color: c.accent, fontWeight: 600 }}>Read the privacy page</a>.
          </P>
        </section>

        <Divider />

        <section>
          <H2>Contact</H2>
          <P>
            Spotted a mistake, a broken link or a newsroom we should add? Email{" "}
            <a href="mailto:hello@debrief.to" style={{ color: c.accent, fontWeight: 600 }}>hello@debrief.to</a>, or post it
            as an <a href={FEEDBACK_URL} target="_blank" rel="noopener" style={{ color: c.accent, fontWeight: 600 }}>issue on GitHub</a> (posts
            are public).
          </P>
          <P>
            <Strong>For publishers:</Strong> each listing shows your headline, summary and photo, and links to the story on
            your site. To have your newsroom removed or listed differently, email us at the same address.
          </P>
          <P>
            Debrief.TO carries no advertising and earns no referral or affiliate revenue. Every story opens on the
            publisher&apos;s own website, so the visit, and any advertising or subscription revenue that comes with it,
            stays with the newsroom.
          </P>
          <P>
            Debrief.TO was built by <a href="https://www.linkedin.com/in/rajveer-bawa" target="_blank" rel="noopener" style={{ color: c.accent, fontWeight: 600 }}>Raj</a> as
            part of the BUILD program with <a href="https://www.apathyisboring.com/" target="_blank" rel="noopener" style={{ color: c.accent, fontWeight: 600 }}>Apathy is Boring</a>.
          </P>
        </section>

        <Divider />

        <section id="publications" style={{ scrollMarginTop: 16 }}>
          <H2>Publications we cover</H2>
          <P muted>
            The note after each name says who owns or funds the newsroom. Newsrooms marked <Sub /> keep some or all of
            their stories for subscribers.
          </P>

          {["Toronto", "Ontario", "Canada"].map((place) => (
            <div key={place}>
              <Divider thin />
              <H3>{place}</H3>
              <Newsrooms list={standing(place)} />
            </div>
          ))}

          {/* Local newsrooms: one collapsible group per region, all closed when
              the page opens, so the page reads as a page rather than a list. */}
          {regions.map((r) => (
            <div key={r.name}>
              <Divider thin />
              <details className="newsroom-group">
                <summary style={{ cursor: "pointer", listStyle: "none", display: "flex", alignItems: "center", gap: 10, fontSize: 17, fontWeight: 700, color: c.title }}>
                  <svg className="newsroom-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ flexShrink: 0, transition: "transform 0.15s ease" }}><polyline points="9 6 15 12 9 18"/></svg>
                  <span>Local newsrooms: {r.name}</span>
                  <span style={{ fontSize: 13, fontWeight: 500, color: c.muted }}>({r.list.length})</span>
                </summary>
                <div style={{ marginTop: 10, paddingLeft: 24 }}>
                  <Newsrooms list={r.list} />
                </div>
              </details>
            </div>
          ))}
          <p style={{ fontSize: 13, color: c.muted, margin: "16px 0 0", fontStyle: "italic" }}>
            Regions follow Statistics Canada&apos;s economic regions for Ontario. The communities and hamlets in the town search come from <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener" style={{ color: "inherit" }}>OpenStreetMap</a> (© OpenStreetMap contributors), and were checked against Statistics Canada&apos;s National Address Register.
          </p>
        </section>

    </main>
  );
}
function BookmarksPage({ bookmarks, onRemove, darkMode }) {
  const dm = darkMode;
  const grouped = groupByDate(bookmarks);
  return (
    <main style={{ maxWidth: 900, margin: "0 auto", padding: "32px clamp(16px, 4vw, 24px) 64px", minHeight: "100vh", color: dm ? "#DEDAD4" : "#2C2C2C" }}>
        <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", gap: "2px 12px", margin: "0 0 24px" }}>
          <h2 style={{ fontFamily: "'Georgia', serif", fontSize: "clamp(22px, 4.6vw, 26px)", fontWeight: 700, lineHeight: 1.25, margin: 0, color: dm ? "#E8E4DE" : "#1A1A1A" }}>Saved Articles</h2>
          <span style={{ fontSize: 13, color: dm ? "#9A958E" : "#6B665F" }}>{bookmarks.length} saved</span>
        </div>
        {bookmarks.length === 0 ? (
          <div style={{ textAlign: "center", padding: "80px 24px", background: dm ? "#1F1F1F" : "#FFF", borderRadius: 12, border: `1px solid ${dm ? "#2C2C2C" : "#E8E5E0"}` }}>
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke={dm ? "#3E3E3E" : "#D4D0CA"} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" style={{ marginBottom: 16 }}><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
            <p style={{ fontFamily: "'Georgia', serif", fontSize: 18, fontWeight: 600, marginBottom: 6 }}>No saved articles yet</p>
            <p style={{ fontSize: 14, color: dm ? "#9A958E" : "#6B665F" }}>Click the bookmark icon on any article to save it for later. Saved articles stay in this browser until you remove them.</p>
          </div>
        ) : (
          grouped.map((group) => (
            <div key={group.label} style={{ marginBottom: 32 }}>
              <h3 style={{ fontSize: 13, fontWeight: 600, textTransform: "uppercase", letterSpacing: "1px", color: dm ? "#9A958E" : "#6B665F", marginBottom: 12, paddingBottom: 8, borderBottom: `1px solid ${dm ? "#2A2A2A" : "#E8E5E0"}` }}>{group.label}</h3>
              <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                {group.articles.map((article, i) => (
                  <div key={i} style={{ background: dm ? "#1F1F1F" : "#FFF", border: `1px solid ${dm ? "#2C2C2C" : "#E8E5E0"}`, borderRadius: 10, overflow: "hidden", display: "flex" }}>
                    <div style={{ width: 4, background: article.sourceColor, flexShrink: 0 }} />
                    <div style={{ padding: "14px 18px", flex: 1 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
                        <span style={{ width: 7, height: 7, borderRadius: "50%", background: article.sourceColor, display: "inline-block" }} />
                        <span style={{ fontSize: 12, fontWeight: 600, color: dm ? lightenForDark(article.sourceColor) : readableInk(article.sourceColor), textTransform: "uppercase", letterSpacing: "0.3px" }}>{article.source}</span>
                        <span style={{ fontSize: 12, color: dm ? "#9A958E" : "#6B665F" }}>{"\u00B7"} {timeAgo(article.pubDate)}</span>
                      </div>
                      <a href={article.link} target="_blank" rel="noopener" style={{ textDecoration: "none" }}>
                        <h4 style={{ fontFamily: "'Georgia', serif", fontSize: 16, fontWeight: 600, color: dm ? "#E8E4DE" : "#1A1A1A", margin: "0 0 6px", lineHeight: 1.35 }}>{article.title}</h4>
                      </a>
                      <p style={{ fontSize: 13, color: dm ? "#9A958E" : "#6B665F", lineHeight: 1.5, margin: 0 }}>{article.description}</p>
                    </div>
                    <button onClick={() => onRemove(article)} style={{ background: "none", border: "none", cursor: "pointer", padding: "14px 14px 14px 8px", color: "#E63956", alignSelf: "flex-start", flexShrink: 0 }} title="Remove bookmark">
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="#E63956" stroke="#2B2D5B" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
    </main>
  );
}

/* ---- Main App ----
   At debrief.to the reader's own town (Newmarket until they pick one). At a
   town's own address (debrief.to/kingston, see app/[town]/page.js) that
   town, so a link to it shows what it says. */
/* initialFeed: the stories the server drew the page with, for the view a
   first-time visitor gets (app/lib/initial-feed.js), or null. */
export default function Home({ pageTown = null, initialFeed = null } = {}) {
  // Where the feed lives in the address bar: "/" or the town's page
  const base = pageTown ? `/${pageTown}` : "/";
  const router = useRouter();
  // --- Persisted state: preferences and saved articles live in localStorage (this browser only) ---
  const [articles, setArticles] = useState(initialFeed?.articles || []);
  const [loading, setLoading] = useState(!initialFeed?.articles?.length);
  // Only the first stories the page was drawn with, until the full list
  // arrives (see showLoading)
  const [partial, setPartial] = useState(Boolean(initialFeed?.articles?.length));
  /* Stories come 24 at a time, with a "Show more" button rather than more
     loading on their own as you scroll: with a month of a busy town's news
     the bottom of the page (About, Privacy, Feedback) was otherwise out of
     reach. 24 fills whole rows at one, two or three columns. */
  const PAGE_SIZE = 24;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  /* A "Back to top" button, once the reader has scrolled a couple of screens
     down: on a phone the town, the dates and the topics are otherwise a long
     swipe away. */
  const [showTop, setShowTop] = useState(false);
  useEffect(() => {
    const onScroll = () => setShowTop(window.scrollY > window.innerHeight * 1.5);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const backToTop = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };
  // A town's page opens on the town's tab, from its very first frame
  const [activeCategories, setActiveCategories] = useState(initialFeed?.chip ? [initialFeed.chip] : []);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSources, setShowSources] = useState(false);
  /* On Saved and About the panel is closed, whatever the feed's is: neither is
     filtered, and it pushed them down the page. It opens there if asked, and
     the feed's comes back as the reader left it. */
  const [sourcesInView, setSourcesInView] = useState(false);
  // Editor's Picks view: the hand-chosen list instead of the feed.
  const [showPicks, setShowPicks] = useState(false);
  // The featured pick a reader chose to hide (its address), so it stays
  // hidden on this device until the next pick
  const [pickHidden, setPickHidden] = useState(null);
  // The featured pick's photo, if it wouldn't load (its address): the card
  // then goes without it, rather than showing the browser's broken picture
  const [pickPhotoFailed, setPickPhotoFailed] = useState(null);
  // A story someone shared (?story=, app/lib/share.js): { id, article, state }
  // where state is "looking", "found" or "gone"
  const [sharedStory, setSharedStory] = useState(null);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  useEffect(() => { try { setPickHidden(localStorage.getItem("cp_pickHidden")); } catch {} }, []);
  // A first visit opens on This Week; a reader's own choice is remembered
  // after that (cp_timeFilter).
  const [timeFilter, setTimeFilter] = useState("This Week");
  const [darkMode, setDarkMode] = useState(false);
  const [bookmarks, setBookmarks] = useState([]);
  const [page, setPage] = useState("feed");
  const sourcesOpen = page === "feed" ? showSources : sourcesInView;
  const [hydrated, setHydrated] = useState(false);
  // The reader's town. Newmarket until they say otherwise — it's the town the
  // site was built for.
  const [townSlug, setTownSlug] = useState(pageTown || DEFAULT_TOWN);
  const [townChosen, setTownChosen] = useState(false);
  // On another town's page than the reader's own (see the hydration below)
  const visitingRef = useRef(false);
  const [showPicker, setShowPicker] = useState(false);
  const [archiveInfo, setArchiveInfo] = useState(initialFeed?.archive || { enabled: false, days: 0 });
  // What the server says the local tab is called. Usually the same as what we
  // work out here, but it differs when a town's own publisher didn't answer and
  // the server fell back to the region — so the server's answer wins.
  const [serverTown, setServerTown] = useState(initialFeed?.town || null);

  // Hydrate from localStorage after mount (avoids SSR mismatch)
  useEffect(() => {
    // The address can carry a view (?view=about, a shared link) and, when the
    // site is opened from the Home Screen, the town and theme the reader had in
    // their browser (?town=...&dark=1, see app/web-app-manifest/route.js).
    const params = new URLSearchParams(window.location.search);
    let savedCats = [];
    try { const v = JSON.parse(localStorage.getItem("cp_categories")); if (Array.isArray(v)) { savedCats = v; setActiveCategories(v); } } catch {}
    // On a computer the Sources panel starts open on a first visit, so a new
    // reader sees the places and topics they can pick. On a phone it starts
    // closed, where it would push the stories below the fold. (641px is the
    // line globals.css draws between phone and larger layouts.) After that,
    // it stays as the reader left it.
    const wideScreen = window.matchMedia("(min-width: 641px)").matches;
    try { const v = JSON.parse(localStorage.getItem("cp_showSources")); setShowSources(v === null ? wideScreen : !!v); } catch { setShowSources(wideScreen); }
    // The view this reader will see: compared below with the one the page
    // was drawn with
    let viewTown = pageTown || DEFAULT_TOWN, viewCats = savedCats, viewTime = "This Week";
    let pageLabel = null;
    try { const v = localStorage.getItem("cp_timeFilter"); if (v) { setTimeFilter(v); viewTime = v; } } catch {}
    try {
      const v = JSON.parse(localStorage.getItem("cp_darkMode"));
      if (v !== null) { if (v) setDarkMode(v); }
      else if (params.get("dark") === "1") setDarkMode(true);
    } catch {}
    try { const v = JSON.parse(localStorage.getItem("cp_bookmarks")); if (v) setBookmarks(v); } catch {}
    // Ask for a town once, on the first visit. Skipping counts as answering.
    try {
      const saved = localStorage.getItem("cp_town");
      const asked = localStorage.getItem("cp_townAsked");
      const fromApp = params.get("town");
      if (pageTown) {
        // A town's own page shows that town. Someone with no town yet takes
        // it as theirs; someone who already has one keeps it for next time,
        // and sees this town's news, selected, while they're here.
        setTownSlug(pageTown); setTownChosen(true);
        if (!saved) { localStorage.setItem("cp_town", pageTown); localStorage.setItem("cp_townAsked", "1"); }
        // The town's tab is always selected on arrival, even for the reader's
        // own town when they last left the main feed on Toronto: the page is
        // headed "Kingston news", so it shows Kingston's.
        // (The tab the server drew the page with, when it did: a town whose
        // own newsroom has nothing this week opens on its region's.)
        const label = initialFeed ? initialFeed.chip : homeTab(resolveTown(pageTown));
        const showsTown = saved === pageTown && (label ? savedCats.includes(label) : savedCats.length === 0);
        if (!showsTown) setActiveCategories(label ? [label] : []);
        viewCats = showsTown ? savedCats : label ? [label] : [];
        pageLabel = label;
        // Only visiting, or the town selected for this page: the filters
        // picked here aren't saved over the reader's own, which the main
        // feed needs when they go back.
        visitingRef.current = Boolean(saved) && !showsTown;
      }
      else if (saved) { setTownSlug(saved); setTownChosen(true); viewTown = saved; }
      else if (fromApp && /^[a-z0-9-]{1,60}$/.test(fromApp)) {
        // First launch of the Home Screen app: take the browser's town
        setTownSlug(fromApp); setTownChosen(true); viewTown = fromApp;
        localStorage.setItem("cp_town", fromApp); localStorage.setItem("cp_townAsked", "1");
      }
      else if (!asked) setShowPicker(true);
    } catch {}
    /* A shared link (app/lib/share.js): the tabs it asks for, and a story
       to pin. Opening one is a visit: nothing from it is saved as the
       reader's own. Tabs the page doesn't have are ignored (activeCats). */
    const show = shownTabs(params.get("show"));
    if (show.length) {
      const cats = [...new Set([...(pageTown && pageLabel ? [pageLabel] : []), ...show])];
      setActiveCategories(cats);
      viewCats = cats;
      visitingRef.current = true;
    }
    const askedStory = params.get("story");
    const sharedId = askedStory && STORY_ID.test(askedStory) ? askedStory : null;
    if (sharedId) setSharedStory({ id: sharedId, article: null, state: "looking" });
    /* The page arrived with the stories a first-time visitor sees: this
       town (Newmarket on the front page), This Week, no other filters. A
       reader whose own view differs gets the placeholders until their own
       stories arrive, as before, rather than a moment of someone else's. */
    if (initialFeed) {
      const wantCats = initialFeed.chip ? [initialFeed.chip] : [];
      const sameCats = viewCats.length === wantCats.length && viewCats.every((c) => wantCats.includes(c));
      if (resolveTown(viewTown).slug !== initialFeed.town?.slug || !sameCats || viewTime !== "This Week" || sharedId) {
        hasArticlesRef.current = false;
        setArticles([]);
        setPartial(false);
        setLoading(true);
      }
    }
    const view = params.get("view");
    if (["about", "saved", "picks"].includes(view)) applyView(view);
    if (params.has("town") || params.has("dark")) {
      window.history.replaceState(window.history.state, "", view ? `${base}?view=${view}` : base);
    }
    setHydrated(true);
  }, []);

  // Save preferences to localStorage when they change (only after hydration)
  useEffect(() => { if (hydrated && !visitingRef.current) localStorage.setItem("cp_categories", JSON.stringify(activeCategories)); }, [activeCategories, hydrated]);
  useEffect(() => { if (hydrated) localStorage.setItem("cp_showSources", JSON.stringify(showSources)); }, [showSources, hydrated]);
  useEffect(() => { if (hydrated) localStorage.setItem("cp_timeFilter", timeFilter); }, [timeFilter, hydrated]);
  useEffect(() => { if (hydrated) localStorage.setItem("cp_darkMode", JSON.stringify(darkMode)); }, [darkMode, hydrated]);
  useEffect(() => { if (hydrated) localStorage.setItem("cp_bookmarks", JSON.stringify(bookmarks)); }, [bookmarks, hydrated]);

  // Saved articles now stay until the reader removes them. Older versions of the
  // site kept a tab counter (and deleted saved articles when it hit zero) —
  // remove that leftover so it can't do anything.
  useEffect(() => {
    try { localStorage.removeItem("cp_tabCount"); } catch {}
  }, []);

  // What the local tab is called, and whether it's falling back to a region.
  const localGuess = resolveTown(townSlug);
  const home = serverTown && serverTown.slug === townSlug ? serverTown : localGuess;
  // The chip that is the reader's own: their town's tab, or Toronto's
  const homeChip = homeTab(home);
  const homeIsToronto = localGuess.slug === "toronto";

  /* When the town's own newsroom has nothing in the chosen range, the local
     tab takes the region's name ("East Gwillimbury" becomes "York Region"),
     and back again when it has. A reader who had the tab selected keeps it
     selected: the old name in their filters is swapped for the new one.
     Without this the selection pointed at a tab that no longer existed, so
     nothing showed as selected and the whole feed appeared. */
  const homeLabelRef = useRef(null);
  useEffect(() => {
    const before = homeLabelRef.current;
    homeLabelRef.current = { slug: townSlug, label: home.label };
    if (!before || before.slug !== townSlug || !before.label || !home.label || before.label === home.label) return;
    setActiveCategories((cats) => (cats.includes(before.label)
      ? cats.map((c) => (c === before.label ? home.label : c)).filter((c, i, all) => all.indexOf(c) === i)
      : cats));
  }, [townSlug, home.label]);

  /* The reader's own council: the next few meetings and their agendas, read
     from the town's official portal. Its own small box, never mixed into the
     story feed — a meeting next Tuesday isn't news from today. */
  /* While the calendar is being read the box already holds its place
     ("Checking the meeting calendar…"), so the stories don't jump down when
     it answers a second later. That jump was the page's only layout shift. */
  const [council, setCouncil] = useState({ town: null, meetings: [], pending: true });
  // Which council boxes a phone reader has opened (closed by default there)
  const [councilOpen, setCouncilOpen] = useState({});
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;
    setCouncil({ town: null, meetings: [], pending: true });
    fetch(`/api/council?town=${encodeURIComponent(townSlug)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (!cancelled) setCouncil(j ? { town: j.town, portal: j.portal, meetings: j.meetings || [], checkedAt: j.error ? null : j.checkedAt || null, note: j.note || null } : { town: null, meetings: [] }); })
      .catch(() => { if (!cancelled) setCouncil({ town: null, meetings: [] }); });
    return () => { cancelled = true; };
  }, [townSlug, hydrated]);

  /* Toronto's council, for anyone who selects the Toronto chip — whatever
     their own town is. Fetched only when asked for. */
  const [torontoCouncil, setTorontoCouncil] = useState(null);
  const wantToronto = activeCategories.includes("Toronto");
  useEffect(() => {
    // A Toronto reader's own box is already Toronto's
    if (!hydrated || !wantToronto || torontoCouncil || homeIsToronto) return;
    fetch("/api/council?town=toronto")
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (j) setTorontoCouncil({ town: j.town, portal: j.portal, meetings: j.meetings || [], available: j.available, checkedAt: j.error ? null : j.checkedAt || null, note: j.note || null }); })
      .catch(() => {});
  }, [hydrated, wantToronto, torontoCouncil, homeIsToronto]);
  const CATEGORIES = buildCategories(home.label, homeIsToronto);

  const chooseTown = (slug) => {
    try { localStorage.setItem("cp_town", slug); localStorage.setItem("cp_townAsked", "1"); } catch {}
    setTownChosen(true);
    /* Select the new local tab straight away. Someone who has just told us
       where they live wants to see their town's news, not the same mixed feed
       with a new chip sitting there unselected. Any previous place filter
       named a town they no longer live in, so it goes.
       A town with no newsroom has no tab to select, so it clears instead.
       Toronto selects the Toronto tab. */
    const tab = homeTab(resolveTown(slug));
    setActiveCategories(tab ? [tab] : []);
    // A town chosen is home now, so its filter is saved even on a visit, and
    // straight away, before a town page moves on to that town's page
    visitingRef.current = false;
    try { localStorage.setItem("cp_categories", JSON.stringify(tab ? [tab] : [])); } catch {}
    setTownSlug(slug);
    setShowPicker(false);
    // On a town's page, picking another town goes to the main feed, where
    // the new town is home and selected
    if (pageTown && slug !== pageTown) router.push("/");
  };
  const openPicker = () => { leaveView(); setShowPicker(true); };
  const skipTown = () => {
    try { localStorage.setItem("cp_townAsked", "1"); } catch {}
    setShowPicker(false);
  };

  // Load articles from live RSS feeds via /api/feed
  const [feedError, setFeedError] = useState(null);
  const [fetchedAt, setFetchedAt] = useState(initialFeed?.fetchedAt || null);
  const [reloadKey, setReloadKey] = useState(0); // bump this to load the feed again
  // The town and dates the stories held here were loaded for
  const [loadedFor, setLoadedFor] = useState({ town: initialFeed?.town?.slug || null, range: initialFeed ? "week" : null });
  // The reader asked for the latest stories (the Updated button)
  const [refreshing, setRefreshing] = useState(false);
  const lastLoadedRef = useRef(0);
  const hasArticlesRef = useRef(Boolean(initialFeed?.articles?.length));
  // A request the browser cuts off because the reader is leaving the page
  // (closing the tab, reloading, following a link) isn't a failed load:
  // nothing to show, and nothing to log as an error.
  const leavingRef = useRef(false);
  useEffect(() => {
    const leaving = () => { leavingRef.current = true; };
    const back = (e) => { if (e.persisted) leavingRef.current = false; };
    window.addEventListener("pagehide", leaving);
    window.addEventListener("pageshow", back);
    return () => { window.removeEventListener("pagehide", leaving); window.removeEventListener("pageshow", back); };
  }, []);
  const range = RANGE_FOR[timeFilter] || "today";
  useEffect(() => {
    if (!hydrated) return;      // wait until we know which town to ask for
    let cancelled = false;
    // Only show the grey placeholder cards if there's nothing on screen yet
    if (!hasArticlesRef.current) setLoading(true);
    setFeedError(null);
    (async () => {
      try {
        // "no-cache" = the browser must check with the server instead of reusing an old copy
        const res = await fetch(`/api/feed?town=${encodeURIComponent(townSlug)}&range=${range}`, { cache: "no-cache" });
        let data = null;
        try { data = await res.json(); } catch {}
        if (!res.ok) {
          throw new Error(
            res.status === 503
              ? "None of our news sources answered just now."
              : `The server had a problem (error ${res.status}).`
          );
        }
        if (!data) throw new Error("The server sent back something we couldn't read.");
        if (cancelled) return;
        // tabOnly: more of the Ontario and Canada newsrooms, for their own tabs
        const sorted = [...(data.articles || []), ...(data.tabOnly || []).map((a) => ({ ...a, tabOnly: true }))]
          .sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));
        setArticles(sorted);
        setPartial(false);
        setLoadedFor({ town: townSlug, range });
        setFetchedAt(data.fetchedAt || null);
        setArchiveInfo(data.archive || { enabled: false, days: 0 });
        setServerTown(data.town || null);
        hasArticlesRef.current = sorted.length > 0;
        lastLoadedRef.current = Date.now();
        if (data.errors?.length) {
          console.warn("[debrief.to] some sources failed:", data.errors);
        }
      } catch (err) {
        if (leavingRef.current) return;
        if (!cancelled) {
          setFeedError(
            err instanceof TypeError
              ? "We couldn't reach the server. Check your internet connection."
              : err.message || "Something went wrong."
          );
        }
        console.error("[debrief.to] feed load failed:", err);
      } finally {
        if (!cancelled) { setLoading(false); setRefreshing(false); }
      }
    })();
    return () => { cancelled = true; };
  }, [reloadKey, townSlug, range, hydrated]);

  /* A shared story is looked for in the stories loaded for this page, and
     if it isn't among them (it's older than this view), once through the
     town's month. Not found there: it has left the archive, or is now left
     out, and the page says so. */
  useEffect(() => {
    if (!sharedStory || sharedStory.state !== "looking" || partial || loading) return;
    const id = sharedStory.id;
    const hit = articles.find((a) => storyId(a.link) === id);
    if (hit) { setSharedStory({ id, article: hit, state: "found" }); return; }
    if (range === "month") { setSharedStory({ id, article: null, state: "gone" }); return; }
    let cancelled = false;
    fetch(`/api/feed?town=${encodeURIComponent(townSlug)}&range=month`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (cancelled) return;
        const older = (d?.articles || []).find((a) => storyId(a.link) === id);
        setSharedStory({ id, article: older || null, state: older ? "found" : "gone" });
      })
      .catch(() => { if (!cancelled) setSharedStory({ id, article: null, state: "gone" }); });
    return () => { cancelled = true; };
  }, [sharedStory, partial, loading, articles, range, townSlug]);

  // If someone comes back to a tab that has been open for 30+ minutes
  // (common on phones), quietly load the latest articles.
  useEffect(() => {
    const onVisible = () => {
      if (
        document.visibilityState === "visible" &&
        lastLoadedRef.current &&
        Date.now() - lastLoadedRef.current > 30 * 60 * 1000
      ) {
        setReloadKey((k) => k + 1);
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, []);

  /* A town's page shows that town. Picking another place (Toronto, Ontario,
     Canada), a topic from everywhere, or clearing the town's tab belongs to
     the main feed, so it goes there with that choice selected: the heading
     never says "Kingston news" over Toronto's stories. Topics picked here come
     along. The reader's own town stays remembered; it just isn't selected. */
  const setFilters = (next) => {
    if (pageTown && !(homeChip && next.includes(homeChip))) {
      try { localStorage.setItem("cp_categories", JSON.stringify(next)); } catch {}
      router.push("/");
      return;
    }
    leaveView();
    setActiveCategories(next);
  };
  const toggleCategory = (catLabel) => {
    const isPlace = CATEGORIES.some((c) => c.label === catLabel && c.kind === "place");
    if (pageTown && isPlace && catLabel !== homeChip && !activeCategories.includes(catLabel)) {
      const topics = activeCategories.filter((l) => CATEGORIES.some((c) => c.label === l && c.kind === "topic"));
      return setFilters([catLabel, ...topics]);
    }
    setFilters(activeCategories.includes(catLabel)
      ? activeCategories.filter((c) => c !== catLabel)
      : [...activeCategories, catLabel]);
  };

  const clearAllFilters = () => setFilters([]);

  const toggleBookmark = (article) => {
    setBookmarks((prev) => {
      const exists = prev.find((b) => b.title === article.title);
      if (exists) return prev.filter((b) => b.title !== article.title);
      return [...prev, article];
    });
  };

  const isBookmarked = (article) => bookmarks.some((b) => b.title === article.title);

  /* Categories now live on the article, not on its publisher, so a newsroom
     that covers both housing and the environment lands in both tabs. Selecting
     several categories widens the net rather than narrowing it — and an article
     matching two of them still appears once, because this is a filter over a
     list that was deduplicated by link before it ever got here. */
  const activeCats = activeCategories.filter((l) => CATEGORIES.some((c) => c.label === l));
  /* A place and a topic together narrow: Toronto + Urbanism & Transit is
     Toronto's transit stories, not every Toronto story plus every transit
     story. Two places, or two topics, still widen: Toronto + Ontario is
     stories from either. All of this runs in the reader's browser, on the
     stories already loaded, so it costs the server nothing. */
  const kindOf = (label) => CATEGORIES.find((c) => c.label === label)?.kind;
  const activePlaces = activeCats.filter((l) => kindOf(l) === "place");
  const activeTopics = activeCats.filter((l) => kindOf(l) === "topic");
  const inPlaces = (a) => activePlaces.length === 0 || activePlaces.some((l) => (a.places || []).includes(l));
  const inTopics = (a) => activeTopics.length === 0 || activeTopics.some((l) => (a.topics || []).includes(l));
  // A busy Ontario or Canada newsroom's extra stories show in its own tab only
  // (tabOnly in feed.js): with Canada picked, not in the whole feed or a topic
  const inItsTab = (a) => !a.tabOnly || activePlaces.includes(a.sourcePlace);
  const matchesCategory = (a) => inPlaces(a) && inTopics(a) && inItsTab(a);

  // Editor's Picks, shaped like feed articles so the same cards show them.
  const pickColor = (name) => PUBLISHERS.find((p) => p.name === name)?.color || "#6B665F";
  const picks = currentPicks().map((p) => ({
    title: p.title, link: p.url, description: p.description, pubDate: p.published,
    source: p.source, sourceColor: pickColor(p.source), image: p.image || null,
    paywall: Boolean(p.paywall), topics: [], places: [], pick: true,
  }));

  // Past picks: a plain list under the current ones, searched the same way
  const searchHit = (title, description) => !searchQuery || title.toLowerCase().includes(searchQuery.toLowerCase()) || (description || "").toLowerCase().includes(searchQuery.toLowerCase());
  const past = showPicks ? pastPicks().filter((p) => searchHit(p.title, p.description)) : [];

  // Step 0: which list, the feed or the picks
  const pool = showPicks ? picks : articles;
  // Step 1: apply the category + search filters (picks ignore the chips)
  const matchesOtherFilters = pool.filter((a) => {
    const matchesSearch = searchHit(a.title, a.description);
    return (showPicks || matchesCategory(a)) && matchesSearch;
  });
  // Step 2: apply the time filter (Today / This Week / This Month); picks
  // have their own window instead (PICKS_DAYS)
  /* Until the full list arrives, the page holds only the first stories of
     the view it was drawn with. Any other view (another tab, a search, a
     time range, a town picked just now) shows the placeholders meanwhile,
     rather than the few of its stories that happen to be among those. If
     the full list never comes, what there is shows. */
  const drawnCats = initialFeed?.chip ? [initialFeed.chip] : [];
  const onDrawnView = activeCategories.length === drawnCats.length && activeCategories.every((c) => drawnCats.includes(c))
    && timeFilter === "This Week" && !searchQuery && !sharedStory && resolveTown(townSlug).slug === initialFeed?.town?.slug;
  /* Going to a longer range (This Week to This Month) or another town, the
     stories already here stay up until the new ones arrive. They are only
     part of what was asked for, so the page says it is still loading, and
     says so if the rest never comes: until December 28, 2026 it called the
     week's 67 Canada stories "this month", and stayed there without a word
     when the month's failed to load. */
  const onlySome = hydrated && articles.length > 0 && (loadedFor.town !== townSlug || RANGE_ORDER.indexOf(range) > RANGE_ORDER.indexOf(loadedFor.range));
  const waiting = onlySome && !feedError;
  const showLoading = loading || (partial && !onDrawnView && !feedError);

  /* "Now", for the page's first frame: the moment the server drew it, so the
     browser's first frame matches it exactly ("5h ago", which stories are
     within the week). After that, the clock. */
  const renderNow = hydrated || !initialFeed ? Date.now() : Date.parse(initialFeed.renderedAt);
  const timeFiltered = showPicks ? matchesOtherFilters : filterByTime(matchesOtherFilters, timeFilter, renderNow);
  // Safety net: if the time filter leaves nothing but there ARE matching articles,
  // show the most recent ones instead of an empty page.
  const showingFallback = timeFiltered.length === 0 && matchesOtherFilters.length > 0;
  /* The newest Editor's Pick, in the main feed for its first week as a pick
     (see featuredPick), after the first row of stories. Picks aren't tied
     to a place, so it shows whatever the filters, labelled as a pick. Not
     while searching, and not once the reader hides it. When the same story
     is in the feed too, its ordinary card makes way, so it never shows twice.
     Only after hydration: it depends on today's date and on what this
     device has hidden. */
  const feature = hydrated && !showPicks && !searchQuery ? featuredPick() : null;
  const showFeature = Boolean(feature) && pickHidden !== feature.url;
  const bareLink = (u) => String(u || "").split(/[?#]/)[0].replace(/\/$/, "");
  const filteredAll = showingFallback ? matchesOtherFilters : timeFiltered;
  // The featured pick and a pinned shared story each show once, in their own card
  const pinnedLink = sharedStory?.article?.link || null;
  const filtered = showFeature || pinnedLink
    ? filteredAll.filter((a) => !(showFeature && bareLink(a.link) === bareLink(feature.url)) && a.link !== pinnedLink)
    : filteredAll;

  const visibleArticles = filtered.slice(0, visibleCount);
  const hasMore = visibleCount < filtered.length;

  /* The photos in the first row of cards are on screen the moment the feed
     arrives, so they are fetched straight away and ahead of everything else,
     rather than when the browser gets round to checking what's visible.
     That row is one card on a phone (the grid goes to two or more columns at
     about 712px) and up to three on a computer. Fetching the next ones early
     too would only make them compete with it on a phone connection. */
  // (One until the page has started in the browser: the server can't know
  // the screen, and its first frame must match the browser's.)
  const firstRow = hydrated && window.matchMedia("(min-width: 712px)").matches ? 3 : 1;

  // Back to the first page of stories when the filters change
  useEffect(() => { setVisibleCount(PAGE_SIZE); }, [activeCategories, timeFilter, searchQuery, townSlug]);

  // Add to Home Screen. The card in the feed shows on phones from the second
  // visit on (the first already asks for a town), until the reader adds the
  // site. "Not now" hides it for 24 hours; it comes back on the first visit
  // after that. The footer link is always there as a way back to it.
  const install = useInstall();
  const [installCardOpen, setInstallCardOpen] = useState(false);
  const [showInstallSheet, setShowInstallSheet] = useState(false);
  useEffect(() => {
    try {
      const visits = Number(localStorage.getItem("cp_visits") || 0) + 1;
      localStorage.setItem("cp_visits", String(visits));
      const phone = window.matchMedia("(pointer: coarse)").matches;
      // When "Not now" was last tapped. Older visits stored "1" here, which
      // reads as long ago, so those readers simply see the card again.
      const dismissedAt = Number(localStorage.getItem("cp_installDismissed") || 0);
      const snoozed = Date.now() - dismissedAt < 24 * 60 * 60 * 1000;
      if (phone && visits >= 2 && !snoozed) setInstallCardOpen(true);
    } catch {}
  }, []);
  const dismissInstallCard = () => {
    setInstallCardOpen(false);
    try { localStorage.setItem("cp_installDismissed", String(Date.now())); } catch {}
  };
  const startInstall = () => (install.platform === "ios" ? setShowInstallSheet(true) : install.prompt());

  /* The colour behind the page. In the iPhone Home Screen app it shows under
     the clock and battery and fades into the header, so it matches the header
     in both themes instead of staying white. color-scheme tells the browser
     which theme the page is in. */
  useEffect(() => {
    const bg = darkMode ? "#101010" : "#FFFFFF";
    document.documentElement.style.backgroundColor = bg;
    document.body.style.backgroundColor = bg;
    document.documentElement.style.colorScheme = darkMode ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", darkMode ? "dark" : "light");
  }, [darkMode]);
  /* The page is drawn in the reader's own colours now, so what the
     before-paint script held back can show (see app/layout.js). Runs after
     the render that applied the saved theme, never before it. */
  useEffect(() => {
    if (hydrated) document.documentElement.setAttribute("data-ready", "1");
  }, [hydrated]);

  /* ---- Views and the back button ----
     About, Saved and Editor's Picks each have their own address (?view=about,
     ?view=saved, ?view=picks) and their own step in the browser history, so a
     phone's back button or gesture returns to the feed instead of leaving the
     site, and each view can be linked to. Going back to the feed puts the
     reader where they were in it. */
  const feedScrollRef = useRef(0);
  const restoreFeedScrollRef = useRef(false);
  const applyView = (view) => {
    setSourcesInView(false);
    setPage(view === "about" ? "about" : view === "saved" ? "bookmarks" : "feed");
    setShowPicks(view === "picks");
  };
  const goTo = (view) => {
    if (page === "feed" && !showPicks) feedScrollRef.current = window.scrollY;
    const depth = (window.history.state?.debriefDepth || 0) + 1;
    window.history.pushState({ debriefDepth: depth }, "", `${base}?view=${view}`);
    applyView(view);
    window.scrollTo(0, 0);
  };
  const goToFeed = () => {
    const depth = window.history.state?.debriefDepth || 0;
    // Step back through history to the feed, so the back button afterwards
    // leaves the site as expected rather than reopening About or Saved.
    if (depth > 0) window.history.go(-depth);
    else {
      window.history.replaceState({ ...window.history.state, debriefDepth: 0 }, "", base);
      restoreFeedScrollRef.current = true;
      applyView("feed");
    }
  };
  /* The header is the same on every view, and works on each: a date, a
     source, a filter's x or (from Saved and About) the search box opens the
     feed with that choice, from its top. */
  const onFeed = page === "feed" && !showPicks;
  const leaveView = () => {
    if (onFeed) return;
    // Opened on Saved or About and used there: it stays open on the feed
    if (sourcesInView) setShowSources(true);
    feedScrollRef.current = 0;
    goToFeed();
  };
  // The logo: the front page, every place and topic, Today (saved-filters.js)
  const goHome = () => {
    clearSavedFilters();
    visitingRef.current = false;
    if (pageTown) { router.push("/"); return; }
    setActiveCategories([]);
    setTimeFilter(HOME_TIME);
    setSearchQuery("");
    setSharedStory(null);
    if (!onFeed) { leaveView(); return; }
    // A shared link's ?show= or ?story= goes from the address too
    window.history.replaceState({ ...window.history.state, debriefDepth: 0 }, "", base);
    window.scrollTo(0, 0);
  };
  // The capsules name pages the way the old code did: "feed", "bookmarks", "about"
  const onGo = (p) => (p === "feed" ? goToFeed() : goTo(p === "bookmarks" ? "saved" : p));
  useEffect(() => {
    const onPop = () => {
      const view = new URLSearchParams(window.location.search).get("view");
      if (!view) restoreFeedScrollRef.current = true;
      applyView(view);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  /* Each view names itself in the browser tab and history (WCAG 2.4.2).
     On a link opened straight to ?view=, Next.js writes the site's own title
     into <head> after this runs, so the view's name is put back whenever
     that happens. It only writes when the title differs, so it can't loop. */
  useEffect(() => {
    const want = page === "about" ? "About — Debrief.TO"
      : page === "bookmarks" ? "Saved articles — Debrief.TO"
      : showPicks ? `${PICKS_LABEL} — Debrief.TO`
      : pageTown ? `${resolveTown(pageTown).townName} news — Debrief.TO`
      : "Debrief.TO — Ontario's local news, in one place";
    const apply = () => { if (document.title !== want) document.title = want; };
    apply();
    const watch = new MutationObserver(apply);
    watch.observe(document.head, { subtree: true, childList: true, characterData: true });
    return () => watch.disconnect();
  }, [page, showPicks, pageTown]);
  useEffect(() => {
    if (page !== "feed" || showPicks || !restoreFeedScrollRef.current) return;
    restoreFeedScrollRef.current = false;
    requestAnimationFrame(() => window.scrollTo(0, feedScrollRef.current));
  }, [page, showPicks]);

  const dm = darkMode;
  const t = {
    bg: dm ? "#0B0B0B" : "#FAF8F5",
    headerBg: dm ? "#101010" : "#FFF",
    border: dm ? "#2A2A2A" : "#8A8580",
    cardBg: dm ? "#171717" : "#FFF",
    cardBorder: dm ? "#2C2C2C" : "#E8E5E0",
    text: dm ? "#DEDAD4" : "#2C2C2C",
    textSec: dm ? "#A09B94" : "#6B665F",
    textMuted: dm ? "#9A958E" : "#6B665F",
    inputBg: dm ? "#1F1F1F" : "#FFF",
    inputBorder: dm ? "#3E3E3E" : "#8A8580",
    title: dm ? "#E8E4DE" : "#1A1A1A",
    desc: dm ? "#C6C2BC" : "#000000",
    skeleton: dm ? "#2A2A2A" : "#EBE8E3",
  };

  // Bright yellow in both themes, so it stands out from the white story cards
  // it sits between. Text stays dark on it for contrast.
  const installCardEl = installCardOpen && install.platform && (
    <div style={{ gridColumn: "1 / -1", background: "#FFD84D", border: "1.5px solid #E6B800", borderRadius: 14, padding: 16, display: "flex", alignItems: "flex-start", gap: 14, boxShadow: dm ? "0 4px 16px rgba(0,0,0,0.35)" : "0 4px 14px rgba(230,184,0,0.25)" }}>
      <img src="/icons/apple-touch-icon.png" alt="" width={48} height={48} style={{ borderRadius: 11, border: "1px solid rgba(0,0,0,0.15)", flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: "#1A1A1A", marginBottom: 2 }}>Put Debrief.TO on your Home Screen</div>
        <div style={{ fontSize: 13, lineHeight: 1.5, color: "#4A3F1A" }}>It opens full-screen, like an app. No app store needed.</div>
        <div style={{ display: "flex", gap: 10, marginTop: 12, flexWrap: "wrap" }}>
          <button onClick={startInstall} style={{ padding: "9px 16px", borderRadius: 20, fontSize: 13, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", background: "#1A1A1A", color: "#FFF", border: "1.5px solid #1A1A1A" }}>
            {install.platform === "ios" ? "Show me how" : "Add to Home Screen"}
          </button>
          <button onClick={dismissInstallCard} style={{ padding: "9px 16px", borderRadius: 20, fontSize: 13, fontWeight: 500, fontFamily: "inherit", cursor: "pointer", background: "transparent", color: "#4A3F1A", border: "1.5px solid rgba(0,0,0,0.3)" }}>
            Not now
          </button>
        </div>
      </div>
    </div>
  );

  // The featured pick's card (see `feature` above)
  /* Sharing (app/lib/share.js): the phone's own share menu where there is
     one, otherwise the link is copied. Links lead to this site: the town's
     page, with the story pinned or the sharer's other tabs on. */
  const say = (message) => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2600);
  };
  const pageSlug = pageTown || resolveTown(townSlug).slug;
  const share = async ({ path, title, text }) => {
    const url = `${window.location.origin}${path}`;
    if (navigator.share) {
      try { await navigator.share({ title, text, url }); return; }
      catch (err) { if (err?.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); say("Link copied"); }
    catch { window.prompt("Copy this link:", url); }
  };
  const shareStory = (article) => share({
    path: storyPath({ townSlug: pageSlug, link: article.link }),
    title: article.title,
    text: `${article.title} (${article.source}), on Debrief.TO`,
  });
  const shareView = () => {
    const name = resolveTown(pageSlug).townName;
    share({ path: viewPath({ townSlug: pageSlug, homeChip, activeCats }), title: `${name} news — Debrief.TO`, text: `${name} news, in one place, on Debrief.TO` });
  };
  // Closing the shared story takes it out of the address too
  const closeShared = () => {
    setSharedStory(null);
    try {
      const u = new URL(window.location.href);
      u.searchParams.delete("story");
      window.history.replaceState(window.history.state, "", u.pathname + u.search);
    } catch {}
  };
  const shareIcon = (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" /></svg>
  );

  const hidePick = () => {
    setPickHidden(feature.url);
    try { localStorage.setItem("cp_pickHidden", feature.url); } catch {}
  };
  const pickInk = dm ? "#F2A9B8" : "#A8243A";
  const pickCardEl = showFeature && (
    <section aria-label={`${PICKS_LABEL}: ${feature.title}`} className="pick-feature"
      style={{ gridColumn: "1 / -1", background: dm ? "#24151B" : "#FCF0F2", border: `1.5px solid ${dm ? "#4A2634" : "#F0D0D7"}`, borderRadius: 14, padding: "16px 18px", display: "flex", alignItems: "flex-start", gap: 16 }}>
      {feature.image && pickPhotoFailed !== feature.image && (
        <img src={cardImage(feature.image)} alt="" loading="lazy" decoding="async" className="pick-feature-img"
          onError={() => setPickPhotoFailed(feature.image)}
          style={{ width: 132, height: 99, objectFit: "cover", borderRadius: 10, flexShrink: 0, background: dm ? "#1B1015" : "#F6E3E7" }} />
      )}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "2px 8px", marginBottom: 6, fontSize: 12, fontWeight: 700, letterSpacing: "0.5px", textTransform: "uppercase", color: pickInk }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" /></svg>
            Editor&apos;s Pick
          </span>
          <span aria-hidden="true" style={{ color: t.textMuted }}>{"·"}</span>
          <span style={{ color: t.textSec }}>{feature.source}</span>
          {feature.paywall && <span style={{ color: t.textSec, fontWeight: 600 }}>{"·"} Subscription</span>}
        </div>
        <a href={feature.url} target="_blank" rel="noopener" style={{ textDecoration: "none", color: "inherit" }}>
          <h3 style={{ fontFamily: "'Georgia', serif", fontSize: 18, fontWeight: 700, lineHeight: 1.35, margin: "0 0 6px", color: t.title, letterSpacing: "-0.3px" }}>{feature.title}</h3>
        </a>
        {feature.description && <p style={{ fontSize: 14, lineHeight: 1.6, color: t.desc, margin: "0 0 12px" }}>{feature.description}</p>}
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <button onClick={() => goTo("picks")}
            style={{ padding: "8px 14px", borderRadius: 20, fontSize: 13, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", background: "transparent", color: pickInk, border: `1.5px solid ${dm ? "#7A4252" : "#D9A1AC"}` }}>
            All {PICKS_LABEL}
          </button>
          <button onClick={hidePick} aria-label={`Hide this Editor's Pick: ${feature.title}`}
            style={{ padding: "8px 14px", borderRadius: 20, fontSize: 13, fontWeight: 500, fontFamily: "inherit", cursor: "pointer", background: "transparent", color: t.textSec, border: `1.5px solid ${dm ? "#444" : "#D4D0CA"}` }}>
            Hide
          </button>
        </div>
      </div>
    </section>
  );

  /* The archive's depth is deliberately NOT shown to readers. "0 days of older
     stories" reads like a fault rather than a feature, and a reader doesn't
     need to know how the pipes work — they just want the news. It is still
     tracked: /api/health reports daysStored and articlesStored, which is where
     to look if the archive ever stops filling. */

  return (
    <div style={{ fontFamily: "inherit", minHeight: "100vh", background: t.bg, color: t.text }}>
      <SiteIcons dark={darkMode} town={townChosen ? townSlug : null} />
      {showPicker && page === "feed" && <TownPicker dm={dm} onPick={chooseTown} onSkip={skipTown} />}
      {showInstallSheet && <InstallSheet dm={dm} onClose={() => setShowInstallSheet(false)} />}
      {/* ===== HEADER ===== */}
      <header style={{ background: t.headerBg, borderBottom: `1px solid ${dm ? "#1F1F1F" : "#E8E5E0"}`, zIndex: 100 }}>
        <div className="page-width header-inner" style={{ padding: "20px clamp(16px, 4vw, 24px) 16px" }}>

          {/* Top row: wordmark - capsules - search. The capsules sit in the middle
              with even space on both sides, and in the same spot on every page. */}
          <div className="header-top" style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 14, marginBottom: 14 }}>
            <Wordmark dm={dm} onClick={goHome} />
            <NavCapsules dm={dm} page={page} savedCount={bookmarks.length} onToggleDark={() => setDarkMode(!dm)} onGo={onGo} />
            <div className="header-search" style={{ flex: "0 1 480px", minWidth: "min(240px, 100%)", display: "flex", justifyContent: "flex-end", order: 3 }}>
              <div style={{ position: "relative", width: "100%", maxWidth: 480 }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={t.textMuted} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ position: "absolute", left: 14, top: "50%", transform: "translateY(-50%)" }}>
                  <circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" />
                </svg>
                <input
                  className="search-box"
                  style={{ "--focus-ring": dm ? "#7FD3A8" : "#2D6A4F", border: `1px solid ${t.inputBorder}`, borderRadius: 24, padding: "12px 18px 12px 44px", fontSize: 14, background: t.inputBg, color: t.text, width: "100%", outline: "none", fontFamily: "inherit", boxSizing: "border-box" }}
                  placeholder="Search articles..."
                  aria-label="Search articles"
                  value={searchQuery}
                  onChange={(e) => { if (page !== "feed") leaveView(); setSearchQuery(e.target.value); }}
                />
              </div>
            </div>
          </div>

          {/* Second row: Sources + Time + Active filters */}
          <div className={`filter-row${sourcesOpen ? " sources-open" : ""}`} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <button onClick={() => (page === "feed" ? setShowSources(!showSources) : setSourcesInView(!sourcesInView))} aria-expanded={sourcesOpen} style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "11px clamp(11px, 2.8vw, 16px)", borderRadius: 24, fontSize: "clamp(13px, 3.4vw, 15px)", fontWeight: 600, fontFamily: "inherit", cursor: "pointer", transition: "all 0.2s ease", whiteSpace: "nowrap",
              // Same look as the time capsules: solid green when on, outlined when off
              background: sourcesOpen ? "#2D6A4F" : "transparent",
              color: sourcesOpen ? "#FFF" : (dm ? "#7FD3A8" : "#2D6A4F"),
              border: `1.5px solid ${sourcesOpen ? "#2D6A4F" : (dm ? "#3E6B57" : t.inputBorder)}` }}>
              Sources
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transition: "transform 0.2s ease", transform: sourcesOpen ? "rotate(180deg)" : "rotate(0deg)" }}><polyline points="6 9 12 15 18 9" /></svg>
            </button>

            <div className="filter-divider" style={{ width: 1, height: 22, background: dm ? t.desc : t.border, margin: "0 4px" }} />

            {/* Filled in on the feed only: Editor's Picks, Saved and About
                aren't filtered by date. There the choice is only bolder, so
                the button keeps its width, and any of them opens the feed. */}
            {TIME_OPTIONS.map((opt) => {
              const chosen = timeFilter === opt, isActive = chosen && onFeed;
              return (
                <button key={opt} onClick={() => { leaveView(); setTimeFilter(opt); }} aria-pressed={isActive} style={{ padding: "11px clamp(9px, 2.6vw, 16px)", borderRadius: 24, fontSize: "clamp(13px, 3.4vw, 15px)", fontWeight: chosen ? 600 : 400, fontFamily: "inherit", cursor: "pointer", transition: "all 0.15s ease", whiteSpace: "nowrap", background: isActive ? "#2D6A4F" : "transparent", color: isActive ? "#FFF" : (dm ? t.desc : t.textSec), border: isActive ? "1.5px solid #2D6A4F" : "1.5px solid transparent" }}>
                  {opt.startsWith("This ") ? (<><span className="time-prefix">This </span>{opt.slice(5)}</>) : opt}
                </button>
              );
            })}

            {/* Active category pills with x */}
            {activeCats.length > 0 && (
              <>
                <div className="pill-divider" style={{ width: 1, height: 22, background: t.border, margin: "0 4px" }} />
                {activeCats.map((catLabel) => {
                  const cat = CATEGORIES.find((c) => c.label === catLabel);
                  const color = cat?.color || "#2D6A4F";
                  return (
                    <span key={catLabel} className="active-pill" style={{ fontSize: 14, fontWeight: 600, padding: "6px 10px 6px 14px", borderRadius: 16, display: "inline-flex", alignItems: "center", gap: 5, ...(dm ? { color: "#FFF", background: color } : { color: readableInk(color, 0.12), background: getCatTint(color, 0.12) }) }}>
                      <span style={{ fontSize: 15 }}>{cat?.icon}</span>
                      {catLabel}
                      {/* The padding makes the x easy to hit with a thumb; the
                          negative margin keeps the pill the size it was. */}
                      <button onClick={() => toggleCategory(catLabel)} aria-label={`Remove the ${catLabel} filter`} style={{ background: "none", border: "none", cursor: "pointer", fontSize: 16, color: dm ? "rgba(255,255,255,0.7)" : readableInk(color, 0.12), padding: "12px 14px 12px 10px", margin: "-12px -12px -12px -8px", minWidth: 40, justifyContent: "center", lineHeight: 1, display: "flex", alignItems: "center", opacity: 0.7 }}>{"×"}</button>
                    </span>
                  );
                })}
                {/* Clear pill: "Clear" for one filter, "Clear all" for several */}
                {activeCats.length > 0 && (
                  <button onClick={clearAllFilters} className={activeCats.length === 1 ? "clear-btn clear-one" : "clear-btn"} aria-label={activeCats.length > 1 ? "Clear all filters" : `Clear the ${activeCats[0]} filter`} style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "6px 14px", borderRadius: 20, fontSize: 14, fontWeight: 500, fontFamily: "inherit", cursor: "pointer", transition: "all 0.2s ease", background: "transparent", border: `1.5px solid ${dm ? "#4F4F4F" : "#D4D0CA"}`, color: t.textSec }}
                    onMouseEnter={(e) => { e.currentTarget.style.background = dm ? "#2A2A2A" : "#F0EDE8"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                    {activeCats.length > 1 ? "Clear all" : "Clear"}
                  </button>
                )}
              </>
            )}

            {/* Right side of the row: Editor's Picks, in the same red as the Saved
                button, so the site's two "your reading" places share a colour */}
            <button onClick={() => (showPicks ? goToFeed() : goTo("picks"))} aria-pressed={showPicks}
              style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 7, padding: "11px clamp(11px, 2.8vw, 16px)", borderRadius: 24, fontSize: "clamp(13px, 3.4vw, 15px)", fontWeight: 600, fontFamily: "inherit", cursor: "pointer", transition: "all 0.2s ease", whiteSpace: "nowrap",
                background: showPicks ? "#C0354A" : "transparent",
                color: showPicks ? "#FFF" : (dm ? "#F2788C" : "#C0354A"),
                border: `1.5px solid ${showPicks ? "#C0354A" : (dm ? "#6A3345" : "#D9A1AC")}` }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill={showPicks ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
              {PICKS_LABEL.startsWith("Editor's ") ? (<><span className="picks-prefix">Editor&apos;s </span>{PICKS_LABEL.slice(9)}</>) : PICKS_LABEL}
            </button>
          </div>

          {/* Sources panel. Place on the left, subject on the right.
              The publisher names that used to sit under each chip are gone —
              they were clutter, and now that categories belong to articles
              rather than publications they were misleading too. The full list
              of newsrooms lives on the About page. */}
          {sourcesOpen && (
            <div className="sources-panel" style={{ padding: "20px 0 8px", marginTop: 12, borderTop: `1px solid ${dm ? t.desc : t.border}`, display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 8 }}>
              {/* When there is no local tab there is no chip to hang the Change
                  control off, and the reader would be stuck with a town they
                  can't change. So it stands on its own instead. */}
              {!homeChip && (
                <button onClick={openPicker}
                  aria-label="Set your town"
                  style={{ display: "inline-flex", alignItems: "center", gap: 6, fontWeight: 600,
                    background: dm ? "#261D10" : "#F6ECD9",
                    border: `1.5px solid ${dm ? "#6B5226" : "#E0B978"}`,
                    color: dm ? "#E8C98A" : "#8A5A12",
                    borderRadius: 22, padding: "10px 14px", fontSize: 15, fontFamily: "inherit", cursor: "pointer", lineHeight: 1, whiteSpace: "nowrap" }}>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                  Set your town
                </button>
              )}
              {CATEGORIES.map((cat, catIdx) => {
                const isActive = activeCats.includes(cat.label);
                const prevCat = CATEGORIES[catIdx - 1];
                const showDivider = prevCat && prevCat.group !== cat.group;
                return (
                  <React.Fragment key={cat.label}>
                    {showDivider && <div className="cat-divider" style={{ width: 1.5, height: 26, background: dm ? t.desc : t.border, margin: "0 6px", borderRadius: 1 }} />}
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                      <button onClick={() => (isActive && !onFeed ? leaveView() : toggleCategory(cat.label))} aria-pressed={isActive} className="cat-chip" style={{ padding: "10px 14px", borderRadius: 22, fontSize: 15, whiteSpace: "nowrap", fontFamily: "inherit", cursor: "pointer", transition: "all 0.15s ease", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 6, lineHeight: 1, fontWeight: isActive ? 600 : 500,
                        background: isActive ? (dm ? cat.color : getCatTint(cat.color, 0.12)) : "transparent",
                        color: isActive ? (dm ? "#FFF" : readableInk(cat.color, 0.12)) : (dm ? "#D0CCC6" : t.textSec),
                        border: `1.5px solid ${isActive ? (dm ? cat.color : getCatTint(cat.color, 0.3)) : (dm ? "#3C3C3C" : t.border)}` }}>
                        <span className={cat.home ? undefined : "cat-icon"} aria-hidden="true" style={{ fontSize: 15, lineHeight: 1, display: "inline-flex", alignItems: "center" }}>{cat.icon}</span>
                        <span>{cat.label}</span>
                        {isActive && <span style={{ fontSize: 13, opacity: 0.6, marginLeft: 2 }}>{"×"}</span>}
                      </button>
                      {/* The local tab is the only one that can be changed — this is
                          where a reader swaps Newmarket for their own town. */}
                      {cat.home && (
                        <button onClick={openPicker} title="Change your town" className="change-town"
                          aria-label={`Change your town, currently ${homeChip}`}
                          /* Amber, so it reads as an action rather than as one more
                             category to filter by. It borrows the same warm palette
                             as the Subscription pill, so it is obviously not green
                             and still obviously part of this site. */
                          style={{ display: "inline-flex", alignItems: "center", gap: 5, fontWeight: 600,
                            background: dm ? "#261D10" : "#F6ECD9",
                            border: `1.5px solid ${dm ? "#6B5226" : "#E0B978"}`,
                            color: dm ? "#E8C98A" : "#8A5A12",
                            borderRadius: 22, padding: "10px 13px", fontSize: 14, fontFamily: "inherit", cursor: "pointer", lineHeight: 1, whiteSpace: "nowrap", transition: "all 0.15s ease" }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = dm ? "#352916" : "#F0E0C2"; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = dm ? "#261D10" : "#F6ECD9"; }}>
                          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4z"/></svg>
                          <span className="change-town-label">Change</span>
                        </button>
                      )}
                    </span>
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>
      </header>

      {page === "about" ? (
        <AboutPage darkMode={dm} homeLabel={homeChip} localFeeds={localGuess.feeds} />
      ) : page === "bookmarks" ? (
        <BookmarksPage bookmarks={bookmarks} onRemove={toggleBookmark} darkMode={dm} />
      ) : (
      <>
      {/* ===== MAIN CONTENT ===== */}
      {/* At least a screen tall, so the footer starts below the fold: while
          the stories load, the short loading cards left the footer on screen,
          and it jumped away when the stories arrived (a layout shift). */}
      <main className="page-width feed-main" style={{ padding: "28px clamp(16px, 4vw, 24px) 64px", minHeight: "100vh" }}>
        {pageTown && !showPicks && (
          <h2 style={{ fontFamily: "'Georgia', serif", fontSize: 22, fontWeight: 700, margin: "0 0 6px", color: t.text }}>{resolveTown(pageTown).townName} news</h2>
        )}
        {/* What's showing, and when it was last updated. The Updated button
            loads the latest stories: an iPhone Home Screen app has no
            pull-to-refresh and no reload button. Editor's Picks isn't
            filtered by place, so it doesn't name one. */}
        <div style={{ marginBottom: 20, fontSize: 13, color: t.textSec, fontWeight: 400, letterSpacing: "0.2px", textTransform: "none", display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 10px" }}>
          <span>
            {!showPicks && (showLoading || waiting)
              ? (waiting ? `Loading ${timeFilter.toLowerCase()}’s stories…` : "Loading stories…")
              : <>Showing {visibleArticles.length}{hasMore ? ` of ${filtered.length}` : ""} {showPicks ? "pick" : "article"}{filtered.length !== 1 ? "s" : ""} {"·"} {showPicks ? PICKS_LABEL : showingFallback ? "most recent" : timeFilter.toLowerCase()}
                {!showPicks && activeCats.length > 0 && ` · ${activeCats.join(", ")}`}</>}
          </span>
          {!showPicks && fetchedAt && !showLoading && (
            <button onClick={() => { setRefreshing(true); setReloadKey((k) => k + 1); }} disabled={refreshing}
              aria-label={refreshing ? "Updating stories" : `Load the latest stories, updated ${timeAgo(fetchedAt, renderNow)}`}
              style={{ display: "inline-flex", alignItems: "center", gap: 5, minHeight: 32, padding: "4px 11px", borderRadius: 16, fontSize: 13, fontFamily: "inherit", cursor: refreshing ? "default" : "pointer", background: "transparent", color: dm ? "#7FD3A8" : "#2D6A4F", border: `1px solid ${dm ? "#3E6B57" : "#CDE3D7"}` }}>
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={refreshing ? "spin" : undefined}><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" /></svg>
              {refreshing ? "Updating…" : `Updated ${timeAgo(fetchedAt, renderNow)}`}
            </button>
          )}
          {!showPicks && !showLoading && hydrated && (
            <button onClick={shareView} aria-label="Share this page" className="share-view"
              style={{ display: "inline-flex", alignItems: "center", gap: 5, minHeight: 32, padding: "4px 11px", borderRadius: 16, fontSize: 13, fontFamily: "inherit", cursor: "pointer", background: "transparent", color: dm ? "#7FD3A8" : "#2D6A4F", border: `1px solid ${dm ? "#3E6B57" : "#CDE3D7"}` }}>
              {shareIcon}
              Share
            </button>
          )}
        </div>

        {showPicks && (
          <div role="note" style={{ marginBottom: 20, padding: "12px 16px", borderRadius: 10, fontSize: 14, lineHeight: 1.55, background: dm ? "#24151B" : "#FCF0F2", border: `1px solid ${dm ? "#4A2634" : "#F0D0D7"}`, color: t.text }}>
            <strong>{PICKS_LABEL}</strong> are stories chosen by Debrief.TO as worth reading in full.
          </div>
        )}

        {/* A story someone shared with this reader, at the top (see share.js) */}
        {!showPicks && sharedStory?.state === "found" && sharedStory.article && (() => {
          const a = sharedStory.article;
          return (
            <section aria-label={`Shared with you: ${a.title}`} className="shared-story"
              style={{ marginBottom: 24, padding: "16px 18px", borderRadius: 14, background: dm ? "#14201A" : "#EEF5F1", border: `1.5px solid ${dm ? "#2A4234" : "#CDE3D7"}` }}>
              <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: "2px 8px", marginBottom: 6, fontSize: 12, fontWeight: 700, letterSpacing: "0.5px", textTransform: "uppercase", color: dm ? "#7FD3A8" : "#2D6A4F" }}>
                <span>Shared with you</span>
                <span aria-hidden="true" style={{ color: t.textMuted }}>{"·"}</span>
                <span style={{ color: t.textSec }}>{a.source}</span>
                {a.pubDate && <span style={{ color: t.textSec, fontWeight: 500, textTransform: "none", letterSpacing: 0 }}>{"·"} {timeAgo(a.pubDate, renderNow)}</span>}
              </div>
              <a href={a.link} target="_blank" rel="noopener" style={{ textDecoration: "none", color: "inherit" }}>
                <h3 style={{ fontFamily: "'Georgia', serif", fontSize: 19, fontWeight: 700, lineHeight: 1.35, margin: "0 0 6px", color: t.title, letterSpacing: "-0.3px" }}>{a.title}</h3>
              </a>
              {a.description && <p style={{ fontSize: 14, lineHeight: 1.6, color: t.desc, margin: "0 0 12px" }}>{a.description}</p>}
              <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                <a href={a.link} target="_blank" rel="noopener"
                  style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 20, fontSize: 13, fontWeight: 600, textDecoration: "none", background: "#2D6A4F", color: "#FFF", border: "1.5px solid #2D6A4F" }}>
                  Read it at {a.source}
                </a>
                <button onClick={closeShared}
                  style={{ padding: "8px 14px", borderRadius: 20, fontSize: 13, fontWeight: 500, fontFamily: "inherit", cursor: "pointer", background: "transparent", color: t.textSec, border: `1.5px solid ${dm ? "#444" : "#D4D0CA"}` }}>
                  Close
                </button>
              </div>
            </section>
          );
        })()}
        {!showPicks && sharedStory?.state === "gone" && (
          <div role="status" className="shared-gone" style={{ marginBottom: 20, padding: "12px 16px", borderRadius: 10, fontSize: 14, lineHeight: 1.5, background: dm ? "#14201A" : "#EEF5F1", border: `1px solid ${dm ? "#2A4234" : "#CDE3D7"}`, color: t.text, display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
            <span style={{ flex: 1, minWidth: 200 }}>The story shared with you has left our feed: we keep about a month of news. Here&apos;s the latest instead.</span>
            <button onClick={closeShared} style={{ padding: "6px 12px", borderRadius: 16, fontSize: 13, fontFamily: "inherit", cursor: "pointer", background: "transparent", color: t.textSec, border: `1px solid ${dm ? "#444" : "#D4D0CA"}` }}>Close</button>
          </div>
        )}

        {!searchQuery && !showPicks && (() => {
          /* Council boxes: the reader's own town when the feed is unfiltered or
             their town's chip is on; Toronto's when the Toronto chip is on.
             When nothing is coming up, the box stays and says so, but only
             after the town's calendar actually answered (checkedAt), and only
             for the next 7 days, though it looked three weeks ahead: meetings
             can be added at short notice, and the box never promises more
             than the calendar showed when it was read. A calendar that didn't
             answer hides the town's box rather than claim it is empty. */
          const boxes = [];
          const homeBoxWanted = activeCats.length === 0 || activeCats.includes(homeChip);
          const homePortal = homeIsToronto ? TORONTO_PORTAL : councilPortal(home.townName);
          if (council.pending && homePortal && homeBoxWanted) boxes.push({ town: home.townName, portal: homePortal, meetings: [], pending: true });
          // A calendar that says why it has nothing (council.note) is shown too.
          // Toronto's box stays even when its calendar didn't answer, as it
          // does for anyone with the Toronto tab on (below).
          else if ((council.meetings.length > 0 || council.checkedAt || council.note || (homeIsToronto && council.town)) && homeBoxWanted) boxes.push({ ...council, showEmpty: false });
          if (wantToronto && torontoCouncil?.available && !homeIsToronto) boxes.push({ ...torontoCouncil, showEmpty: true });
          return boxes.map((box) => (
            <section key={box.town} className="council-box" aria-label={`Coming up at ${box.town} council`} style={{ marginBottom: 24, padding: "16px 18px", borderRadius: 12, background: dm ? "#121A1E" : "#F3F7FA", border: `1px solid ${dm ? "#24363F" : "#D6E4EC"}` }}>
              <div className="council-head" style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "4px 12px", flexWrap: "wrap", marginBottom: 10 }}>
                <p className="council-title" style={{ margin: 0, fontSize: 15, fontWeight: 700, color: t.text }}>
                  <span className="council-title-prefix">Coming up at </span>
                  {/* On a phone, a name like Alnwick/Haldimand can break after its slash */}
                  {box.town.split("/").map((part, i) => <React.Fragment key={i}>{i > 0 && <>/<wbr /></>}{part}</React.Fragment>)} council
                </p>
                <span className="council-label" style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.6px", color: t.textSec }}>
                  Official agendas · not news
                </span>
                {/* Phones only (globals.css): the box is this one line until tapped */}
                <button className="council-toggle" onClick={() => setCouncilOpen((o) => ({ ...o, [box.town]: !o[box.town] }))}
                  aria-expanded={!!councilOpen[box.town]} aria-controls={`council-${box.town.replace(/[^a-z0-9]+/gi, "-")}`}
                  style={{ marginLeft: "auto", alignItems: "center", gap: 6, minHeight: 36, padding: "6px 12px", borderRadius: 18, fontSize: 13, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", background: dm ? "#1B272D" : "#FFFFFF", color: dm ? "#7FB8E0" : "#1A5E8A", border: `1px solid ${dm ? "#2F4551" : "#C5D9E6"}` }}>
                  {box.pending ? "Checking…"
                    : box.meetings.length ? `${box.meetings.length} meeting${box.meetings.length === 1 ? "" : "s"}`
                    : box.checkedAt ? "None this week" : "Details"}
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ transition: "transform 0.2s ease", transform: councilOpen[box.town] ? "rotate(180deg)" : "none" }}><polyline points="6 9 12 15 18 9" /></svg>
                </button>
              </div>
              <div id={`council-${box.town.replace(/[^a-z0-9]+/gi, "-")}`} className={`council-body${councilOpen[box.town] ? " is-open" : ""}`}>
              <span className="council-label-inline" style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.6px", color: t.textSec, marginBottom: 8 }}>
                Official agendas · not news
              </span>
              {box.pending ? (
                <p style={{ margin: 0, fontSize: 14, color: t.textSec }}>Checking the meeting calendar…</p>
              ) : box.meetings.length === 0 ? (
                box.checkedAt ? (
                  <p style={{ margin: 0, fontSize: 14, color: t.textSec }}>
                    No meetings posted for the next 7 days.{" "}
                    <span style={{ fontSize: 13 }}>{checkedNote(box.checkedAt)}</span>
                  </p>
                ) : (
                  <p style={{ margin: 0, fontSize: 14, color: t.textSec }}>{box.note || "The meeting calendar didn\u2019t load just now."}</p>
                )
              ) : (
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
                  {box.meetings.map((m) => (
                    <li key={m.start + m.name} style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", gap: "2px 10px", fontSize: 14, lineHeight: 1.45, color: t.text }}>
                      <span style={{ fontWeight: 600 }}>{m.name}</span>
                      <span style={{ color: t.textSec }}>{m.when.replace(/, \d{4} @/, " ·").replace(/, \d{4}$/, "")}</span>
                      {m.agenda
                        ? <a href={m.agenda} target="_blank" rel="noopener" className="council-link" style={{ color: dm ? "#7FB8E0" : "#1A5E8A", fontWeight: 600, textDecoration: "underline" }}>{m.linkLabel || "Agenda"}</a>
                        : <span style={{ color: t.textSec, fontSize: 13 }}>Agenda not posted yet</span>}
                    </li>
                  ))}
                </ul>
              )}
              {box.portal && (
                <a href={box.portal} target="_blank" rel="noopener" className="council-link" style={{ marginTop: 6, fontSize: 13, color: dm ? "#7FB8E0" : "#1A5E8A" }}>
                  All meetings, minutes and video on {box.town === "Toronto" ? "the City of Toronto" : "the town"}&apos;s site →
                </a>
              )}
              </div>
            </section>
          ));
        })()}

        {/* Part of the stories, and the rest didn't come */}
        {(onlySome || partial) && feedError && articles.length > 0 && !showPicks && (
          <div role="alert" style={{ marginBottom: 20, padding: "12px 16px", borderRadius: 10, fontSize: 14, lineHeight: 1.5, background: dm ? "#261D10" : "#F6ECD9", border: `1px solid ${dm ? "#4A381E" : "#E8D5B0"}`, color: t.text, display: "flex", alignItems: "center", flexWrap: "wrap", gap: "8px 14px" }}>
            <span style={{ flex: "1 1 240px" }}>Some of {timeFilter.toLowerCase()}&rsquo;s stories are missing here. {feedError}</span>
            <button onClick={() => setReloadKey((k) => k + 1)} style={{ padding: "8px 16px", borderRadius: 20, fontSize: 14, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", background: "#2D6A4F", color: "#FFF", border: "none" }}>
              Try again
            </button>
          </div>
        )}

        {(showLoading || (waiting && filtered.length === 0)) && !showPicks ? (
          <div style={gridStyle}>
            {[...Array(6)].map((_, i) => (
              <div key={i} style={{ background: t.cardBg, border: `1px solid ${t.cardBorder}`, borderRadius: 10, overflow: "hidden" }}>
                <div style={{ padding: "20px" }}>
                  <div style={{ background: t.skeleton, borderRadius: 8, height: 14, width: "40%", marginBottom: 12 }} />
                  <div style={{ background: t.skeleton, borderRadius: 8, height: 22, width: "95%", marginBottom: 8 }} />
                  <div style={{ background: t.skeleton, borderRadius: 8, height: 22, width: "70%", marginBottom: 16 }} />
                  <div style={{ background: t.skeleton, borderRadius: 8, height: 14, width: "100%", marginBottom: 6 }} />
                  <div style={{ background: t.skeleton, borderRadius: 8, height: 14, width: "80%" }} />
                </div>
              </div>
            ))}
          </div>
        ) : feedError && articles.length === 0 && !showPicks ? (
          <div role="alert" style={{ textAlign: "center", padding: "64px 24px", background: t.cardBg, borderRadius: 10, border: `1px solid ${t.cardBorder}`, display: "flex", flexDirection: "column", alignItems: "center" }}>
            <p style={{ fontSize: 18, fontFamily: "'Georgia', serif", fontWeight: 600, color: t.text }}>Couldn&apos;t load the news right now</p>
            <p style={{ fontSize: 14, color: t.textSec, marginTop: 6, maxWidth: 420, lineHeight: 1.5 }}>{feedError}</p>
            <button onClick={() => setReloadKey((k) => k + 1)} style={{ marginTop: 18, padding: "9px 18px", borderRadius: 8, fontSize: 14, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", background: "#2D6A4F", color: "#FFF", border: "1.5px solid #2D6A4F" }}>
              Try again
            </button>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ textAlign: "center", padding: "64px 24px", background: t.cardBg, borderRadius: 10, border: `1px solid ${t.cardBorder}`, display: "flex", flexDirection: "column", alignItems: "center" }}>
            <p style={{ fontSize: 18, fontFamily: "'Georgia', serif", fontWeight: 600, color: t.text }}>{showPicks ? "No picks right now" : "No articles found"}</p>
            <p style={{ fontSize: 14, color: t.textSec, marginTop: 6, maxWidth: 440, lineHeight: 1.6 }}>
              {showPicks
                ? "New picks are added from time to time. Check back soon."
                : activePlaces.length > 0 && activeTopics.length > 0
                ? `No ${activeTopics.join(" or ")} stories from ${activePlaces.join(" or ")} right now.`
                : activeCats.length > 0
                ? "Nothing matches these filters yet. Topic tabs fill up more slowly than place tabs, because a story only earns a topic when the publisher's own section or headline makes it clear."
                : "Try a different search term."}
            </p>
            {!showPicks && activePlaces.length > 0 && activeTopics.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 10, marginTop: 18 }}>
                <button onClick={() => setFilters(activePlaces)}
                  style={{ padding: "10px 18px", borderRadius: 22, fontSize: 14, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", background: "#2D6A4F", color: "#FFF", border: "none" }}>
                  Show all {activePlaces.join(" and ")} stories
                </button>
                <button onClick={() => setFilters(activeTopics)}
                  style={{ padding: "10px 18px", borderRadius: 22, fontSize: 14, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", background: "transparent", color: dm ? "#7FD3A8" : "#2D6A4F", border: `1.5px solid ${dm ? "#7FD3A8" : "#2D6A4F"}` }}>
                  Show {activeTopics.join(" and ")} from everywhere
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
          {showingFallback && (
            <div role="status" style={{ marginBottom: 20, padding: "12px 16px", borderRadius: 10, fontSize: 14, lineHeight: 1.5, background: dm ? "#14201A" : "#EEF5F1", border: `1px solid ${dm ? "#2A4234" : "#CDE3D7"}`, color: t.text }}>
              Nothing new {timeFilter === "Today" ? "in the last 24 hours" : timeFilter === "This Week" ? "in the last 7 days" : "in the last 31 days"}
              {searchQuery ? " for this search" : ""}. Here are the most recent articles instead.
            </div>
          )}
          {/* Each story's headline is an h3; this names the list they sit in, so
              the page's headings go h1, h2, h3 for screen readers. */}
          <h2 className="sr-only">{showPicks ? PICKS_LABEL : "Stories"}</h2>
          <div style={gridStyle}>
            {visibleArticles.map((article, i) => (
              <React.Fragment key={article.link + i}>
              <div style={{ background: t.cardBg, border: `1px solid ${t.cardBorder}`, borderRadius: 14, overflow: "hidden", display: "flex", flexDirection: "column", transition: "transform 0.25s ease, box-shadow 0.25s ease", cursor: "default", position: "relative", boxShadow: dm ? "0 2px 8px rgba(0,0,0,0.2)" : "0 1px 4px rgba(0,0,0,0.04)" }}
                onPointerEnter={(e) => { if (e.pointerType !== "mouse") return; e.currentTarget.style.transform = "translateY(-3px)"; e.currentTarget.style.boxShadow = dm ? "0 12px 32px rgba(0,0,0,0.35)" : "0 12px 32px rgba(0,0,0,0.08)"; }}
                onPointerLeave={(e) => { if (e.pointerType !== "mouse") return; e.currentTarget.style.transform = "translateY(0)"; e.currentTarget.style.boxShadow = dm ? "0 2px 8px rgba(0,0,0,0.2)" : "0 1px 4px rgba(0,0,0,0.04)"; }}
              >
                {/* Translucent background image (see firstRow) */}
                {article.image && (
                  <img
                    src={cardImage(article.image)}
                    alt=""
                    loading={i < firstRow ? "eager" : "lazy"}
                    fetchPriority={i < firstRow ? "high" : undefined}
                    decoding="async"
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      opacity: dm ? 0.14 : 0.18,
                      pointerEvents: "none",
                      zIndex: 0,
                    }}
                  />
                )}
                <div style={{ height: 3, borderRadius: "3px 3px 0 0", width: "100%", background: article.sourceColor, position: "relative", zIndex: 1 }} />
                <div style={{ padding: "20px 24px 22px", flex: 1, display: "flex", flexDirection: "column", position: "relative", zIndex: 1 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                    <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap", marginBottom: 10, flex: 1 }}>
                      <span style={{ display: "inline-block", width: 7, height: 7, borderRadius: "50%", background: dm ? lightenForDark(article.sourceColor) : article.sourceColor, marginRight: 7 }} />
                      <span style={{ fontSize: 12, fontWeight: 600, color: dm ? lightenForDark(article.sourceColor) : readableInk(article.sourceColor), textTransform: "uppercase", letterSpacing: "0.5px" }}>{article.source}</span>
                      {/* Up to two, because an article genuinely can be both —
                          a highway's environmental assessment is Environment
                          and Urbanism & Transit. Showing only the first made
                          the tagging look wrong when it wasn't. */}
                      {(article.topics || []).slice(0, 2).map((tp) => (
                        <React.Fragment key={tp}>
                          <span style={{ margin: "0 6px", color: t.textMuted, fontSize: 12 }}>{"·"}</span>
                          <span style={{ fontSize: 12, color: t.textMuted, fontWeight: 400 }}>{tp}</span>
                        </React.Fragment>
                      ))}
                      {article.opinion && (
                        <span title="Commentary, not straight reporting" style={{ marginLeft: 8, fontSize: 12, fontWeight: 600, letterSpacing: "0.3px", textTransform: "uppercase", padding: "2px 7px", borderRadius: 10, color: dm ? "#A9B7D0" : "#44506B", background: dm ? "#171C25" : "#EDF0F6", border: `1px solid ${dm ? "#2E3746" : "#D6DDE9"}` }}>
                          Opinion
                        </span>
                      )}
                      {article.republishedFrom && (() => {
                        const style = { marginLeft: 8, fontSize: 12, fontWeight: 600, letterSpacing: "0.3px", textTransform: "uppercase", padding: "2px 7px", borderRadius: 10, color: dm ? "#C9C3BA" : "#5F5A54", background: dm ? "#1C1B19" : "#F2F0EC", border: `1px solid ${dm ? "#37342F" : "#DEDAD3"}`, textDecoration: "none" };
                        const text = `Republished from ${article.republishedFrom}`;
                        return article.republishedLink
                          ? <a href={article.republishedLink} target="_blank" rel="noopener" title={`Written by ${article.republishedFrom}. Open the original`} style={{ ...style, display: "inline-flex", alignItems: "center", minHeight: 24, boxSizing: "border-box" }}>{text}</a>
                          : <span title={`Written by ${article.republishedFrom}, carried by ${article.source}`} style={style}>{text}</span>;
                      })()}
                      {article.paywall && (
                        <span title="This article needs a subscription" style={{ marginLeft: 8, fontSize: 12, fontWeight: 600, letterSpacing: "0.3px", textTransform: "uppercase", padding: "2px 7px", borderRadius: 10, color: dm ? "#E0B978" : "#8A5A12", background: dm ? "#261D10" : "#F6ECD9", border: `1px solid ${dm ? "#4A381E" : "#E8D5B0"}` }}>
                          Subscription
                        </span>
                      )}
                    </div>
                    <span style={{ display: "flex", flexShrink: 0, margin: "-8px -10px -8px 0" }}>
                    {/* Shares a link to this story on Debrief.TO (share.js) */}
                    {!showPicks && hydrated && (
                      <button onClick={() => shareStory(article)} aria-label={`Share "${article.title}"`} className="share-story"
                        style={{ background: "none", border: "none", cursor: "pointer", padding: "12px 8px", display: "flex", alignItems: "center", color: t.textMuted }}>
                        {shareIcon}
                      </button>
                    )}
                    <button onClick={() => toggleBookmark(article)} aria-label={isBookmarked(article) ? `Remove "${article.title}" from saved` : `Save "${article.title}" to read later`}
                      style={{ background: "none", border: "none", cursor: "pointer", padding: "12px", flexShrink: 0, transition: "color 0.15s ease", display: "flex", alignItems: "center", color: isBookmarked(article) ? "#E63956" : t.textMuted }}>
                      <svg width="16" height="16" viewBox="0 0 24 24" fill={isBookmarked(article) ? "#E63956" : "none"} stroke={isBookmarked(article) ? "#2B2D5B" : "currentColor"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/></svg>
                    </button>
                    </span>
                  </div>
                  {/* rel="noopener" without "noreferrer", so the newsroom's own
                      statistics show readers arriving from debrief.to (the
                      Referrer-Policy header limits that to the site's name). */}
                  <a href={article.link} target="_blank" rel="noopener" style={{ textDecoration: "none", color: "inherit", flex: 1, display: "flex", flexDirection: "column" }}>
                    <h3 style={{ fontFamily: "'Georgia', serif", fontSize: 17, fontWeight: 600, lineHeight: 1.4, marginBottom: 8, color: t.title, letterSpacing: "-0.3px" }}>{article.title}</h3>
                    <p style={{ fontSize: 14, lineHeight: 1.65, color: t.desc, flex: 1, marginBottom: 14 }}>{article.description}</p>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: `1px solid ${dm ? "#2A2A2A" : "#F0EDE8"}`, paddingTop: 14, marginTop: "auto" }}>
                      <span style={{ fontSize: 12, color: t.textMuted }}>{timeAgo(article.pubDate, renderNow)}</span>
                      <span style={{ fontSize: 13, fontWeight: 600, color: dm ? "#7FD3A8" : "#2D6A4F", display: "flex", alignItems: "center", gap: 4, letterSpacing: "0.2px" }}>
                        Read<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="9 18 15 12 9 6" /></svg>
                      </span>
                    </div>
                  </a>
                  {/* When several newsrooms covered the same story, that is
                      itself worth knowing — so the story appears once, says
                      who else was on it, and links to each of their versions.
                      Outside the card's link, since a link can't hold links. */}
                  {article.alsoCoveredBy?.length > 0 && (
                    <p style={{ fontSize: 12, color: t.textMuted, lineHeight: 1.5, margin: "12px 0 0", display: "flex", alignItems: "baseline", gap: 6 }}>
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0, alignSelf: "center" }} aria-hidden="true"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
                      <span>
                        Also covered by{" "}
                        {(article.alsoLinks || article.alsoCoveredBy.map((source) => ({ source }))).map((x, k, all) => (
                          <React.Fragment key={x.source}>
                            {x.link
                              ? <a href={x.link} target="_blank" rel="noopener" aria-label={`${x.source}'s version of this story`} style={{ color: "inherit", textDecoration: "underline", textUnderlineOffset: 2 }}>{x.source}</a>
                              : x.source}
                            {k < all.length - 1 ? ", " : ""}
                          </React.Fragment>
                        ))}
                      </span>
                    </p>
                  )}
                </div>
              </div>
              {/* The featured pick after the first row (three cards on a
                  computer), or after the last story if there are fewer */}
              {i === Math.min(2, visibleArticles.length - 1) && pickCardEl}
              {/* After the first four stories, so the news always comes first */}
              {i === 3 && installCardEl}
              </React.Fragment>
            ))}
          </div>
          </>
        )}

        {/* More stories, on request (see PAGE_SIZE) */}
        {!showLoading && hasMore && (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "28px 0 8px" }}>
            <button onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
              style={{ padding: "12px 24px", borderRadius: 24, fontSize: 15, fontWeight: 600, fontFamily: "inherit", cursor: "pointer", background: dm ? "#2D6A4F" : "#2D6A4F", color: "#FFF", border: "none" }}>
              Show {Math.min(PAGE_SIZE, filtered.length - visibleCount)} more stories
            </button>
            <span style={{ fontSize: 13, color: t.textMuted }}>
              {waiting && !showPicks ? "Loading more…" : `Showing ${visibleCount} of ${filtered.length}`}
            </span>
          </div>
        )}
        {!showLoading && !waiting && !hasMore && filtered.length > PAGE_SIZE && (
          <div style={{ display: "flex", justifyContent: "center", padding: "24px 0" }}>
            <span style={{ fontSize: 13, color: t.textMuted }}>You&apos;re all caught up ✓</span>
          </div>
        )}

        {/* Past picks: each pick moves here PICKS_DAYS days after it was published
            (or after its own end date), as a plain list of links, newest first */}
        {past.length > 0 && (
          <section aria-labelledby="past-picks" style={{ marginTop: 40 }}>
            <h2 id="past-picks" style={{ fontFamily: "'Georgia', serif", fontSize: 20, fontWeight: 700, margin: "0 0 4px", color: t.text }}>Past picks</h2>
            <p style={{ fontSize: 13, color: t.textSec, margin: "0 0 14px" }}>Earlier {PICKS_LABEL}, newest first.</p>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, background: t.cardBg, border: `1px solid ${t.cardBorder}`, borderRadius: 10 }}>
              {past.map((p, i) => (
                <li key={p.url} style={{ padding: "14px 18px", borderTop: i ? `1px solid ${t.cardBorder}` : "none" }}>
                  <a href={p.url} target="_blank" rel="noopener" style={{ fontFamily: "'Georgia', serif", fontSize: 16, fontWeight: 600, lineHeight: 1.35, color: t.text, textDecoration: "none" }}>{p.title}</a>
                  <div style={{ fontSize: 13, color: t.textSec, marginTop: 4 }}>
                    {p.source} {"·"} {new Date(p.published).toLocaleDateString("en-CA", { year: "numeric", month: "long", day: "numeric", timeZone: "America/Toronto" })}
                    {p.paywall ? " · Subscribers" : ""}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>

      {/* "Link copied", after sharing where there's no share menu */}
      <div role="status" aria-live="polite" style={{ position: "fixed", left: "50%", bottom: "max(24px, env(safe-area-inset-bottom))", transform: "translateX(-50%)", zIndex: 60, pointerEvents: "none" }}>
        {toast && <span style={{ display: "inline-block", padding: "10px 18px", borderRadius: 20, fontSize: 14, fontWeight: 500, background: dm ? "#E8E4DE" : "#1A1A1A", color: dm ? "#1A1A1A" : "#FFF", boxShadow: "0 6px 20px rgba(0,0,0,0.25)" }}>{toast}</span>}
      </div>

      {/* ===== FOOTER ===== */}
      {showTop && !showPicker && (
        <button onClick={backToTop} aria-label="Back to top" title="Back to top" className="back-to-top"
          style={{ position: "fixed", right: "max(16px, env(safe-area-inset-right))", bottom: "max(16px, env(safe-area-inset-bottom))", zIndex: 50, width: 48, height: 48, borderRadius: 24, display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", background: "#2D6A4F", color: "#FFF", border: "1.5px solid #2D6A4F", boxShadow: dm ? "0 4px 14px rgba(0,0,0,0.5)" : "0 4px 14px rgba(0,0,0,0.15)" }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><line x1="12" y1="19" x2="12" y2="5" /><polyline points="5 12 12 5 19 12" /></svg>
        </button>
      )}
      <footer style={{ borderTop: `1px solid ${dm ? "#1F1F1F" : "#E8E5E0"}`, padding: "36px 24px", textAlign: "center", background: t.headerBg }}>
        <p style={{ fontSize: 12, color: t.textMuted, maxWidth: 560, margin: "0 auto 12px", lineHeight: 1.7, letterSpacing: "0.1px" }}>
          Debrief.TO gathers headlines from independent and local newsrooms and links straight back to them.
          All content belongs to the newsroom that reported it — click through to read it there, and subscribe if you can.
        </p>
        <div className="footer-links" style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "0 16px" }}>
          <button onClick={() => goTo("about")} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: 600, color: dm ? "#7FD3A8" : "#2D6A4F" }}>
            About Debrief.TO
          </button>
          <a href="/privacy" style={{ fontSize: 12, fontWeight: 600, color: dm ? "#7FD3A8" : "#2D6A4F", textDecoration: "none" }}>
            Privacy
          </a>
          <a href={FEEDBACK_URL} target="_blank" rel="noopener" style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, fontWeight: 600, color: dm ? "#7FD3A8" : "#2D6A4F", textDecoration: "none" }}>
            Feedback
            <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>
          </a>
          {install.platform && (
            <button onClick={startInstall} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", fontFamily: "inherit", fontSize: 12, fontWeight: 600, color: dm ? "#7FD3A8" : "#2D6A4F" }}>
              Add to Home Screen
            </button>
          )}
        </div>
      </footer>
      </>
      )}
    </div>
  );
}

const gridStyle = {
  display: "grid",
  // min() keeps a single card from being wider than a phone screen
  gridTemplateColumns: "repeat(auto-fill, minmax(min(320px, 100%), 1fr))",
  gap: 24,
};
