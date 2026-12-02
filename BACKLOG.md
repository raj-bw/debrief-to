# Backlog

Agreed with Raj, not started yet. Take an item off when it's done.
Last updated December 2, 2026.

## Waiting on Raj

- **Google Search Console and Bing Webmaster Tools** (about 10 minutes each).
  - Google: add a Domain property for `debrief.to`, verified with a TXT record at Porkbun (blank host).
  - Then submit `sitemap.xml`, which lists 414 pages.
  - Bing: use "Import from Google Search Console".
- **Account security.** Two-factor login on Porkbun, GitHub, Vercel, the Redis host and the email behind them; auto-renew and Domain Lock on at Porkbun; a rule for `main` in GitHub (pull requests and passing checks required); Dependabot alerts on.
- **The Walrus and The Napanee Beaver** are on the newsroom list but show nothing: The Walrus has refused us since October 6 (on purpose), the Napanee Beaver has been down since October 16 and its last stored stories expired November 18. Remove them, or keep them listed?
- **The cron-job.org token** needs renewing by November 2, 2027 (GitHub → Settings → Developer settings → Fine-grained tokens), and paste the new one into the cron-job.org job's Authorization header.

## Ready when Raj says go

- **Test every town, 25 at a time.** A read-only check of what readers see in each of the 412 towns this week, on a preview copy, without signing towns up for collection or asking Metroland's papers directly. About 20 minutes to build, then 17 batches of 1 to 2 minutes. Per town:
  - stories this week, and how many come from the town's own newsroom rather than the region's
  - errors, and the council box
  - quality: junk of the kinds the archive audit flags (`/api/health?shelves=1`), the same story twice on the page, and how old the newest story is

## Website work, most useful first

1. **Show the newest Editor's Pick in the main feed.** Picks are only behind the Editor's Picks button today. Small.
2. **Put the latest headlines in the page itself, rendered on the server.** The front page and town pages arrive as loading placeholders, and stories load afterwards. With headlines in the HTML, Google sees real local news and phones show stories sooner. Medium; worth it once the sitemap is in Search Console.
3. **Sharing.**
   - A share button on stories and town pages that opens the phone's own share menu.
   - A preview image per town ("Kingston news — Debrief.TO") so shared links look local.
   - Almost all visitors type the address, so word of mouth is how the site grows. Small to medium.
4. **Owners for the 39 local newsrooms without one.** The About page shows who owns or funds each newsroom; these 39 show nothing until their owner is confirmed.
5. **Council meetings for towns not on eSCRIBE**, like Ajax and Brock. They publish their agendas some other way, so they have no council box. Each needs its own reader, one portal type at a time.
6. **A feed for each town for news reader apps** (`/kingston/feed.xml`). Parked by Raj: nice to have, not a priority.

## Watching

- **Metroland/Torstar papers turned away with "too many requests"** (429), from Vercel and from GitHub's network alike. We ask each paper once per run, slowly, so this is their limit and not to be worked around. 75 towns depend on one of these papers for their own news; when it has nothing in the week, their tab shows the region's newsroom instead.
- **The collector.** Runs hourly at :47 (cron-job.org) and :17 (GitHub's schedule, often late), each in two parts of four minutes, so every publication is reached. The nightly stats report lists failures.
- **Database space: talk it over with Raj after December 4.** 80% of the free 30 MB on December 2. At 85% the oldest days start being trimmed early.
  - On December 4, towns nobody has opened for 30 days leave collection. On December 2 that was 24 towns and 51 newsrooms, 10 MB (Hamilton, Mississauga, Brampton, Peterborough, Sudbury, Thunder Bay, Windsor...). Their stories then expire over the following month.
  - The archive audit (`/api/health?shelves=1`) shows the effect: totals, and each newsroom's space.
- **Toronto's council box** says the new council's schedule isn't published as open data yet. It fills on its own once the City publishes the 2026–2030 file.

## Later, not now

- **Drop the stories no reader can see** (point 3 of the December 2 audit). Raj: on hold, maybe come back to it later. The page shows at most 5 stories a day from each Toronto, Ontario or Canada newsroom and 15 from each local one, in every tab, but the archive keeps everything a newsroom publishes: on December 2, 5,399 stories (22%) were past those limits. Once a day is over, those could be deleted, keeping each newsroom's newest 5 (or 15) from that day. Readers would see no difference; it only saves space (about 2.7 MB after December 4). The one thing lost: if the limits are ever raised, past days can't be filled back in. Related, and a separate decision: which stories a busy newsroom gets on the page (the newest 5, not the most important), raised by Raj as a worry about real news being buried.
- **Store each story more compactly.** Raj: not now, keep in mind. Each story takes about 720 bytes, and a third of that is its web address, stored twice (once in the shelf's date index, once as the key to the story). Storing the address once and using shorter field names would give about 25% more room. Every stored story changes shape, so it needs a careful move of what's already there. Only worth it if space gets tight again after December 4.
- **The same story on two shelves.** A Metroland town (Whitby, Oshawa...) is collected from both its own section and the whole region's feed, which repeat each other: about 3,400 stories stored twice on December 2.

## Known, leave for now

- **"`url.parse()` is deprecated" in the server logs.** It comes from `rss-parser`, unmaintained since 2023. It's harmless: Node still supports it. Replacing the library would touch every feed fetch.
