/* Council meetings from CivicWeb portals (app/lib/civicweb.js). The shape of
   the answer is from a real portal; the towns and dates are made up. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { civicwebMeetings, spokenTime } from "../app/lib/civicweb.js";
import { ESCRIBE, CIVICWEB, councilPortal, councilSource } from "../app/lib/councils.js";
import { pickerOptions } from "../app/lib/towns.js";

const base = "https://example.civicweb.net";
const now = Date.UTC(2026, 0, 20, 17, 0);   // noon in Toronto, January 20
const row = (o) => ({ ExternalCalendar: false, Id: 1, MeetingLocation: "Council Chambers", Published: false, TypeId: 20, VideoIcon: "", ...o });

test("upcoming meetings, soonest first, without the date in their names", () => {
  const out = civicwebMeetings([
    row({ Id: 12, Name: "20260127 - Council - 27 Jan 2026", MeetingDateTime: "2026-01-27 18:30" }),
    row({ Id: 11, Name: "Work Session - CIAC - Jan 22 2026", MeetingDateTime: "2026-01-22 14:00", MeetingLocation: "Utilities ", Published: true }),
    row({ Id: 9, Name: "Council - Jan 13 2026", MeetingDateTime: "2026-01-13 18:30", Published: true }),
    row({ Id: 13, Name: "Planning &amp; Zoning - CANCELLED - Jan 23 2026", MeetingDateTime: "2026-01-23 09:00" }),
  ], base, now);
  assert.deepEqual(out.map((m) => m.name), ["Work Session - CIAC", "Council"]);
  assert.equal(out[0].when, "Thursday, January 22, 2026 @ 2:00 PM");
  assert.equal(out[0].where, "Utilities");
  assert.equal(out[0].agenda, `${base}/Portal/MeetingInformation.aspx?Org=Cal&Id=11`);
  assert.equal(out[1].agenda, null, "an agenda that isn't out yet isn't linked");
});

test("the date goes from a meeting's name, however a town writes it", () => {
  const name = (n) => civicwebMeetings([row({ Name: n, MeetingDateTime: "2026-02-09 17:00" })], base, now)[0].name;
  assert.equal(name("Regular Council - 09 Feb 2026 - Zoom ID 844 1570 0375"), "Regular Council");
  assert.equal(name("Council Meeting 1-2026 | 09 Feb 2026"), "Council Meeting 1-2026");
  assert.equal(name("02 09 2026 Special Committee of the Whole Meeting (Budget)"), "Special Committee of the Whole Meeting (Budget)");
  assert.equal(name("Budget 2026"), "Budget 2026");
});

test("a meeting with no time set shows its date only, and stays all that day", () => {
  const [m] = civicwebMeetings([row({ Name: "Parks & Trails", MeetingDateTime: "2026-01-20 00:00" })], base, now);
  assert.equal(m.name, "Parks & Trails");
  assert.equal(m.when, "Tuesday, January 20, 2026");
});

test("times in words, and answers that aren't a list", () => {
  assert.equal(spokenTime("2026-07-01 00:30"), "Wednesday, July 1, 2026 @ 12:30 AM");
  assert.equal(spokenTime("2026-07-01 12:00"), "Wednesday, July 1, 2026 @ 12:00 PM");
  assert.equal(spokenTime(""), "");
  assert.deepEqual(civicwebMeetings(null, base, now), []);
});

test("every town with a council portal is a town on the site, on one system only", () => {
  const towns = new Set(pickerOptions().map((t) => t.townName || t.town || t.name || t.label));
  for (const name of [...Object.keys(ESCRIBE), ...Object.keys(CIVICWEB)]) assert.ok(towns.has(name), `${name} isn't a town in the picker`);
  assert.deepEqual(Object.keys(CIVICWEB).filter((n) => ESCRIBE[n]), []);
  assert.equal(councilPortal("Brock"), "https://pub-townshipofbrock.escribemeetings.com");
  assert.equal(councilSource("Bancroft").system, "civicweb");
  assert.equal(councilPortal("Nowhere"), null);
});
