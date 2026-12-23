/* Council meetings from eSCRIBE portals (app/lib/escribe.js). The entries are
   real ones, from December 2026. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { escribeMeetings } from "../app/lib/escribe.js";

const base = "https://pub-example.escribemeetings.com";
const now = Date.UTC(2026, 11, 23, 19, 0);   // 2 p.m. in Toronto, December 23
const row = (o) => ({ MeetingName: "Council Meeting", StartDate: "2027/01/05 18:00:00", FormattedStart: "x", Location: "Council Chambers", Description: null, HasAgenda: false, ...o });

test("what's coming up, soonest first, with its agenda", () => {
  const out = escribeMeetings([
    row({ MeetingName: "Committee of the Whole", StartDate: "2027/01/12 14:00:00" }),
    row({ MeetingName: "Mayor&#39;s Youth Advisory Committee", StartDate: "2026/12/23 19:00:04", Location: "City Hall<br>Room 2", HasAgenda: true,
      MeetingDocumentLink: [{ Type: "Agenda", Format: "PDF", Url: "a.pdf" }, { Type: "Agenda", Format: "HTML", Url: "Meeting.aspx?Id=1" }] }),
    row({ StartDate: "2026/12/22 18:00:00" }),
  ], base, now);
  assert.deepEqual(out.map((m) => m.name), ["Mayor's Youth Advisory Committee", "Committee of the Whole"]);
  assert.equal(out[0].when, "Wednesday, December 23, 2026 @ 7:00 PM");
  assert.equal(out[0].where, "City Hall, Room 2");
  assert.equal(out[0].agenda, `${base}/Meeting.aspx?Id=1`);
  assert.equal(out[1].agenda, null);
});

test("mail to council and cancelled meetings aren't listed", () => {
  const out = escribeMeetings([
    row({ MeetingName: "Circulation List", StartDate: "2026/12/30 19:00:21" }),
    row({ MeetingName: "Information Items", StartDate: "2026/12/24 16:00:00", Location: "The Information Items are distributed" }),
    row({ MeetingName: "Council Information Index", Location: "Council Information Index is an information package and not a meeting" }),
    row({ MeetingName: "Committee of Adjustment - CANCELLED" }), row({ MeetingName: "Library Board", Location: "Meeting Cancelled" }),
    row({ MeetingName: "General Committee" }),
  ], base, now);
  assert.deepEqual(out.map((m) => m.name), ["General Committee"]);
});

test("a meeting with no time set shows its date, not midnight, and stays all that day", () => {
  const list = [row({ MeetingName: "Planning and Strategic Initiatives Committee", StartDate: "2027/01/11 00:00:00", FormattedStart: "Monday, January 11, 2027 @ 12:00 AM" })];
  assert.equal(escribeMeetings(list, base, now)[0].when, "Monday, January 11, 2027");
  assert.equal(escribeMeetings(list, base, Date.UTC(2027, 0, 11, 20, 0)).length, 1, "3 p.m. that day");
  assert.equal(escribeMeetings(list, base, Date.UTC(2027, 0, 12, 14, 0)).length, 0, "the next morning");
});
