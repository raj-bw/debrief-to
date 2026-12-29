# Backlog

Agreed with Raj, not started yet. Take an item off when it's done.
Last updated December 29, 2026.

## Waiting on Raj

- **Google Search Console and Bing Webmaster Tools** (about 10 minutes each).
  - Google: add a Domain property for `debrief.to`, verified with a TXT record at Porkbun (blank host).
  - Then submit `sitemap.xml`, which lists 416 pages.
  - Bing: use "Import from Google Search Console".
- **Account security.** Two-factor login on Porkbun, GitHub, Vercel, the Redis host and the email behind them; auto-renew and Domain Lock on at Porkbun; a rule for `main` in GitHub (pull requests and passing checks required); Dependabot alerts on (still off on December 22).
- **Local stories among the Editor's Picks.** None of the 48 on December 29 came from a local newsroom. Raj asked what to add; examples given that day, no answer yet.
- **Newsrooms that show nothing, or will soon.** For each, remove it, email it, or keep it listed?
  - The Walrus refuses the live site (403) under both names, though its robots.txt leaves the feed open to everyone and a preview of the site gets in under either. So it's not our name or a stated wish: Cloudflare turns away the address the live site shares with strangers. Asked once a day since December 29, in case the block lifts (Raj's choice). The refusal is Cloudflare's automatic robot check ("Just a moment...", `cf-mitigated: challenge`), not a ban; December 29's has the reference a7169f250ab44a0b. `/api/health?doors=walrus` shows the latest. If nothing changes in a few weeks: write to them with its reference number, or take it off the list. Not: asking from another address.
  - The Ottawa Citizen sends a block page instead of its feed, since December 5, and since December 22 often refuses us outright (403).
  - The Orangeville Citizen: every feed address is "not found", December 17. Its new feed address is unknown.
  - Two Row Times: nothing new since November 18, on its website too.
- **YorkRegion.com's stories in Chinese**, about five a month, most of them also there in English. They show in the York Region towns' tabs, Markham's most of all. APTN's French reports are left out because the site is in English; the same here, or keep them for the readers who'd want them?
- **The cron-job.org token** needs renewing by November 2, 2027 (GitHub → Settings → Developer settings → Fine-grained tokens), and paste the new one into the cron-job.org job's Authorization header.

## Ready when Raj says go

- **Owners still to confirm (7)**: Countylive, Kawartha411, The Highlander, The Meaford Independent, The Temiskaming Speaker, Wellington Advertiser, West Nipissing This Week. The sources found on December 29 name who runs them, not who owns them ([docs/newsroom-owners.md](docs/newsroom-owners.md)), so the About page says nothing. Asking each by email would settle it.
- **Tillsonburg's own paper.** The Tillsonburg Post is in the Grant Haven feed we already read; Tillsonburg's tab shows the Simcoe Reformer. One line in `app/lib/publishers.js`.
- **Test every town again** in an ordinary week. `/api/health?towncheck=1&offset=0`, 25 towns at a time, two minutes apart. The first run is below, under "Known".

## Website work, most useful first

1. **Council meetings for the towns still without a council box.** Surveyed December 21, corrected December 23 (docs/council-systems.md):
   - 3 turned out to have a namesake's CivicWeb portal (Armstrong, Hudson, Tecumseh), so theirs is still to be found. 17 have CivicWeb documents only, and 6 are behind a sign-in.
   - 4 have an eSCRIBE portal with no meetings in it (Kingsville, Moonbeam, North Glengarry, Perth East), so they publish somewhere else.
   - 178 weren't identified (Legistar, Diligent, their own websites, or something else), Ajax among them: to look at by hand, largest first.
2. **A feed for each town for news reader apps** (`/kingston/feed.xml`). Parked by Raj: nice to have, not a priority.

## Watching

- **Metroland/Torstar papers turned away with "too many requests"** (429). We ask each paper once per run, slowly, so this is their limit and not to be worked around. Asking again from GitHub's network stopped on December 29: in a month it had made stories arrive about 3 hours sooner (half of the Toronto Star's, 4 hours), and 8 in 10 of those requests were refused too. 75 towns depend on one of these papers for their own news; when it has nothing in the week, their tab shows the region's newsroom instead.
- **Seaway News runs late.** Read by its local section's RSS since December 29, because its robots.txt asks automated readers to stay out of `/wp-json/`, where we read it before. That RSS was about four days behind then. Raj: use it, and keep an eye on it. The Postmedia papers (London Free Press checked), The Review and Kingstonist have no such rule.
- **Newsrooms asked under our own name only** (`ownName` in `app/lib/publishers.js` and `sources.js`), since December 29: The Napanee Beaver (its first answer since October), Kingstonist, The Review and Bruce Peninsula Press, which all turn away the browser's name, and The Walrus, which still refuses (see above). The Napanee Beaver's and Kingstonist's host now and then answers with a robot check instead of the feed (one of the Beaver's seven answers that night). That's not to be worked around; the next hour's request is asked as usual.
- **The collector.** Runs hourly at :47 (cron-job.org) and :17 (GitHub's schedule, often late), each in two parts of four minutes, so every publication is reached. The nightly stats report lists failures.
- **Database space: talk it over with Raj after December 4.** 80% of the free 30 MB on December 2, 77% (23.0 MB) on December 22. At 85% the oldest days start being trimmed early.
  - Since December 23, a daily tidy (app/lib/tidy.js) removes a newsroom's shelf a week after its towns leave collection, and stories over two weeks old that take more than 15 presses of "Show more" to reach in every tab (`MONTH_PRESSES`). `/api/health?tidy=1` says what it would remove now; `lastTidy` in the health report, what it last did.
  - The archive audit (`/api/health?shelves=1`) shows the effect: totals, and each newsroom's space.
- **Toronto's council box** says the new council's schedule isn't published as open data yet. It fills on its own once the City publishes the 2026–2030 file.
- **Quiet newsrooms.** On December 29, on a Christmas break by the look of it: The Highlander, the Fort Frances Times and the St. Thomas Times-Journal (last stories December 17), Bruce Peninsula Press (December 15) and West Nipissing This Week (December 11). Their feeds still answer. If they're silent in mid-January, they join the list of newsrooms that show nothing.
- **West Northumberland** (Cobourg, Port Hope, Hamilton Township): none of its stories are in Grant Haven's shared feed, which held only Tillsonburg's 20 newest on December 29. Those towns then depend on NorthumberlandNews.

## Long-term plan

- **Ideas from other news aggregators.** Researched December 29, 2026; remind Raj once the changes of that day are live. In this order: who owns each newsroom, free and easy to find (Ground News charges for it; the About page already lists it), a "You're caught up" line at the end of Today (Kagi News), and links to Documenters Canada's meeting notes beside Toronto's council box, with their permission (it began with The Green Line). Not: bias scores, AI summaries, ranking.

## Decided, so it isn't asked again

- **The newest Editor's Pick stays in the main feed** (December 29), after a trial since December 21.
- **A Metroland town's tab shows the town's own section only** (December 29), not the region's news filed as the town's. 40 towns. All 40 sections checked that day (they answer with their newest 60 stories each; 7% of the stories are filed under more than one town, being about the whole region):
  - Most have several stories a week; Clarington, Oshawa and Burlington one or two a day.
  - 7 had nothing in the last seven days (Bracebridge, Brighton, Clearview, Fort Erie, King, North Grenville, Orangeville). Unless another newsroom covers the town, its tab then shows the region's newsroom under the region's name.
  - 9 had five or fewer in 30 days: Clearview none, New Tecumseth and Orangeville 2, Bracebridge, Brighton and North Grenville 3, Arnprior 4, Gravenhurst and Welland 5.
- **Queen's Park Observer** isn't carried (December 29): 19 of its last 20 editions were for paying subscribers, at $56.50 a month.

## Later, not now

- **Which stories a busy newsroom gets on the page**: its newest 5 (or 15), not its most important. Raised by Raj as a worry about real news being buried. Stories over the limit are deleted once they're over two weeks old (app/lib/tidy.js), so if the limits are ever raised, older days can't be filled back in.
- **Store each story more compactly.** Raj: not now, keep in mind. Each story takes about 720 bytes, and a third of that is its web address, stored twice (once in the shelf's date index, once as the key to the story). Storing the address once and using shorter field names would give about 25% more room. Every stored story changes shape, so it needs a careful move of what's already there. Only worth it if space gets tight again after December 4.
- **The same story on two shelves.** A Metroland town (Whitby, Oshawa...) is collected from both its own section and the whole region's feed, which repeat each other: about 3,400 stories stored twice on December 2.

## Known, leave for now

- **Every town, tested December 29, 2026** (what a first reader sees this week; a holiday week). 414 towns, no page failed to build:
  - 118 show news from their own newsroom, 21 of those only one to three stories. 255 show their region's.
  - 19 had an empty tab because the only newsroom covering them was on a break: Elgin County (6), Haliburton County (4), Rainy River District (9). They now show its last six stories and say there's nothing new.
  - Dufferin County's 6 townships had an empty tab since the Orangeville Citizen's feed went (December 17). The Shelburne Free Press now covers them too.
  - 2 (Northern Bruce Peninsula, West Nipissing) got an empty tab on a first visit where their region's newsroom should have stood in. Fixed.
  - 20 depend on a Metroland or Torstar paper that isn't in collection and wasn't asked, so they weren't tested: Orangeville, Muskoka (6), Northumberland (7), Peel (3), and North Dumfries, Wellesley and Wilmot.
  - 205 have a council box, Toronto one of its own, 208 none.
  - Left out from now on: Bayshore's newscast recordings and score lists, CK News Today's scoreboards, TBNewsWatch's video reports, Kawartha411's "Feature Home Of The Day!" and daily forecast, gas prices in Renfrew, Arnprior and Exeter, job ads, contents lists, and a story run a second time under "MUST READ:" and the like.

- **"`url.parse()` is deprecated" in the server logs.** It comes from `rss-parser`, unmaintained since 2023. It's harmless: Node still supports it. Replacing the library would touch every feed fetch.
