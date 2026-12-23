# Backlog

Agreed with Raj, not started yet. Take an item off when it's done.
Last updated December 23, 2026.

## Waiting on Raj

- **Google Search Console and Bing Webmaster Tools** (about 10 minutes each).
  - Google: add a Domain property for `debrief.to`, verified with a TXT record at Porkbun (blank host).
  - Then submit `sitemap.xml`, which lists 415 pages.
  - Bing: use "Import from Google Search Console".
- **Account security.** Two-factor login on Porkbun, GitHub, Vercel, the Redis host and the email behind them; auto-renew and Domain Lock on at Porkbun; a rule for `main` in GitHub (pull requests and passing checks required); Dependabot alerts on (still off on December 22).
- **The newest Editor's Pick in the main feed.** Live since pull request #53 (December 21) as a preview: keep it, or take it off?
- **Newsrooms that show nothing, or will soon.** For each, remove it, email it, or keep it listed?
  - The Walrus refuses us, on purpose, since October 6.
  - The Napanee Beaver drops every connection, since October 16, though its website still publishes.
  - The Ottawa Citizen sends a block page instead of its feed, since December 5, and since December 22 often refuses us outright (403).
  - The Bruce Peninsula Press refuses us (403).
  - The Orangeville Citizen: every feed address is "not found", December 17. Its new feed address is unknown.
  - Two Row Times: nothing new since November 18, on its website too.
- **Shorter storage for towns nobody reads** (point 4 of the December 2 audit). Keep a newsroom's stories about 7 days after its towns leave collection, instead of 33: on December 22 that was 8.1 MB from 59 newsrooms, about a third of the 23 MB in use. The catch: a reader reopening such a town sees a thin Week and Month until collection catches up (Hamilton's page opened with one headline on December 22).
- **The cron-job.org token** needs renewing by November 2, 2027 (GitHub → Settings → Developer settings → Fine-grained tokens), and paste the new one into the cron-job.org job's Authorization header.

## Ready when Raj says go

- **Test every town, 25 at a time, and find the missing owners.** Not started; Raj will say when.
  - A read-only check of what readers see in each of the 413 towns this week, on a preview copy, without signing towns up for collection or asking Metroland's papers directly. About 20 minutes to build, then 17 batches of 1 to 2 minutes. Per town:
    - stories this week, and how many come from the town's own newsroom rather than the region's
    - errors, and the council box
    - quality: junk of the kinds the archive audit flags (`/api/health?shelves=1`), the same story twice on the page, and how old the newest story is
  - **Owners for the 39 local newsrooms without one**, done in the same pass, since each batch already has each town's newsrooms in front of us. The About page shows who owns or funds each newsroom; these show nothing until a source confirms the owner (the newsroom's About page, masthead or company records). Raj sees the list with its sources before anything goes on the site. On December 21: CityNews Kitchener, The Public Record, Wellington Advertiser, The Chronicle-Journal, Arnprior Today, Aylmer Express, Bancroft This Week, Bruce Peninsula Press, Shelburne Free Press, Seaway News, Countylive, Eganville Leader, Exeter Lakeshore Times, Fort Frances Times, The Highlander, Kawartha411, The Morrisburg Leader, Niagara-on-the-Lake Local, Oakville News, Woolwich Observer, The Independent, Haldimand Press, River Town Times, Southpoint Sun, NewsNow, The Meaford Independent, West Nipissing This Week, kawarthaNOW, Pembroke Today, Napanee Today, The Napanee Beaver, Strathroy Today, Renfrew Today, The Temiskaming Speaker, Kingstonist, Your Kenora, The Review, Orangeville Citizen, Manitoulin Expositor.

## Website work, most useful first

1. **Council meetings for the 293 towns without a council box.** Surveyed December 21 (docs/council-systems.md):
   - 3 are on eSCRIBE under another name (Brock, Kingsville, The North Shore): an entry each in councils.js, after checking their meeting addresses.
   - 89 have a public CivicWeb portal: one new reader would cover them. 17 more have CivicWeb documents only, and 6 are behind a sign-in.
   - 178 weren't identified (Legistar, Diligent, their own websites, or something else), Ajax among them: to look at by hand, largest first.
2. **A feed for each town for news reader apps** (`/kingston/feed.xml`). Parked by Raj: nice to have, not a priority.

## Watching

- **Metroland/Torstar papers turned away with "too many requests"** (429), from Vercel and from GitHub's network alike. We ask each paper once per run, slowly, so this is their limit and not to be worked around. 75 towns depend on one of these papers for their own news; when it has nothing in the week, their tab shows the region's newsroom instead.
- **The collector.** Runs hourly at :47 (cron-job.org) and :17 (GitHub's schedule, often late), each in two parts of four minutes, so every publication is reached. The nightly stats report lists failures.
- **Database space: talk it over with Raj after December 4.** 80% of the free 30 MB on December 2, 77% (23.0 MB) on December 22. At 85% the oldest days start being trimmed early.
  - On December 4, towns nobody has opened for 30 days leave collection. On December 2 that was 24 towns and 51 newsrooms, 10 MB (Hamilton, Mississauga, Brampton, Peterborough, Sudbury, Thunder Bay, Windsor...). Their stories then expire over the following month.
  - The archive audit (`/api/health?shelves=1`) shows the effect: totals, and each newsroom's space.
- **Toronto's council box** says the new council's schedule isn't published as open data yet. It fills on its own once the City publishes the 2026–2030 file.
- **Quiet newsrooms.** On December 22 the Wiarton Echo and West Nipissing This Week had posted nothing for 10 days. Their feeds still answer; if they stay quiet, they join the list of newsrooms that show nothing.

## Later, not now

- **Drop the stories no reader can see** (point 3 of the December 2 audit). Raj: on hold, maybe come back to it later. The page shows at most 5 stories a day from each Toronto, Ontario or Canada newsroom and 15 from each local one, in every tab, but the archive keeps everything a newsroom publishes: on December 2, 5,399 stories (22%) were past those limits. Once a day is over, those could be deleted, keeping each newsroom's newest 5 (or 15) from that day. Readers would see no difference; it only saves space (about 2.7 MB after December 4). The one thing lost: if the limits are ever raised, past days can't be filled back in. Related, and a separate decision: which stories a busy newsroom gets on the page (the newest 5, not the most important), raised by Raj as a worry about real news being buried.
- **Store each story more compactly.** Raj: not now, keep in mind. Each story takes about 720 bytes, and a third of that is its web address, stored twice (once in the shelf's date index, once as the key to the story). Storing the address once and using shorter field names would give about 25% more room. Every stored story changes shape, so it needs a careful move of what's already there. Only worth it if space gets tight again after December 4.
- **The same story on two shelves.** A Metroland town (Whitby, Oshawa...) is collected from both its own section and the whole region's feed, which repeat each other: about 3,400 stories stored twice on December 2.

## Known, leave for now

- **Death notices from The Temiskaming Speaker.** Nothing in their address, category or headline (just the person's name) marks them as death notices, so no rule can tell them from stories without catching real news. They're rare: on December 22 one (from November 25) was in Temiskaming Shores' month view.
- **"`url.parse()` is deprecated" in the server logs.** It comes from `rss-parser`, unmaintained since 2023. It's harmless: Node still supports it. Replacing the library would touch every feed fetch.
