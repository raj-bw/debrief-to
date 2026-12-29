/* The same story from several newsrooms is folded into one card. These are
   real headlines and summaries from October to December 2026, the ones that
   taught the rules. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { clusterStories, newestPerHeadline, originalsIndex, markCopies } from "../app/lib/cluster.js";

let n = 0;
const story = (source, title, hoursAgo = 1, sourcePlace = "Toronto", description = "") => ({
  source, title, sourcePlace, description, link: `https://example.test/${++n}`,
  pubDate: new Date(Date.now() - hoursAgo * 3600e3).toISOString(),
});
/* Four days of unrelated stories around them. The words every newsroom uses
   are as common here as on a real page, or "police" and "Toronto" would
   look as telling as a name. */
const EVERYDAY = `police Toronto Ontario man woman charged city council says new home school hospital fire crash shooting dead
  community province government premier Ford Carney health Christmas holiday weekend street winter family mayor budget report
  court driver downtown vehicle highway`.split(/\s+/);
const filler = () => Array.from({ length: 240 }, (_, i) => {
  const w = (k) => EVERYDAY[(i * 7 + k * k * 5 + k * 11) % EVERYDAY.length];
  return story(`Paper ${i % 12}`, `${w(1)} ${w(2)} wabble${i} sprocket${i} ${w(3)}`, i * 0.4, "Toronto", `The ${w(4)} grommet${i} and the ${w(5)} flange${i} at ${w(6)} widget${i}`);
});
// The cards that hold several of these stories, as sorted lists of newsrooms
const cards = (stories) => {
  const links = new Map(stories.map((a) => [a.link, a.source]));
  return clusterStories([...stories, ...filler()]).filter((a) => a.alsoLinks && links.has(a.link))
    .map((a) => [a.link, ...a.alsoLinks.map((x) => x.link)].map((l) => links.get(l) || "a stranger").sort().join(" + ")).sort();
};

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

/* Four days of London, December 2026. Both newsrooms had the pedestrian and
   the arson; everything else is its own story, much of it about the same
   few places, courts and streets. (Both had Sanctuary London's closing too,
   in words so different that it stays two cards. That is the safe way to be
   wrong: a missed match repeats a story, a false one hides it.) */
test("a busy week in one town stays separate stories, but for those both newsrooms had", () => {
  const cbc = (h, title, text) => story("CBC London", title, h, "home", text), lfp = (h, title, text) => story("London Free Press", title, h, "home", text);
  const london = [
    cbc(2, "Sanctuary London feeds hundreds of people per week. It's being forced to close", "Sanctuary London, which has offered food and community programs in downtown London for nearly two decades, will have to stop its work after an insurance dispute leaves the organization without a home"),
    lfp(14, "Insurance issues force charity\u2019s free-meal program from London church", "Sanctuary London will no longer hold its Monday lunch and Wednesday community dinner at Talbot Street Church after Dec. 31."),
    cbc(2.5, "London's Victoria Park all dressed up in lights for Lighting of the Lights ceremony", "It may not look like December outside, but London\u2019s Victoria Park will be getting into the Christmas spirit regardless with the return of the annual Lighting of the Lights ceremony on Friday."),
    cbc(3, "Brain cancer diagnosis inspires London dad to record original Christmas song and \u2018choose joy\u2019", "Keith Merker wrote a Christmas song about a decade ago for his wife, Lindsay, to cheer her up during chemotherapy."),
    lfp(12, "Unique downtown shop set to close, ending 15-year run", "Uber Cool Stuff on Dundas Street will close on Dec. 31."),
    lfp(15, "Re-trial ends in manslaughter conviction for man who stabbed friend to death", "Karl Hallman raised his arms in happiness just moments after the judge began her decision."),
    lfp(16, "Charges laid after woman assaulted by stranger in apartment lobby: London police", "A 38-year-old faces a raft of charges, including assault by suffocation."),
    lfp(18, "Fixing Downtown London: What you told us about safety jitters", "A startling finding in a London police survey made us wonder. A city councillor\u2019s response made us ask: Do you feel safe downtown?"),
    cbc(19, "London paramedics introduce Ontario's first Type 2 ambulances", "Middlesex-London Paramedic Service has introduced Ontario's first two Type 2 ambulances."),
    lfp(19.5, "What changing heritage rules mean for a handful of historic London buildings", "Several old buildings are set to lose their interim safeguards as Ontario changes heritage rules."),
    cbc(27, "After $14M spent in federal incentive money, here's how London is doing with office-to-residential conversions", "Thanks to money from a federal housing accelerator fund, London has been able to help developers convert empty office space into new residential spaces in the downtown core."),
    lfp(33, "Man sentenced to four years for role in teen\u2019s stabbing death", "Treyton Hoffman was convicted of manslaughter in the death of a 16-year-old who was ambushed outside a London apartment"),
    lfp(34, "Closing arguments heard in trial of man charged in friend\u2019s fiery death", "Bradley Joudrey is charged in the 2022 death of his friend Jonathan Graham."),
    lfp(39, "Average London-area home sale price hits four-year low, new figures show", "A total of 480 homes were sold across the London area in November, newly released figures show."),
    cbc(46, "Pedestrian killed in collision on Highbury Avenue north of London", "A 61-year-old London resident has died after being struck by a vehicle on Highbury Avenue North in Middlesex Centre on Tuesday night."),
    lfp(46.5, "Pedestrian from London killed in crash north of city: OPP", "The single-vehicle collision took place at about 11:30 p.m. Tuesday on Highbury Avenue between Nine Mile and Ten Mile roads"),
    cbc(47, "Woman charged with arson after fire at heritage home in London's Old East Village", "A 29-year-old London woman has been charged with arson after a fire at a heritage-designated home in Old East Village over the weekend. Police say the accused was taken to hospital with minor"),
    lfp(63, "Woman, 29, charged with arson after Old East house fire", "It was shortly before 7 a.m. on Saturday when officers and firefighters were called to a blaze at a home on Princess Avenue."),
    lfp(59, "Accused testifies at murder trial that brother\u2019s strangulation was \u2018an accident\u2019", "The Mitchell brothers cared for each other like family, but as roommates, they had some issues."),
    cbc(59.5, "Council committee rejects heritage designation for London synagogue amid safety concerns", "London City Council's planning committee voted against heritage designation for a north-end synagogue after its leaders argued the restrictions could interfere with security upgrades"),
    lfp(60, "Politicians eye pause on wrecking-ball request for heritage building", "City politicians want to see what could be next for a prime piece of downtown real estate before giving their blessing to raze a horse-and-buggy-era heritage building."),
    cbc(74, "Queen's Bridge to close for 5 days as London crews pour new concrete deck", "Queen's Bridge in downtown London will be closed to vehicle traffic from Wednesday to Sunday as crews pour a new concrete bridge deck."),
    lfp(84, "Downtown councillor: We need to know more about toll of core\u2019s woes on businesses", "Politicians are interested in how city hall can lend a hand to a London Chamber of Commerce-led push for closer ties between businesses and social service agencies."),
    lfp(90, "Cameras installed in London police cruisers", "\u201cOfficer and community safety are always at the centre of what we do\u201d"),
  ];
  assert.deepEqual(cards(london), Array(2).fill("CBC London + London Free Press"));
  const about = (word) => clusterStories([...london, ...filler()]).filter((a) => `${a.title} ${a.description}`.includes(word)).length;
  for (const word of ["Highbury", "arson"]) assert.equal(about(word), 1, word);
});

/* All were on one card on December 23, 2026: a word or a name in common,
   and nothing else. */
test("stories that share a few words stay apart", () => {
  assert.deepEqual(cards([
    story("CBC Toronto", "How Christmas tree farmers are adapting to extreme weather to keep trees green", 30, "Toronto", "Extreme weather, warmer winters and even hotter summers have made it more difficult for farmers to keep their crop alive"),
    story("Dundas Today", "Check Christmas trees, firewood for invasive spotted lanternfly eggs", 4, "home", "The Invasive Species Centre says community members can help prevent further spread this holiday season"),
    story("London Free Press", "New COVID variant behind 40% of London area cases: Health unit", 40, "home", "The variant, known as PJ.2.1, is being transmitted across the province, says Andrew Lam of the Middlesex-London Health Unit"),
    story("Toronto Star", "Toronto Public Health declares mpox outbreak as 113 cases confirmed since September", 12, "Toronto", "Six people have been hospitalized as health officials urge eligible residents to get vaccinated amid a rise in mpox cases in the city."),
    story("TorontoToday", "TTC announces 2 single-day Line 2 subway closures this weekend", 25, "Toronto", "Shuttle buses will replace subway service between Victoria Park and Kennedy stations on Saturday"),
    story("Toronto Star", "Metrolinx CEO on uploading the TTC, those soaring Ontario Line costs \u2014 and the use of transit consultants", 8, "Toronto", "In a one-on-one interview with the Star, Metrolinx CEO Michael Lindsay spoke about safety and skyrocketing transit costs."),
    story("London Free Press", "University student dead after London house fire", 20, "home", "A Western University student has died following a fire in northwest London last week."),
    story("IJF", "University Canada West operator lobbying B.C. government on student loan freeze", 6, "Canada", "B.C. government suddenly paused financial aid to students at private universities this month"),
    story("National Observer", "BC charity on CRA radar for decades loses status after failed legal challenge", 9, "Canada"),
    story("IJF", "CRA suspends pro-Israel media \u2018watchdog\u2019 charity", 8, "Canada", "Charity connected to HonestReporting Canada sanctioned amid legal challenges to attempted revocation"),
  ]), []);
});

/* Two places in Ontario are Hamilton. The paper that covers the one by
   Cobourg writes "Township of Hamilton", others "Hamilton Township". */
test("Hamilton Township goes by either name, and isn't the city", () => {
  assert.deepEqual(cards([
    story("West Northumberland", "Township of Hamilton\u2019s Scott Jibb acclaimed as next mayor", 5, "home", "Nobody else put their name forward by Friday\u2019s deadline."),
    story("NorthumberlandNews", "Scott Jibb acclaimed as mayor of Hamilton Township", 3, "home", "He was the only candidate by the deadline."),
  ]), ["NorthumberlandNews + West Northumberland"]);
  const crash = (where) => [`Pedestrian struck and killed overnight in ${where}, police say`, "The driver stayed at the scene and is speaking with investigators."];
  const [one, two] = [crash("Hamilton"), crash("the Township of Hamilton")];
  assert.deepEqual(cards([story("CBC Hamilton", one[0], 9, "Toronto", one[1]), story("West Northumberland", two[0].replace("overnight", "at dusk"), 2, "home", "Officers closed County Road 45 for four hours.")]), []);
});

test("the same kind of event in two towns is two stories", () => {
  assert.deepEqual(cards([
    story("Toronto Star", "Mild weather draws big crowds to Toronto's Santa Claus Parade", 14, "Toronto", "Visitors and longtime spectators lined the route on Sunday, some marking milestones and family traditions."),
    story("Kingston Whig-Standard", "Mild weather, festive spirit draw crowds to Kingston\u2019s Nighttime Santa Parade", 3, "home", "Temperatures hovered around 12 C during much of the parade"),
    story("CBC Ottawa", "SIU clears 2 Kingston police officers in August shooting of man", 2, "home", "Ontario's police watchdog says it has found no reasonable grounds to charge two Kingston police officers over a shooting incident that left a 28-year-old man seriously injured earlier this year."),
    story("TorontoToday", "Toronto officer had no choice in shooting incident that left a man dead: SIU", 14, "Toronto", "Ontario's police watchdog says a Toronto police officer had no choice but to use his firearm in an incident that left a man dead."),
  ]), []);
  // A street or a college named after a town isn't the town
  assert.deepEqual(cards([
    story("Toronto Star", "Cyclist dead after being struck by school bus on Kingston Road", 3, "Toronto", "Toronto police say the cyclist was pinned under the bus on Tuesday afternoon"),
    story("CBC Toronto", "Cyclist dead after being pinned under school bus in Scarborough", 2, "Toronto", "The cyclist was struck by the school bus on Tuesday afternoon, police say"),
  ]), ["CBC Toronto + Toronto Star"]);
});

test("a daily list under another date is another day's", () => {
  const list = (source, day, h) => story(source, `Niagara highway closures for planned roadwork on Dec. ${day}`, h, "home", "Highway 420, Highway 58 and Queen Elizabeth Way are affected");
  assert.deepEqual(cards([list("St. Catharines Standard", 23, 2), list("Niagara This Week", 22, 26)]), []);
  assert.deepEqual(cards([list("St. Catharines Standard", 23, 2), list("Niagara This Week", 23, 3)]), ["Niagara This Week + St. Catharines Standard"]);
  // The same day, set down differently, is the same list
  const plain = story("Niagara This Week", "Niagara highway closures for planned roadwork on Dec 23", 3, "home", "Highway 420, Highway 58 and Queen Elizabeth Way are affected");
  assert.deepEqual(cards([list("St. Catharines Standard", 23, 2), plain]), ["Niagara This Week + St. Catharines Standard"]);
});

/* All were separate cards before December 23, 2026: each newsroom's own
   words, and no unusual name in every headline. */
test("one event in each newsroom's own words is one card", () => {
  assert.deepEqual(cards([
    story("Newmarket Today", "Woman found dead after Richmond Hill encampment fire", 2, "home", "On Sunday morning, police and fire crews responded to reports of an explosion in a forested area believed to be used as an encampment"),
    story("Toronto Star", "Woman found dead following explosion, fire at Richmond Hill encampment, police say", 3, "Toronto", "Emergency services responded to the area following multiple reports of an explosion on Sunday, police said."),
    story("CBC Toronto", "Woman found dead after explosion at Richmond Hill believed to be encampment site: police", 2.2, "Toronto", "A 25-year-old woman is dead after an explosion on Sunday in an area of Richmond Hill believed to be an encampment, York police say."),
  ]), ["CBC Toronto + Newmarket Today + Toronto Star"]);
  assert.deepEqual(cards([
    story("Toronto Star", "Two dead, two injured in crash on Highway 10 in Caledon: OPP", 1.5, "Toronto", "CALEDON - Ontario Provincial Police say two people died and two others were seriously injured in a collision in the town of Caledon."),
    story("CBC Toronto", "2 dead after multi-vehicle crash in Caledon, OPP say", 10, "Toronto", "Two people are dead after a three-vehicle crash in Caledon, Ont. on Friday morning, Ontario Provincial Police say."),
    // The same evening, a crash in another province
    story("APTN News", "Keeseekoose First Nation woman one of two dead, seven injured in multi-vehicle crash on rural Saskatchewan highway", 1, "Canada", "Two people died and seven were injured after a highway crash in rural Saskatchewan, RCMP..."),
  ]), ["CBC Toronto + Toronto Star"]);
});

test("when a story has moved on, the earlier headline doesn't hide the news", () => {
  assert.deepEqual(cards([
    story("TorontoToday", "Pedestrian injured after struck by TTC streetcar on St. Clair West", 29, "Toronto", "A woman in her 70's was struck by a streetcar at Weston Road and St. Clair Avenue and sustained serious injuries"),
    story("CBC Toronto", "Woman, 70, dies after being struck by TTC streetcar: police", 2, "Toronto", "A woman in her 70s has died after being struck by a TTC streetcar Saturday morning, according to Toronto police."),
  ]), []);
  // What is only expected hasn't happened: the sentence is news
  const before = story("Waterloo Region Record", "Driver in 2025 crash that killed Ontario father of three expected to be sentenced", 8, "home", "A driver in a head-on crash that killed a father of three last year is expected to be sentenced today");
  const after = story("CityNews Kitchener", "Driver in 2025 crash that killed Ontario father of three sentenced to 6.5 years in prison", 5, "home", "The driver in a head-on crash that killed a father of three last year will serve his sentence in a federal prison");
  assert.deepEqual(cards([before, after]), []);
  // Two newsrooms on the same arrest, hours apart, are still one story
  assert.deepEqual(cards([
    story("Toronto Star", "Two arrested in $200K Mississauga retail theft probe", 9, "Toronto", "Peel police say two people were arrested and stolen goods recovered"),
    story("CBC Toronto", "2 arrested, $200K in stolen goods recovered after investigation: Peel police", 3, "Toronto", "Two people were arrested in a retail theft investigation in Mississauga, Peel police say"),
  ]), ["CBC Toronto + Toronto Star"]);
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

test("WordPress's closing line isn't part of a summary, and the post office is", () => {
  // Two APTN-style summaries on different matters, alike only in that line
  const wp = (source, title, text, h) => story(source, title, h, "Canada", `${text} The post ${title} appeared first on ${source}.`.slice(0, 190) + "\u2026");
  assert.deepEqual(cards([
    wp("APTN News", "Elders open a language camp near Pikangikum", "Children will spend the month learning on the land.", 3),
    wp("The Breach", "Tenants win a rent freeze in Parkdale", "A two-year campaign has ended.", 2),
  ]), []);
  const text = "The post office on Brock Street in Uxbridge will close its doors on Friday after ninety years, Canada Post says";
  assert.deepEqual(cards([
    story("Toronto Star", "End of an era for a small-town mail counter", 3, "Toronto", text),
    story("CBC Toronto", "Uxbridge loses its downtown mail service", 2, "Toronto", text),
  ]), ["CBC Toronto + Toronto Star"]);
});

test("stories without a date, a headline or a summary come through as they are", () => {
  const odd = [{ source: "A", link: "https://example.test/x" }, { source: "B", title: null, description: null, pubDate: "never", link: "https://example.test/y" }, { source: "C", title: "", pubDate: new Date().toISOString(), link: "https://example.test/z" }];
  assert.deepEqual(clusterStories(odd), odd);
  assert.equal(clusterStories([...odd, ...filler()]).length, 243);
  assert.deepEqual(clusterStories([]), []);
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

test("a long, particular headline from two newsrooms is one story, even days apart", () => {
  // Kingston, December 2026: the Whig-Standard carries Kingstonist's reporting with its own summary
  const title = "Haaima verdict pushed to September 2027 as delays impact other trials: ‘This matter has gone on long enough’";
  const original = { ...story("Kingstonist", title, 24 * 6), description: "A verdict in the trial of Michael Haaima has been delayed yet again, this time to September 2027." };
  const copy = { ...story("Kingston Whig-Standard", title, 24 * 2), description: "Haaima has been in custody since his arrest on April 6, 2022" };
  const out = clusterStories([copy, original, ...filler()]);
  const cards = out.filter((a) => a.title === title);
  assert.equal(cards.length, 1);
  assert.deepEqual([cards[0].source, cards[0].alsoLinks?.map((x) => x.link)], ["Kingstonist", [copy.link]]);
});

test("a story carried word for word days later is one card, marked as republished", () => {
  const dek = "De Havilland's Canadair has been the plane of choice for fighting wildfires from the air for decades";
  const original = { ...story("Be Giant", "How a Canadian-made, ugly-duckling water bomber cornered the world market", 24 * 8, "Canada"), description: dek };
  const copy = { ...story("Newmarket Today", "How a Canadian-made, ugly-duckling water bomber cornered the world market", 3, "home"), description: dek + " and now" };
  const other = { ...story("CBC Toronto", "How a Canadian-made, ugly-duckling water bomber cornered the world market", 24 * 4), description: "A summary of its own under the same headline, written by another newsroom" };
  const out = clusterStories([copy, other, original, ...filler()]);
  const card = out.find((a) => a.source === "Newmarket Today");
  assert.equal(card.republishedFrom, "Be Giant");
  assert.equal(card.republishedLink, original.link, "the label links to the original");
  assert.ok(!out.some((a) => a.source === "Be Giant"), "the original is folded into the card");
  assert.ok(!(card.alsoCoveredBy || []).includes("Be Giant"), "the original isn't listed as also covering it");
  assert.deepEqual(card.alsoCoveredBy, ["CBC Toronto"], "so particular a headline is one story, but only a matching summary makes a copy");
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

test("a standing newsroom's copy is labelled too, and its own story isn't", () => {
  const dek = "How St. Thomas retooled its main street to house almost every person in town";
  const title = "The Ontario city that’s 11 people away from solving homelessness";
  const original = { ...story("Be Giant", title, 24 * 6, "Canada"), description: dek };
  const earlier = { ...story("TorontoToday", "A TorontoToday headline that it runs a second time", 24 * 6), description: dek };
  const index = originalsIndex([original, earlier]);
  const [copy, own] = markCopies([
    { ...story("TorontoToday", title, 26), description: dek },
    { ...story("TorontoToday", earlier.title, 2), description: dek },
  ], index);
  assert.deepEqual([copy.republishedFrom, copy.republishedLink], ["Be Giant", original.link]);
  assert.equal(own.republishedFrom, undefined, "a newsroom doesn't republish itself");
});

test("a story run again under a label shows once, its newest; an unlike story keeps its label", () => {
  const a = (title, source, day) => ({ title, source, link: `https://x.example/${encodeURIComponent(title)}`, pubDate: `2026-12-${day}T12:00:00Z` });
  const surf = "Surfing Santa braves choppy waters to support Niagara causes";
  const list = [a(`MUST READ: ${surf}`, "Thorold News", 27), a("BEYOND LOCAL: Terry Fox Monument sculptor living the quiet life", "Thorold News", 26), a(`HOLIDAY REPLAY: ${surf}`, "Pelham Today", 26), a(surf, "Thorold News", 25), a("Must read list for the new year", "Thorold News", 24)];
  assert.deepEqual(newestPerHeadline(list).map((x) => x.link), [list[0], list[1], list[2], list[4]].map((x) => x.link));
});
