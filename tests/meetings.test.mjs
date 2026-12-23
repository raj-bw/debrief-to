/* The council box: what has already happened leaves it, and a meeting a
   council posted twice shows once. Real cases from November 2026. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { isMeeting, meetingName, torontoClock, notOverYet, withoutRepeats } from "../app/lib/meetings.js";

// 10:52 p.m. on Tuesday, November 3, 2026 in Toronto (EST, after the clocks went back)
const lateTuesday = Date.UTC(2026, 10, 4, 3, 52);

test("Toronto's clock, through the change back to standard time", () => {
  assert.equal(torontoClock(lateTuesday), "2026-11-03 22:52");
  assert.equal(torontoClock(Date.UTC(2026, 6, 1, 16, 0)), "2026-07-01 12:00");   // summer: UTC-4
});

test("a meeting held this morning is no longer 'coming up' tonight", () => {
  assert.equal(notOverYet("2026-11-03 09:30", lateTuesday), false, "the Toronto Atmospheric Fund met at 9:30 a.m.");
  assert.equal(notOverYet("2026-11-03 19:00", lateTuesday), false, "started nearly four hours ago");
  assert.equal(notOverYet("2026-11-03 20:00", lateTuesday), true, "under way: its agenda is still worth opening");
  assert.equal(notOverYet("2026-11-04 09:30", lateTuesday), true);
  assert.equal(notOverYet("2026-11-03", lateTuesday), true, "a date with no time stays all that day");
  assert.equal(notOverYet("2026-11-02", lateTuesday), false);
  assert.equal(notOverYet("", lateTuesday), false);
});

test("a meeting posted twice under two wordings shows once, the copy with an agenda", () => {
  const m = (name, start, agenda = null) => ({ name, start, agenda });
  const out = withoutRepeats([
    m("Regular Meeting of Council", "2026/11/10 18:00:51", "https://example.test/a"),
    m("Inaugural Council Meeting", "2026/11/17 18:00:00"),
    m("Inaugural Meeting of Council", "2026/11/17 18:00:00", "https://example.test/b"),
    m("Committee of Adjustment Meeting", "2026/11/17 18:00:00"),
    m("Regular Meeting of Council", "2026/11/24 18:00:20"),
  ]);
  assert.deepEqual(out.map((x) => x.name), [
    "Regular Meeting of Council", "Inaugural Meeting of Council", "Committee of Adjustment Meeting", "Regular Meeting of Council",
  ]);
  assert.equal(out[1].agenda, "https://example.test/b");
});

/* Real entries from the calendars read in December 2026 (all 205). */
test("the week's mail, proclamations, notices, minutes and tests aren't meetings", () => {
  for (const name of [
    "Circulation List", "Information Items", "Council's Weekly Correspondence Listing", "Council Correspondence", "Correspondence",
    "Electronic Council Communication Information Package", "Council Information Packages", "Council Information Index", "Information Items Package",
    "Council Information Package (CIP) - December 14 to December 18, 2026", "Council Correspondence Package", "Non-Agenda Mail",
    "Proclamations - Alzheimer Awareness Month", "Public Notice", "Notice - Council Elect Orientation", "Tax Sale - Notice", "Public Meeting Notices",
    "Public Meeting Minutes - OPA 19", "Council Placeholder", "eSCRIBE Test Meeting", "zTest Meeting", "TEST", "Mock Meeting", "Council Chambers Video Audio Testing",
  ]) assert.equal(isMeeting(name), false, name);
  assert.equal(isMeeting("ECCIP", "ECCIP is an information package and not a meeting."), false, "the place says so");

  for (const name of [
    "Council", "Special", "CoW", "COUNCIL AGENDA", "Committee of the Whole (Public Meeting)", "Public Information Centre", "Public Information Session - 2027 Water & Sewer Rates",
    "Court of Revision", "Council Education Session", "Open House", "Municipal Election Results", "Commissioner's Delegated Authority", "Haldimand Memorial Arena & Recreational Complex Fundraising Ad Hoc Committee",
    "Regular Council Meeting - Addendum", "Protestant Cemetery Board", "Bobcaygeon Legacy C.H.E.S.T. Fund Grant Committee",
  ]) assert.equal(isMeeting(name), true, name);
  assert.equal(isMeeting("Council", "Council Chambers - Please check the City website for additional meeting detail information."), true, "London's note isn't a package");
});

test("names lose their codes and dates, and keep the rest", () => {
  assert.equal(meetingName("Mayor&#39;s Youth Advisory Committee"), "Mayor's Youth Advisory Committee");
  assert.equal(meetingName("Parks &amp; Rec Advisory Committee"), "Parks & Rec Advisory Committee");
  assert.equal(meetingName("Regular Council - 12 Jan 2027 - Zoom ID Webinar ID 892 0075 4415"), "Regular Council");
  assert.equal(meetingName("Special Session Council - 19 Jan 2027 - Budget Meeting #1"), "Special Session Council - Budget Meeting #1");
  assert.equal(meetingName("Special Council - 21 Jan 2027 (2027 Budget)"), "Special Council (2027 Budget)");
  assert.equal(meetingName("Special Council - Strategic Plan Workshop 06 Jan 2027"), "Special Council - Strategic Plan Workshop");
  assert.equal(meetingName("01 28 2027 - Planning Public Meeting"), "Planning Public Meeting");
  assert.equal(meetingName("20261204"), "Meeting", "nothing but a date");
  assert.equal(meetingName("Town of Goderich 2027 Bicentennial Committee"), "Town of Goderich 2027 Bicentennial Committee");
  assert.equal(meetingName(""), "");
});

test("papers added to a meeting aren't a second meeting", () => {
  const m = (name, start, agenda = null) => ({ name, start, agenda });
  const names = (list) => withoutRepeats(list).map((x) => `${x.name} ${x.start.slice(5)}`);
  // Oshawa: the notice and the meeting, at the same time
  assert.deepEqual(names([m("City Council Special Meeting", "2027/01/08 09:30:00", "a"), m("City Council Special Meeting - Advance Notice", "2027/01/08 09:30:00")]), ["City Council Special Meeting 01/08 09:30:00"]);
  // Orillia and Muskoka Lakes: posted under another hour of the same day
  assert.deepEqual(names([m("Regular Council Meeting - Addendum", "2027-01-11 09:00", "b"), m("Regular Council Meeting", "2027-01-11 13:00", "a")]), ["Regular Council Meeting 01-11 13:00"]);
  assert.deepEqual(names([m("General/Finance Committee", "2027-01-13 09:00"), m("Supplementary General/Finance Committee Agenda", "2027-01-13 09:00", "c")]), ["General/Finance Committee 01-13 09:00"]);
  // With no other entry for it, the notice is how readers learn of the meeting
  assert.deepEqual(names([m("City Council Special Meeting - Advance Notice", "2027/01/08 09:30:00"), m("City Council", "2027/01/20 09:30:00")]), ["City Council Special Meeting 01/08 09:30:00", "City Council 01/20 09:30:00"]);
  assert.deepEqual(names([m("Tax Appeals (Confidential Version)", "2027-01-12 10:00"), m("Tax Appeals (Open Session Version)", "2027-01-12 10:00", "a")]), ["Tax Appeals 01-12 10:00"]);
});
