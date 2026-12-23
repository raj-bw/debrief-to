/* The same story from several newsrooms is folded into one card. These are
   real headlines from October 2026, the ones that taught the rules. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { clusterStories, newestPerHeadline, originalsIndex, markCopies } from "../app/lib/cluster.js";

let n = 0;
const story = (source, title, hoursAgo = 1, sourcePlace = "Toronto") => ({
  source, title, sourcePlace, link: `https://example.test/${++n}`,
  pubDate: new Date(Date.now() - hoursAgo * 3600e3).toISOString(),
});
// Unrelated stories around them, as in a real feed, so rarity means something
const filler = () => Array.from({ length: 30 }, (_, i) => story(`Paper ${i}`, `Bakery ${i} wins award for sourdough number ${i}`, i));

test("a provincial announcement written up twice, naming nobody, is one card", () => {
  const out = clusterStories([
    story("CBC Toronto", "Province should burn more garbage, build more landfills, Ontario environment minister says", 2),
    story("The Trillium", "Ontario environment minister hopes to burn more garbage, build more landfills", 1, "Ontario"),
    ...filler(),
  ]);
  const card = out.find((a) => a.alsoCoveredBy);
  assert.ok(card, "not folded together");
  assert.equal(card.source, "CBC Toronto", "the more local newsroom leads");
  assert.deepEqual(card.alsoLinks.map((x) => x.source), ["The Trillium"]);
  assert.match(card.alsoLinks[0].link, /^https:\/\/example\.test\//);
});

test("the town's own newsroom leads when a story is shared", () => {
  const out = clusterStories([
    story("TorontoToday", "Homelessness will be key challenge for new mayors, councils across Ontario", 3),
    story("Newmarket Today", "Tackling homelessness will be a key challenge for incoming Ontario mayors, councils", 2, "home"),
    ...filler(),
  ]);
  const card = out.find((a) => a.alsoCoveredBy);
  assert.equal(card?.source, "Newmarket Today");
});

test("different races in the same election stay apart", () => {
  const out = clusterStories([
    story("thelocal.to", "The Biggest Winner of This Election: The Toronto Police", 5),
    story("Spacing Toronto", "Election 2026: A failure of political imagination", 4),
    story("TorontoToday", "ELECTION WATCH: Beaches-East York candidates present different approaches to governance", 3),
    story("Spacing Toronto", "Election 2026: Making elections accessible", 2),
    ...filler(),
  ]);
  assert.equal(out.filter((a) => a.alsoCoveredBy).length, 0);
});

test("headlines sharing a few words, and no name, stay apart", () => {
  const out = clusterStories([
    story("CBC Toronto", "Toronto man charged with impaired driving after crashes near Casa Loma", 2),
    story("TorontoToday", "Toronto man charged in fraud scheme targeting churches", 1),
    story("Paper A", "Council approves budget for library expansion downtown", 3),
    story("Paper B", "Council approves budget for arena repairs this winter", 2),
    ...filler(),
  ]);
  assert.equal(out.filter((a) => a.alsoCoveredBy).length, 0);
});

/* From London's month on December 23, 2026: "London" alone joined dozens of
   unrelated stories into one card, "also covered by" stories on other things. */
test("a town's name, or any one shared name, doesn't join unrelated stories", () => {
  const out = clusterStories([
    story("London Free Press", "News of the day: London housing projects hindered, school board helps needy kids", 1, "home"),
    story("CBC London", "London swimming pools and rinks: your guide to the holidays", 3, "home"),
    story("Toronto Star", "Ontario chef from London killed on subway platform", 5),
    story("National Observer", "Carney defends climate targets in year-end interview", 4),
    story("CBC Toronto", "Carney greets hockey team at airport", 6),
    story("Kingstonist", "Thunder Bay goalie signs with Frontenacs", 2),
    story("The Narwhal", "In Saskatchewan, First Nation communities help bring bison home", 6),
    story("APTN News", "First Nation woman dies in Saskatchewan highway crash", 7),
    story("TBNewsWatch", "Thunder Bay library extends weekend hours", 2),
    ...filler(),
  ]);
  assert.deepEqual(out.filter((a) => a.alsoCoveredBy).map((a) => a.title), []);
});

test("a busy month in one town stays separate stories", () => {
  const w = ["bridge", "library", "arena", "orchard", "museum", "ferries", "quarry", "clinic", "theatre", "harbour", "tunnel"];
  const london = Array.from({ length: 55 }, (_, i) => story(i % 2 ? "London Free Press" : "CBC London", `Crews reopen London ${w[i % 11]} after ${w[(i * 3 + 1) % 11]} delay`, i * 8, "home"));
  const rest = Array.from({ length: 950 }, (_, i) => story(`P${i % 20}`, `Wabble${i} sprocket${i} holds fast`, i * 0.7));
  const left = clusterStories([...london, ...rest]).filter((a) => a.title.includes("London"));
  assert.ok(left.length >= 50, `only ${left.length} of 55 left`);
});

test("three newsrooms on one event are one card, and none is lost without a mention", () => {
  const out = clusterStories([
    story("CBC Toronto", "Magna founder Frank Stronach found guilty of sexual assault", 2),
    story("Toronto Star", "Frank Stronach guilty: judge delivers verdict in sexual assault trial", 3),
    story("Newmarket Today", "Stronach verdict: auto parts magnate guilty of sexual assault", 1, "home"),
    // The same newsroom's second story on it keeps a card of its own
    story("Toronto Star", "Stronach guilty: what the sexual assault verdict means for Magna", 1),
    ...filler(),
  ]);
  const about = out.filter((a) => /Stronach/.test(a.title));
  const shown = about.flatMap((a) => [a.link, ...(a.alsoLinks || []).map((x) => x.link)]);
  assert.equal(new Set(shown).size, 4, "a story vanished without being linked");
  assert.equal(about.length, 2);
  assert.deepEqual(about.find((a) => a.source === "Newmarket Today").alsoCoveredBy.sort(), ["CBC Toronto", "Toronto Star"]);
});

test("a chain of near matches doesn't make one card of different stories", () => {
  const out = clusterStories([
    story("A", "Metrolinx delays Finch opening after signal failure", 1),
    story("B", "Metrolinx signal failure strands riders at Kennedy", 3),
    story("C", "Kennedy riders demand elevator repairs", 5),
    story("D", "Elevator repairs stall Kennedy condo sales", 7),
    ...filler(),
  ]);
  assert.ok(out.filter((a) => a.alsoCoveredBy).every((a) => a.alsoCoveredBy.length < 3), "all four were chained");
});

test("a newsroom's weekly repeat of a headline shows once, the newest", () => {
  const week = (n, source = "Toronto Star") => story(source, "Where North York home break-ins were reported this week", n * 24 * 7);
  const out = newestPerHeadline([week(0), week(1), week(2), week(1, "CBC Toronto"), story("Toronto Star", "", 1), story("Toronto Star", "", 2)]);
  const star = out.filter((a) => a.source === "Toronto Star" && a.title);
  assert.equal(star.length, 1);
  assert.equal(star[0].link, out[0].link, "the newest edition is the one kept");
  assert.equal(out.filter((a) => a.source === "CBC Toronto").length, 1, "another newsroom's copy is left to clusterStories");
  assert.equal(out.filter((a) => !a.title).length, 2, "stories without a headline aren't folded together");
});

test("the same headline from two newsrooms is one card, even with no name in it", () => {
  const out = clusterStories([
    story("TorontoToday", "Is this the end of math as we know it?", 3),
    story("Newmarket Today", "Is this the end of math as we know it?", 3, "home"),
    story("CBC Toronto", "Ontario to allow over-the-counter hearing aids for sale in the province", 2),
    story("TorontoToday", "Ontario to allow over-the-counter hearing aids for sale in the province", 9),
    ...filler(),
  ]);
  const math = out.filter((a) => /end of math/.test(a.title));
  assert.equal(math.length, 1);
  assert.equal(math[0].source, "Newmarket Today", "the town's own newsroom leads");
  assert.equal(out.filter((a) => /hearing aids/.test(a.title)).length, 1);
});

test("short or distant identical headlines stay apart", () => {
  const out = clusterStories([
    story("CBC Toronto", "things to do today", 1),
    story("Toronto Star", "things to do today", 2),
    story("The Trillium", "Province announces new funding for long-term care homes", 1),
    story("CBC Toronto", "Province announces new funding for long-term care homes", 80),
    ...filler(),
  ]);
  assert.equal(out.filter((a) => a.alsoCoveredBy || a.republishedFrom).length, 0);
});

test("a story carried word for word days later is one card, marked as republished", () => {
  const dek = "De Havilland's Canadair has been the plane of choice for fighting wildfires from the air for decades";
  const original = { ...story("Be Giant", "How a Canadian-made, ugly-duckling water bomber cornered the world market", 24 * 8, "Canada"), description: dek };
  const copy = { ...story("Newmarket Today", "How a Canadian-made, ugly-duckling water bomber cornered the world market", 3, "home"), description: dek + " and now" };
  const stock = { ...story("CBC Toronto", "How a Canadian-made, ugly-duckling water bomber cornered the world market", 24 * 4), description: "A different story under the same headline, about something else entirely" };
  const out = clusterStories([copy, stock, original, ...filler()]);
  const card = out.find((a) => a.source === "Newmarket Today");
  assert.equal(card.republishedFrom, "Be Giant");
  assert.equal(card.republishedLink, original.link, "the label links to the original");
  assert.ok(!out.some((a) => a.source === "Be Giant"), "the original is folded into the card");
  assert.ok(!(card.alsoCoveredBy || []).includes("Be Giant"), "the original isn't listed as also covering it");
  assert.ok(out.some((a) => a.source === "CBC Toronto"), "a different summary stays its own card");
});

test("the collector files a town paper's copy of a standing newsroom's story already labelled", () => {
  const dek = "Hyperlocal, in-person debates are sprouting up in churches and town halls across the city";
  const title = "A not-so-secret Toronto society is trying to get people off their phones";
  const index = originalsIndex([{ ...story("Be Giant", title, 24 * 6, "Canada"), description: dek }]);
  const [copy, sameDay, other] = markCopies([
    { ...story("Newmarket Today", title, 2, "home"), description: dek },
    { ...story("Aurora Today", title, 24 * 6 - 5, "home"), description: dek },
    { ...story("Barrie Today", title, 2, "home"), description: "Something else under the same headline, about a different society" },
  ], index);
  assert.equal(copy.republishedFrom, "Be Giant");
  assert.match(copy.republishedLink, /^https:\/\/example\.test\//);
  assert.equal(sameDay.republishedFrom, undefined, "within 48 hours it's left to clusterStories");
  assert.equal(other.republishedFrom, undefined, "a different summary isn't a copy");
});
