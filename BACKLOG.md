# Backlog

Agreed with Raj, not started yet. Take an item off when it's done.
Last updated December 29, 2026.

## Waiting on Raj

- **Google Search Console and Bing Webmaster Tools** (about 10 minutes each).
  - Google: add a Domain property for `debrief.to`, verified with a TXT record at Porkbun (blank host).
  - Then submit `sitemap.xml`, which lists 416 pages.
  - Bing: use "Import from Google Search Console".
- **Account security.** Two-factor login on Porkbun, GitHub, Vercel, the Redis host and the email behind them; auto-renew and Domain Lock on at Porkbun; a rule for `main` in GitHub (pull requests and passing checks required); Dependabot alerts on (still off on December 22).
- **The newest Editor's Pick in the main feed.** Live since pull request #53 (December 21) as a preview: keep it, or take it off?
- **Town tabs fed by a Metroland paper show the whole region.** Found December 29, 2026. To come back to with Raj, and decide whether changing it makes sense.
  - What happens: these towns have a section of their own at their Metroland paper, but whenever that request is refused ("too many requests"), `metroland()` in `app/lib/towns.js` asks for the region's news instead and files it as the town's. Pickering's tab had 381 stories in the month to December 28; the paper filed 27 under Pickering, and one of those, the city's 2027 budget, was crowded out by the daily limit.
  - Why it matters: the About page says a tab showing the region is named after the region. In these towns it's named after the town.
  - The change: ask for the town's own section only. It's one line, and the sections we could measure are answered 6 to 14 times a day.
  - The trade-off: a shorter tab, about the town. Measured in December, new stories a day: Stouffville 3.7, Ajax 3.5, Burlington 3.3, Kemptville 2.5, Milton 2.0, Whitby 1.8, Pickering 1.7, Richmond Hill 1.6, Oshawa and Georgina 1.3, East Gwillimbury and Oakville 1.2, St. Catharines 0.8. Gravenhurst, Huntsville, Orangeville and Alliston had next to none; with nothing in the week, a town's tab shows its region's newsroom, as it already does elsewhere.
  - The 40 towns, by paper. An asterisk means another newsroom covers the town too, so its tab has more than this paper's stories (13 of them).
    - DurhamRegion: Ajax, Brock, Clarington, Oshawa, Pickering, Scugog, Uxbridge, Whitby
    - YorkRegion.com: Aurora*, East Gwillimbury, Georgina, King, Markham, Richmond Hill, Vaughan, Whitchurch-Stouffville
    - Niagara This Week: Fort Erie*, Grimsby*, Niagara Falls*, Niagara-on-the-Lake*, Port Colborne, St. Catharines*, Welland*
    - InsideOttawaValley: Arnprior*, Carleton Place, Mississippi Mills, North Grenville*, Renfrew*, Smiths Falls
    - InsideHalton: Burlington*, Milton*, Oakville*
    - MuskokaRegion: Bracebridge, Gravenhurst, Huntsville
    - Simcoe.com: Clearview, New Tecumseth (Alliston), Wasaga Beach
    - NorthumberlandNews: Brighton
    - Orangeville.com: Orangeville
- **Local stories among the Editor's Picks.** None of the 48 on December 29 came from a local newsroom. Raj asked what to add; examples given that day, no answer yet.
- **Newsrooms that show nothing, or will soon.** For each, remove it, email it, or keep it listed?
  - The Walrus refuses the live site (403) under both names, though its robots.txt leaves the feed open to everyone and a preview of the site gets in under either. So it's not our name or a stated wish: Cloudflare turns away the address the live site shares with strangers. Asked once a day since December 29, in case the block lifts (Raj's choice). The refusal is Cloudflare's automatic robot check ("Just a moment...", `cf-mitigated: challenge`), not a ban; December 29's has the reference a7169f250ab44a0b. `/api/health?doors=walrus` shows the latest. If nothing changes in a few weeks: write to them with its reference number, or take it off the list. Not: asking from another address.
  - The Ottawa Citizen sends a block page instead of its feed, since December 5, and since December 22 often refuses us outright (403).
  - The Orangeville Citizen: every feed address is "not found", December 17. Its new feed address is unknown.
  - Two Row Times: nothing new since November 18, on its website too.
- **The cron-job.org token** needs renewing by November 2, 2027 (GitHub → Settings → Developer settings → Fine-grained tokens), and paste the new one into the cron-job.org job's Authorization header.

## Ready when Raj says go

- **Test every town, 25 at a time, and find the missing owners.** Not started; Raj will say when.
  - A read-only check of what readers see in each of the 414 towns this week, on a preview copy, without signing towns up for collection or asking Metroland's papers directly. About 20 minutes to build, then 17 batches of 1 to 2 minutes. Per town:
    - stories this week, and how many come from the town's own newsroom rather than the region's
    - errors, and the council box
    - quality: junk of the kinds the archive audit flags (`/api/health?shelves=1`), the same story twice on the page, and how old the newest story is
  - **Owners for the 39 local newsrooms without one**, done in the same pass, since each batch already has each town's newsrooms in front of us. The About page shows who owns or funds each newsroom; these show nothing until a source confirms the owner (the newsroom's About page, masthead or company records). Raj sees the list with its sources before anything goes on the site. On December 21: CityNews Kitchener, The Public Record, Wellington Advertiser, The Chronicle-Journal, Arnprior Today, Aylmer Express, Bancroft This Week, Bruce Peninsula Press, Shelburne Free Press, Seaway News, Countylive, Eganville Leader, Exeter Lakeshore Times, Fort Frances Times, The Highlander, Kawartha411, The Morrisburg Leader, Niagara-on-the-Lake Local, Oakville News, Woolwich Observer, The Independent, Haldimand Press, River Town Times, Southpoint Sun, NewsNow, The Meaford Independent, West Nipissing This Week, kawarthaNOW, Pembroke Today, Napanee Today, The Napanee Beaver, Strathroy Today, Renfrew Today, The Temiskaming Speaker, Kingstonist, Your Kenora, The Review, Orangeville Citizen, Manitoulin Expositor.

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
- **Quiet newsrooms.** On December 22 the Wiarton Echo and West Nipissing This Week had posted nothing for 10 days. Their feeds still answer; if they stay quiet, they join the list of newsrooms that show nothing.

## Long-term plan

- **Ideas from other news aggregators.** Researched December 29, 2026; remind Raj once the changes of that day are live. In this order: who owns each newsroom, free and easy to find (Ground News charges for it; the About page already lists it), a "You're caught up" line at the end of Today (Kagi News), and links to Documenters Canada's meeting notes beside Toronto's council box, with their permission (it began with The Green Line). Not: bias scores, AI summaries, ranking.

## Decided, so it isn't asked again

- **Queen's Park Observer** isn't carried (December 29): 19 of its last 20 editions were for paying subscribers, at $56.50 a month.

## Later, not now

- **Which stories a busy newsroom gets on the page**: its newest 5 (or 15), not its most important. Raised by Raj as a worry about real news being buried. Stories over the limit are deleted once they're over two weeks old (app/lib/tidy.js), so if the limits are ever raised, older days can't be filled back in.
- **Store each story more compactly.** Raj: not now, keep in mind. Each story takes about 720 bytes, and a third of that is its web address, stored twice (once in the shelf's date index, once as the key to the story). Storing the address once and using shorter field names would give about 25% more room. Every stored story changes shape, so it needs a careful move of what's already there. Only worth it if space gets tight again after December 4.
- **The same story on two shelves.** A Metroland town (Whitby, Oshawa...) is collected from both its own section and the whole region's feed, which repeat each other: about 3,400 stories stored twice on December 2.

## Known, leave for now

- **"`url.parse()` is deprecated" in the server logs.** It comes from `rss-parser`, unmaintained since 2023. It's harmless: Node still supports it. Replacing the library would touch every feed fetch.
