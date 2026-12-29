/* What gets left out of the feed, and what gets labelled. Each case here is a
   rule the About page promises readers. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { shouldSkip, isPaywalled, isOpinion, isLotteryWin } from "../app/lib/filters.js";

const village = { name: "Newmarket Today", kind: "village" };
const postmedia = { name: "Sarnia Observer", owner: "Postmedia" };
const plain = { name: "Some Paper" };
const skip = (src, link, title = "A council story") => shouldSkip(src, { link, title });

test("local reporting is kept", () => {
  assert.equal(skip(village, "https://www.newmarkettoday.ca/local-news/council-approves-budget-123"), false);
  assert.equal(skip(postmedia, "https://www.theobserver.ca/news/local-news/council-approves-budget"), false);
  assert.equal(skip(plain, "https://example.ca/2026/10/05/council-approves-budget/"), false);
});

test("wire copy, obituaries and paid posts are left out", () => {
  assert.equal(skip(village, "https://www.newmarkettoday.ca/national-news/ottawa-story-1"), true);
  assert.equal(skip(village, "https://www.newmarkettoday.ca/obituaries/jane-doe-1"), true);
  assert.equal(skip(plain, "https://example.ca/press-releases/new-product/"), true);
  assert.equal(skip(plain, "https://example.ca/2026/10/05/x/", "Obituary: Jane Doe"), true);
  assert.equal(skip(postmedia, "https://www.theobserver.ca/news/national/ottawa-story"), true);
});

test("syndicated columns are left out", () => {
  assert.equal(skip(village, "https://www.newmarkettoday.ca/local-news/x-1", "The Paikin Podcast: this week"), true);
  assert.equal(skip(postmedia, "https://www.theobserver.ca/opinion/x", "WARMINGTON: A column"), true);
});

test("Seaway News's sponsored posts are left out", () => {
  const seaway = { name: "Seaway News" };
  assert.equal(skip(seaway, "https://www.cornwallseawaynews.com/publi-t/5-best-gyms-in-montreal/"), true);
  assert.equal(skip(seaway, "https://www.cornwallseawaynews.com/non-classe/a-new-office/"), true);
  assert.equal(skip(seaway, "https://www.cornwallseawaynews.com/local/be-wary-of-new-fraud-schemes-opp/"), false);
});

test("paywall and opinion labels", () => {
  assert.equal(isPaywalled({ name: "The Trillium" }, "https://www.thetrillium.ca/insider-news/x"), true);
  assert.equal(isPaywalled({ name: "The Trillium" }, "https://www.thetrillium.ca/news/x"), false);
  assert.equal(isPaywalled({ name: "Toronto Star" }, "https://www.thestar.com/news/x"), true);
  assert.equal(isOpinion({ link: "https://example.ca/opinion/x", title: "x" }), true);
  assert.equal(isOpinion({ link: "https://example.ca/news/x", title: "Editorial: x" }), true);
  assert.equal(isOpinion({ link: "https://example.ca/news/x", title: "Council votes" }), false);
});

test("listings, round-ups and e-editions from the October 2026 additions are left out", () => {
  assert.equal(skip({ name: "NewsNow" }, "https://www.newsnowniagara.com/2026/09/30/x/", "NewsNow E-Edition October 1 2026"), true);
  assert.equal(skip({ name: "kawarthaNOW" }, "https://kawarthanow.com/2026/10/05/x/", "encoreNOW – October 5, 2026"), true);
  assert.equal(skip({ name: "kawarthaNOW" }, "https://kawarthanow.com/2026/10/01/x/", "nightlifeNOW – October 1 to 7"), true);
  assert.equal(skip({ name: "Pembroke Today" }, "https://www.pembroketoday.ca/2026/10/06/1/", "Looking for the cheapest gas? Here's where"), true);
  assert.equal(skip({ name: "Napanee Today" }, "https://www.napaneetoday.ca/2026/10/06/2/", "Things to do in L&A County: art and more"), true);
  assert.equal(skip({ name: "Pembroke Today" }, "https://www.pembroketoday.ca/2026/10/05/3/", "City of Pembroke looking for feedback with services"), false);
});

test("the London Free Press's daily round-up is left out, its news about news isn't", () => {
  const lfp = { name: "London Free Press", owner: "Postmedia" }, at = "https://lfpress.com/news/x";
  assert.equal(skip(lfp, at, "News of the day: Last butcher standing, rainy Christmas may loom and more . . ."), true);
  assert.equal(skip(lfp, at, "London news site of the day closes after 20 years"), false);
});

test("letters are labelled Opinion, by headline or by the paper's own category", () => {
  assert.equal(isOpinion({ link: "https://haldimandpress.com/x/", title: "Letter: Get out and vote" }), true);
  assert.equal(isOpinion({ link: "https://www.rivertowntimes.com/post/x", title: "Reader puts forth items" }, ["Letters to the Editor", "All News"]), true);
  assert.equal(isOpinion({ link: "https://www.rivertowntimes.com/post/y", title: "Event raises $16k" }, ["Local News", "Community"]), false);
  assert.equal(isOpinion({ link: "https://x.example/a", title: "B" }, [{ _: "Columns" }]), true);
});

test("lottery jackpots and winners are left out, from every newsroom", () => {
  for (const title of [
    "Record $90-million Lotto Max jackpot up for grabs again Tuesday",
    "Lotto Max reaches historic $85-million jackpot",
    "Feeling lucky? Canada's highest-ever lottery jackpot up for grabs on Tuesday",
    "Brampton man wins $1M OLG prize",
    "Newmarket couple celebrates lottery win",
    "Winning Lotto 6/49 ticket sold in Aurora",
    "No winning ticket for Friday's $70M jackpot draw",
  ]) assert.equal(skip(plain, "https://example.ca/2026/11/03/x/", title), true, title);
});

test("stories that only involve the lottery stay", () => {
  for (const title of [
    "Man accused of pushing clerk, stealing lottery tickets at Vaughan gas station",
    "OLG plans new casino in Pickering",
    "Province to review lottery funding for charities",
    "Developers hit the jackpot with Greenbelt land swap, watchdog says",
  ]) assert.equal(isLotteryWin(title), false, title);
});

test("daily morning posts, events lists and contest entries are left out, from every newsroom (December 2026)", () => {
  assert.equal(skip(plain, "https://www.orilliamatters.com/good-morning-orillia/good-morning-orillia-heres-todays-weather-13074913", "Good morning, Orillia! Here's today's weather!"), true);
  assert.equal(skip(plain, "https://www.oakvillenews.org/good-morning/good-morning-oakville-heres-todays-weather-13074923"), true);
  assert.equal(skip(plain, "https://www.mystratfordnow.com/161584/good-morning-december-1st-2026/", "Good Morning, December 1st 2026"), true);
  assert.equal(skip(village, "https://www.torontotoday.ca/event-update/things-to-do-in-toronto-on-dec-1-12959670", "Things to do in Toronto on Dec. 1"), true);
  // TorontoToday's events guides stay (its daily lists above don't), and so do its news sections
  assert.equal(skip(village, "https://www.torontotoday.ca/local/events/heres-where-to-watch-christmas-2026-film-screenings-in-toronto-13081573", "Here's where to watch Christmas 2026 film screenings in Toronto"), false);
  assert.equal(skip(village, "https://www.torontotoday.ca/local/transportation-infrastructure/ttc-service-changes-holiday-period-13149511", "Be prepared: TTC service will change over the holidays"), false);
  assert.equal(skip(plain, "https://example.ca/2026/11/30/x/", "Things to do in Guelph this weekend"), true);
  assert.equal(skip(plain, "https://www.guelphtoday.com/local-news/x-1", "Enter for a chance to win 4 Tickets to the Nutcracker"), true);
  assert.equal(skip(plain, "https://example.ca/x/", "TGIF: Win $100 Gift Card from Molly Maid"), true);
  assert.equal(skip(plain, "https://example.ca/x/", "Trombly’s Tackle Box Ultimate $1000 Giftcard Giveaway!"), true);
  // A story about a contest, or a show called Good Morning America, stays
  assert.equal(skip(plain, "https://example.ca/x/", "Boring McBoringface? Contest will decide name of subway tunnel"), false);
  assert.equal(skip(plain, "https://example.ca/x/", "Good Morning America host visits Barrie"), false);
});

test("newscast recordings and daily score lists are left out, the news beside them stays (found by the town check, December 2026)", () => {
  const bayshore = { name: "Bayshore Broadcasting" }, at = "https://www.bayshorebroadcasting.ca/2026/12/28/x/";
  for (const t of ["Grey Bruce Daily News For Monday, December 28", "Grey Bruce Morning News – Wednesday, December 23", "Grey Bruce Evening News For Tuesday, December 22", "Grey Bruce News Podcast – Thursday, December 24",
    "Sports Schedule – Monday, December 28", "Sports Scoreboard – Thursday, December 24", "Scores From Tuesday, December 22", "Schedule For Wednesday, December 23rd"]) assert.equal(skip(bayshore, at, t), true, t);
  for (const t of ["Grey Bruce Daily News Reporter Wins Award", "Attack Clip Colts In Shootout", "Schedule For Monday Council Meeting Changes", "Heavy Rain & Snow Squalls In The Holiday Forecast"]) assert.equal(skip(bayshore, at, t), false, t);
  const ck = { name: "CK News Today" };
  assert.equal(skip(ck, "https://cknewstoday.ca/chatham/sports/2026/12/28/scoreboard-dec-145", "Scoreboard, Dec 28"), true);
  assert.equal(skip(ck, "https://cknewstoday.ca/chatham/sports/2026/12/22/x", "Maroons headed to the GOHL Prospect's Challenge"), false);
});

test("regular posts that aren't stories are left out (found by the town check, December 2026)", () => {
  const at = "https://example.ca/2026/12/24/x/";
  for (const [name, out, stays] of [
    ["TBNewsWatch", "VIDEO: Region hit with major winter storm", "Region hit with major winter storm"],
    ["The Morrisburg Leader", "This week’s headlines in The Leader — December 23, 2026", "This week’s storm closes roads"],
    ["Kawartha411", "Thursday’s Feature Home Of The Day!", "Assault Charges Laid After Disturbance In Lindsay"],
    ["Kawartha411", "Christmas Weather Forecast For The City Of Kawartha Lakes", "Weather Warning Issued For The City Of Kawartha Lakes"],
    ["Countylive", "HELP WANTED – career, volunteer & employment", "Donors help kickstart outdoor education at South Shore Nature Centre"],
    ["Renfrew Today", "Looking for the cheapest gas? Here’s where Renfrew drivers can find the lowest prices", "Gas line break closes Renfrew street"],
    ["The Temiskaming Speaker", "The Speaker December 23, 2026", "The Speaker, December’s guest at the legion"],
  ]) {
    assert.equal(skip({ name }, at, out), true, out);
    assert.equal(skip({ name }, at, stays), false, stays);
  }
});

test("The Temiskaming Speaker's e-editions and My Broadcasting's station contests are left out (December 2026)", () => {
  const speaker = { name: "The Temiskaming Speaker" };
  assert.equal(skip(speaker, "https://speaker.northernontario.ca/the-speaker-december-16-2026/", "The Speaker – December 16, 2026"), true);
  assert.equal(skip(speaker, "https://speaker.northernontario.ca/the-weekender-december-18-2026/", "The Weekender – December 18, 2026"), true);
  // Its stories stay, and so does anything else called "The Speaker"
  assert.equal(skip(speaker, "https://speaker.northernontario.ca/upgrades-to-aging-arena-a-can-of-worms/", "Upgrades to aging arena a ‘can of worms’"), false);
  assert.equal(skip(plain, "https://example.ca/x/", "The Speaker – December 16, 2026"), false);
  const stratford = { name: "My Stratford Now", owner: "My Broadcasting Corporation" };
  const bancroft = { name: "My Bancroft Now", owner: "My Broadcasting Corporation" };
  // The station's own contest, named in title case
  assert.equal(skip(stratford, "https://www.mystratfordnow.com/121330/secret-santa-word-of-the-day-contest/", "Secret Santa Word of the Day Contest"), true);
  // Stories about contests, written as headlines, stay
  assert.equal(skip(stratford, "https://www.mystratfordnow.com/161393/holiday-contest-to-educate-communities-on-fire-safety/", "Holiday contest to educate communities on fire safety"), false);
  assert.equal(skip(bancroft, "https://www.mybancroftnow.com/75749/news/community/x/", "Happy Hilly Hikers top a strong field in tree decorating contest"), false);
  // Other newsrooms are untouched by the station rule
  assert.equal(skip(plain, "https://example.ca/x/", "Stratford Students Win Provincial Speech Contest"), false);
});

test("obituaries are left out from independents too, by address, headline or the paper's own category", async () => {
  assert.equal(skip(plain, "https://www.oakvillenews.org/obituaries/newbold-christine-13073271", "NEWBOLD, Christine"), true);
  assert.equal(skip(plain, "https://tworowtimes.com/obituaries/laura-joy-mcnaughton/", "Laura Joy McNaughton"), true);
  assert.equal(skip(plain, "https://example.ca/x/", "In Loving Memory of Eleanor Staats"), true);
  const { isNoticeCategory } = await import("../app/lib/filters.js");
  assert.equal(isNoticeCategory(["Obituaries"]), true);
  assert.equal(isNoticeCategory(["Card Of Thanks"]), true);
  assert.equal(isNoticeCategory([{ _: "In Memoriam" }]), true);
  assert.equal(isNoticeCategory(["Wellington County", "News"]), false);
  // A news story about someone's death stays
  assert.equal(skip(plain, "https://www.baytoday.ca/local-news/womens-and-education-advocate-eunice-saari-passes-at-96-13057101", "Women's and education advocate, Eunice Saari passes at 96"), false);
});

test("a family's death notice with nothing to mark it is told by its name-only headline and its wording together", () => {
  const speaker = { name: "The Temiskaming Speaker" };
  const s = (title, description) => shouldSkip(speaker, { link: "https://speaker.northernontario.ca/x/", title, description });
  const berni = "Surrounded by the love of her family, Bernadette ‘Berni’ Norum (nee Beauchamp) passed away peacefully in St. Albert on November 16, 2026, at the age of 86.";
  assert.equal(s("Bernadette ‘Berni’ Norum", berni), true);
  assert.equal(s("LABELLE, RACHEL", "Rachel passed away peacefully at home."), true);
  assert.equal(s("IKOLA, Geri (Geraldine) Lois (nee Williamson)", "Predeceased by her husband."), true);
  // News, and features headed with a name, stay
  assert.equal(s("Women's and education advocate, Eunice Saari passes at 96", "Saari passed away peacefully on Tuesday, her family said."), false);
  assert.equal(s("Former mayor passed away peacefully, family says", berni), false);
  assert.equal(s("Bernadette Norum", "The curler talks about 40 years on the ice."), false);
  assert.equal(s("Cobalt Council", "Council meets Tuesday."), false);
  assert.equal(s("GIVING SEASON", undefined), false);
});

test("Toronto Star's highway closures and weekly crime maps, TBNewsWatch's newscast, APTN's French items, NO's event ads", () => {
  const star = { name: "Toronto Star" };
  assert.equal(skip(star, "https://www.thestar.com/news/gta/local-crime/where-auto-thefts-in-etobicoke-were-reported-this-week/article_1.html", "Where auto thefts in Etobicoke were reported this week"), true);
  assert.equal(skip(star, "https://www.thestar.com/news/gta/x/article_2.html", "Toronto highway closures for planned roadwork on Nov. 24"), true);
  assert.equal(skip(star, "https://www.thestar.com/news/gta/x/article_3.html", "Inside the making of a teenaged contract killer"), false);
  assert.equal(skip({ name: "TBNewsWatch", kind: "village" }, "https://www.tbnewswatch.com/local-news/x-1", "TBT Newshour: December 1, 2026"), true);
  const aptn = { name: "APTN News" };
  assert.equal(skip(aptn, "https://www.aptnnews.ca/reportages/survivants-de-louvicourt-le-juge-a-tranche/"), true);
  assert.equal(skip(aptn, "https://www.aptnnews.ca/featured/aptn-nouvelles-nationales-27-novembre-2026/", "APTN Nouvelles nationales – 27 novembre 2026"), true);
  assert.equal(skip(aptn, "https://www.aptnnews.ca/national-news/federal-government-announces-overhaul-to-nutrition-north-canada/", "Federal government announces overhaul to Nutrition North Canada"), false);
  const no = { name: "National Observer" };
  assert.equal(skip(no, "https://www.nationalobserver.com/2026/12/10/opinion/x", "Max Fawcett & Rachel Gilmore debate Bill C-39 on Zoom. Subscriber-exclusive"), true);
  assert.equal(skip(no, "https://www.nationalobserver.com/2026/11/27/news/mark-carney-climate-denier-join-us-live-debate", "Is Mark Carney a climate denier? Join us for a live debate"), true);
});

test("video clips, livestreams and podcast episodes are left out, from every newsroom (December 2026)", () => {
  const xtra = { name: "Xtra" }, no = { name: "National Observer" }, soo = { name: "SooToday", kind: "village" };
  assert.equal(skip(xtra, "https://xtramagazine.com/video/priyanka-documentary-285894"), true);
  assert.equal(skip(no, "https://www.nationalobserver.com/podcast/power-lines/where-did-climate-politics-go-wrong"), true);
  assert.equal(skip(soo, "https://www.sootoday.com/videos/city-council/live-dec-7-city-council-13102814"), true);
  assert.equal(skip(plain, "https://example.ca/podcasts/episode-12/"), true);
  assert.equal(skip(plain, "https://example.ca/audio/council-recording/"), true);
  // Written stories stay, even with "video" in the headline or the address
  assert.equal(skip(village, "https://www.newmarkettoday.ca/local-news/video-surreal-newmarket-students-win-national-songwriting-contest-13093677"), false);
  assert.equal(skip(xtra, "https://xtramagazine.com/culture/tv-representation-285421", "Video: LGBTQ2S+ representation on TV"), false);
  assert.equal(skip(no, "https://www.nationalobserver.com/2026/12/01/news/neighbourhood-watch-program-returns"), false);
});

test("a local CBC station keeps only its own desk's stories", () => {
  const hamilton = { name: "CBC Hamilton", desk: "hamilton" };
  assert.equal(skip(hamilton, "https://www.cbc.ca/news/canada/hamilton/seaspan-ontario-shipyards-st-catharines-ontario-9.7443570?cmp=rss"), false);
  assert.equal(skip(hamilton, "https://www.cbc.ca/news/health/mpox-cases-rising-canada-9.7441916?cmp=rss"), true);
  assert.equal(skip(hamilton, "https://www.cbc.ca/news/canada/toronto/delivery-drivers-licensing-e-bikes-9.7442321?cmp=rss"), true);
  assert.equal(skip(hamilton, "https://www.cbc.ca/player/play/9.7439287?cmp=rss"), true);
  // CBC Toronto, a standing source, is unchanged
  assert.equal(skip({ name: "CBC Toronto" }, "https://www.cbc.ca/news/canada/toronto/x-9.1"), false);
});

test("Metroland's daily notices and round-ups are left out, its news about roads isn't", () => {
  const src = { name: "DurhamRegion", kind: "metroland" }, at = "https://www.durhamregion.com/news/x/article_1.html";
  for (const t of ["Durham highway closures for planned roadwork on Dec. 28", "Niagara highway closures for planned roadwork on Dec. 11",
    "Ontario News Today: Coyote capture planned, food and product recalls", "Ontario News This Week: 60-acre sports park planned, blue bins change",
    "St. Catharines Today: Brock students blast new AI program + Catholic board calls for reinstatement of student trustee",
    "Top St. Catharines headlines this week: Lincoln Fabrics' new local owner ready to 'do Niagara proud'", "What were you reading this year? Top 2026 online headlines at Niagara Dailies"])
    assert.equal(skip(src, at, t), true, t);
  for (const t of ["Highway 407 tolls to rise in February", "Durham council asks for fewer highway closures", "Ontario news publishers win tax credit", "Top doctor in Durham steps down",
    "Whitby today: what a century changed", "Students want two things today: rent control + transit passes"])
    assert.equal(skip(src, at, t), false, t);
  assert.equal(skip({ name: "Kingstonist" }, "https://www.kingstonist.com/news/x", "Ontario News Today: a new show"), false, "only Metroland's");
});
