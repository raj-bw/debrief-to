/* ---- Every local newsroom we carry, and the towns it serves ----
   One record per newsroom. `serves` comes from Raj's Ontario publisher
   research, corrected to the official municipality names; how each one is
   fetched was verified on 22 September 2026, by hand, one site at a time.

   How a newsroom reaches a reader (see towns.js):
     - serving three municipalities or fewer, it is each of those towns' own
       paper, and the tab carries the town's name;
     - serving more, it is the paper for an area, and the tab carries the
       area's name (`area`) — except in its `home` town, where it is simply
       the local paper.
   Naming a tab "Wawa" when what fills it is SooToday would overstate what
   the reader is getting. "Algoma District" doesn't.

   Fetching, one of:
     village   a Village Media site; they all share one feed layout
     urls      plain RSS, tried in order
     wp        the WordPress REST API, scoped to one category (Postmedia
               titles that have switched RSS off). categoryId was checked by
               hand; `category` is the slug to fall back on if it moves.
               On 5 Oct 2026 the Brantford Expositor, Northern News, Sarnia
               Observer, Simcoe Reformer, North Bay Nugget and Timmins Daily
               Press turned RSS off too (/feed now answers with the homepage),
               and the Mid-North Monitor became the "mid-north" section of the
               Sudbury Star, so all seven moved here. Each one's "news"
               category is its local news; the wire press releases are filed
               in other categories.
               Seaway News is here too: since 5 Sept 2026 its RSS leaves out
               every news story (the section feeds are empty, and the main one
               holds only its sponsored posts), while its API serves them.
     blox      Metroland and Torstar's platform, asked for its news section,
               or for the sections in `sections`
   and, for plain RSS:
     pages     also read the feed's page 2, 3... (WordPress ?paged=), for
               newsrooms that can post more than 10 stories between two
               collector runs (the collector does; a reader's first visit
               reads page one)
     ownName   asked only as "DebriefTO", never as a browser first (see
               The Walrus in sources.js)
     shelfAs   the address its shelf in the archive is named for, when the
               address we ask has changed (a new name would start it empty)
     slow      a server that takes longer than 8 seconds to answer: the
               background jobs give it 25 (readers are never kept waiting)
     onlyCategories / excludeCategories
               keep only the stories filed under one of these categories, or
               drop those filed under any of them (a sister paper's stories
               on a shared feed, a sports or obituaries section)
     desk      a CBC station's own desk, as in /news/canada/<desk>/: its
               feed also carries other desks' and national stories, and
               video clips, which are left out (see filters.js)

   `owner` is shown on the About page: a company or a family. `ownedBy` is
   for people, shown as "owned by ...". Left blank where we haven't confirmed
   it, rather than guessed. Each one's source is in docs/newsroom-owners.md.

   `paywall` is set only where we checked. Each paper's own article pages
   carry a standard marker (schema.org isAccessibleForFree) that tells
   search engines whether a story is free, and on 23 September 2026 we read
   it on 6–10 recent stories per paper. Every paper was consistent across
   its own stories, but not across its chain:
     paid  — every Torstar daily, and Postmedia's Nugget, Ottawa Citizen and
             Timmins Daily Press
     free  — Postmedia's Brantford Expositor, Sarnia Observer, Simcoe
             Reformer, Northern News and Mid-North Monitor
     no marker — the Postmedia papers read through the WordPress API (London
             Free Press and its town sections, the Whig, Windsor Star and the
             rest). Opened as a first-time reader, stories read in full.
   So only the "paid" group is labelled Sub. The first version of this file
   labelled every Postmedia and Torstar title Sub, which put the label on
   free stories. ---- */

/* Kingstonist turned the browser's name away every hour (403), and let ours
   in straight after, so since December 29, 2026 it's asked under ours only
   (ownName). The same goes for The Review. Its WordPress API is a second way
   in to the same stories, should its RSS fail.

   Not for Seaway News, though it looks the same: it let our name in straight
   after turning the browser's away in all of 832 hourly runs, but refused it
   when the live site asked under that name alone (December 29, 2026). It's
   read by its local section's RSS since that day: its robots.txt asks
   automated readers to stay out of /wp-json/, where we read it before. The
   RSS ran about four days behind then. Its main RSS is only sponsored posts. */
export const KINGSTONIST_API = { kind: "wpjson", api: "https://www.kingstonist.com", allPosts: true };

/* Vista Radio's sites ("My ... Now") run WordPress too. My Kemptville Now's RSS once
   refused Vercel under both names, so it gets the same second way in, only
   tried if its RSS fails. Its sisters have it as well. */
const vistaApi = (host) => ({ kind: "wpjson", api: `https://www.${host}`, allPosts: true });

/* What a Torstar daily is asked for: its own region's sections, council and
   crime. Asked for "news", as Metroland's weeklies are, these answer with the
   chain's whole agency feed, and six stories in a hundred were local (see
   agency.js). Nor for "news/ontario": it is the sister papers' Toronto and
   Hamilton news, seven a day, which would be half of the town's local tab,
   and everyone gets the Star's and CBC's anyway. */
export const dailySections = (region) => [
  `news/${region}`, "news/council", "news/crime", `business/${region}`, `life/${region}`,
];

export const PUBLISHERS = [
  { name: "Aurora Today", village: "auroratoday.ca", owner: "Village Media", serves: ["Aurora"] },
  { name: "Burlington Today", village: "burlingtontoday.com", owner: "Village Media", serves: ["Burlington"] },
  { name: "Dundas Today", village: "dundastoday.com", owner: "Village Media", serves: ["Hamilton"] },
  { name: "Flamborough Today", village: "flamboroughtoday.com", owner: "Village Media", serves: ["Hamilton"] },
  { name: "EloraFergus Today", village: "elorafergustoday.com", owner: "Village Media", serves: ["Centre Wellington"] },
  { name: "Halton Hills Today", village: "haltonhillstoday.ca", owner: "Village Media", serves: ["Halton Hills"] },
  { name: "Milton Today", village: "miltontoday.ca", owner: "Village Media", serves: ["Milton"] },
  { name: "Pelham Today", village: "pelhamtoday.ca", owner: "Village Media", serves: ["Pelham"] },
  { name: "Stratford Today", village: "stratfordtoday.ca", owner: "Village Media", serves: ["Perth East", "Perth South", "Stratford"] },
  { name: "TBNewsWatch", village: "tbnewswatch.com", owner: "Village Media", home: "Thunder Bay", area: "Thunder Bay District", serves: ["Atikokan", "Conmee", "Dorion", "Gillies", "Greenstone", "Manitouwadge", "Neebing", "Nipigon", "O'Connor", "Oliver Paipoonge", "Red Rock", "Schreiber", "Shuniah", "Terrace Bay", "Thunder Bay"] },
  { name: "Barrie Today", village: "barrietoday.com", owner: "Village Media", serves: ["Barrie", "Springwater"] },
  { name: "Orillia Matters", village: "orilliamatters.com", owner: "Village Media", home: "Orillia", area: "Orillia and area", serves: ["Orillia", "Oro-Medonte", "Ramara", "Severn"] },
  { name: "Midland Today", village: "midlandtoday.ca", owner: "Village Media", home: "Midland", area: "North Simcoe", serves: ["Midland", "Penetanguishene", "Tay", "Tiny"] },
  { name: "Guelph Today", village: "guelphtoday.com", owner: "Village Media", serves: ["Guelph", "Guelph/Eramosa"] },
  { name: "BayToday", village: "baytoday.ca", owner: "Village Media", home: "North Bay", area: "Nipissing District", serves: ["Bonfield", "Chisholm", "East Ferris", "Nipissing", "North Bay", "Papineau-Cameron", "South Algonquin", "West Nipissing"] },
  { name: "Sudbury.com", village: "sudbury.com", owner: "Village Media", home: "Greater Sudbury", area: "Sudbury and area", serves: ["Baldwin", "Chapleau", "Espanola", "French River", "Greater Sudbury", "Killarney", "Nairn and Hyman", "Sables-Spanish Rivers", "St. Charles"] },
  { name: "Elliot Lake Today", village: "elliotlaketoday.com", owner: "Village Media", home: "Elliot Lake", area: "North Shore", serves: ["Blind River", "Elliot Lake", "Huron Shores", "North Shore", "Spanish", "Thessalon"] },
  { name: "SooToday", village: "sootoday.com", owner: "Village Media", home: "Sault Ste. Marie", area: "Algoma District", serves: ["Blind River", "Bruce Mines", "Dubreuilville", "Elliot Lake", "Hilton", "Hornepayne", "Huron Shores", "Jocelyn", "Johnson", "Laird", "Macdonald, Meredith", "North Shore", "Plummer Additional", "Prince", "Sault Ste. Marie", "Spanish", "St. Joseph", "Tarbutt", "Thessalon", "Wawa", "White River"] },
  { name: "TimminsToday", village: "timminstoday.com", owner: "Village Media", home: "Timmins", area: "Cochrane District", serves: ["Black River-Matheson", "Cochrane", "Fauquier-Strickland", "Iroquois Falls", "Kapuskasing", "Mattice-Val Côté", "Moonbeam", "Opasatika", "Smooth Rock Falls", "Timmins"] },
  { name: "Arnprior Today", urls: ["https://arnpriortoday.ca/feed"], owner: "My Broadcasting Corporation", serves: ["Arnprior", "McNab/Braeside"] },
  { name: "Aylmer Express", urls: ["https://aylmerexpress.com/feed"], owner: "Hueston family", serves: ["Aylmer", "Malahide"] },
  { name: "Bancroft This Week", urls: ["https://www.bancroftthisweek.com/feed"], home: "Bancroft", area: "North Hastings", owner: "White Pine Media, part of London Publishing", serves: ["Carlow/Mayo", "Faraday", "Hastings Highlands", "Limerick", "South Algonquin", "Tudor and Cashel", "Bancroft"] },
  { name: "Bruce Peninsula Press", urls: ["https://brucepeninsulapress.com/feed"], ownName: true, ownedBy: "Marianne Wood, John Francis and Scott McFarlane", serves: ["Northern Bruce Peninsula"] },
  { name: "Orangeville Citizen", urls: ["https://citizen.on.ca/feed"], pages: 3, area: "Dufferin County", owner: "London Publishing", serves: ["Amaranth", "East Garafraxa", "Grand Valley", "Melancthon", "Mono", "Mulmur"] },
  // The county's news too: with the Citizen's feed gone (December 2026), the
  // townships around Shelburne and Orangeville had an empty tab
  { name: "Shelburne Free Press", urls: ["https://shelburnefreepress.ca/feed"], home: "Shelburne", area: "Dufferin County", owner: "London Publishing", serves: ["Shelburne", "Amaranth", "East Garafraxa", "Grand Valley", "Melancthon", "Mono", "Mulmur"] },
  { name: "CK News Today", urls: ["https://cknewstoday.ca/feed"], owner: "Blackburn Media", serves: ["Chatham-Kent"] },
  { name: "Windsor News Today", urls: ["https://windsornewstoday.ca/feed"], excludeCategories: ["Sports"], owner: "Blackburn Media", home: "Windsor", area: "Windsor-Essex", serves: ["Amherstburg", "Essex", "Kingsville", "Lakeshore", "LaSalle", "Leamington", "Pelee", "Tecumseh", "Windsor"] },
  { name: "Sarnia News Today", urls: ["https://sarnianewstoday.ca/feed"], excludeCategories: ["Sports"], owner: "Blackburn Media", home: "Sarnia", area: "Sarnia-Lambton", serves: ["Brooke-Alvinston", "Dawn-Euphemia", "Enniskillen", "Lambton Shores", "Oil Springs", "Petrolia", "Plympton-Wyoming", "Point Edward", "Sarnia", "St. Clair", "Warwick"] },
  { name: "CKNX News Today", urls: ["https://cknxnewstoday.ca/feed"], owner: "Blackburn Media", area: "Huron County", serves: ["Ashfield-Colborne-Wawanosh", "Bluewater", "Goderich", "Howick", "Huron East", "Huron-Kinloss", "North Huron", "South Huron"] },
  { name: "Seaway News", urls: ["https://www.cornwallseawaynews.com/category/local/feed/"], shelfAs: "https://www.cornwallseawaynews.com#19", home: "Cornwall", area: "Stormont, Dundas and Glengarry", owner: "icimédias", serves: ["Cornwall", "North Dundas", "North Glengarry", "North Stormont", "South Dundas", "South Glengarry", "South Stormont"] },
  { name: "Countylive", urls: ["https://www.countylive.ca/feed"], serves: ["Prince Edward"] },
  { name: "Eganville Leader", urls: ["https://www.eganvilleleader.ca/feed"], owner: "London Publishing and the Aylmer Express", serves: ["Bonnechere Valley", "Killaloe, Hagarty, Richards", "North Algona Wilberforce"] },
  { name: "Exeter Today", urls: ["https://www.exetertoday.ca/feed"], owner: "My Broadcasting Corporation", serves: ["South Huron"] },
  { name: "Fort Frances Times", urls: ["https://fftimes.com/feed"], home: "Fort Frances", area: "Rainy River District", owner: "London Publishing", serves: ["Alberton", "Atikokan", "Chapple", "Dawson", "Emo", "Fort Frances", "La Vallee", "Lake of the Woods", "Morley", "Rainy River"] },
  { name: "The Highlander", urls: ["https://thehighlander.ca/feed"], serves: ["Algonquin Highlands", "Haliburton", "Minden Hills"] },
  { name: "Kawartha411", urls: ["https://www.kawartha411.ca/feed"], serves: ["Kawartha Lakes"] },
  { name: "Manitoulin Expositor", urls: ["https://www.manitoulin.com/feed"], area: "Manitoulin Island", owner: "McCutcheon family", serves: ["Assiginack", "Billings", "Burpee and Mills", "Gordon/Barrie Island", "Gore Bay", "Northeastern Manitoulin", "Tehkummah"] },
  /* Midwestern Newspapers publishes several weeklies on one site. Each has
     its own category feed (the site-wide feed mixed them all under one
     name); five stories a page, a week's issue posted on Thursday, and a
     server that takes about nine seconds per page. */
  { name: "Wingham Advance Times", urls: ["https://midwesternnewspapers.com/category/wingham-advanced-times/feed/"], pages: 3, slow: true, excludeCategories: ["Sports"], owner: "Midwestern Newspapers", serves: ["Howick", "Morris-Turnberry", "North Huron"] },
  { name: "Listowel Banner", urls: ["https://midwesternnewspapers.com/category/listowel-banner/feed/"], pages: 4, slow: true, excludeCategories: ["Sports"], owner: "Midwestern Newspapers", serves: ["North Perth"] },
  { name: "Walkerton Herald-Times", urls: ["https://midwesternnewspapers.com/category/walkerton-herald-times/feed/"], pages: 3, slow: true, excludeCategories: ["Sports"], owner: "Midwestern Newspapers", serves: ["Brockton"] },
  { name: "Mildmay Town Crier", urls: ["https://midwesternnewspapers.com/category/mildmay-town-crier/feed/"], pages: 2, slow: true, excludeCategories: ["Sports"], owner: "Midwestern Newspapers", serves: ["South Bruce"] },
  { name: "The Morrisburg Leader", urls: ["https://www.morrisburgleader.ca/feed"], ownedBy: "Sam, Terry and Mike Laurin", serves: ["South Dundas"] },
  /* Bought by Village Media, with addresses of their own on its system (kind:
     "village"), which puts the same agency sections into their feeds: on December 28, 2026, 12 of the 20
     newest stories in each were The Canadian Press's or The Associated Press's. */
  { name: "Niagara-on-the-Lake Local", urls: ["https://www.notllocal.com/rss"], kind: "village", owner: "Village Media", serves: ["Niagara-on-the-Lake"] },
  { name: "Oakville News", urls: ["https://www.oakvillenews.org/rss"], kind: "village", owner: "Village Media", serves: ["Oakville"] },
  { name: "Woolwich Observer", urls: ["https://observerxtra.com/feed"], owner: "Cathedral Communications", serves: ["Woolwich"] },
  { name: "The Independent", urls: ["https://petrolialambtonindependent.ca/feed"], ownedBy: "Heather Wright", serves: ["Petrolia", "Plympton-Wyoming", "Warwick"] },
  // A week's issue (about 30 stories) goes up at once on Thursday
  { name: "Haldimand Press", urls: ["https://haldimandpress.com/feed/"], pages: 4, excludeCategories: ["Sports", "hockey"], ownedBy: "Kaitlyn Clark and Jillian Taylor", serves: ["Haldimand"] },
  { name: "River Town Times", urls: ["https://www.rivertowntimes.com/blog-feed.xml"], excludeCategories: ["Sports"], ownedBy: "Ron Giofu, Laura D'Alessandro and Dominic D'Alessandro", serves: ["Amherstburg"] },
  { name: "Southpoint Sun", urls: ["https://southpointsun.ca/feed/"], excludeCategories: ["Sports"], ownedBy: "Jim Heyens", serves: ["Kingsville", "Leamington"] },
  { name: "NewsNow", urls: ["https://www.newsnowniagara.com/feed/"], ownedBy: "Mike Williscraft", serves: ["Grimsby", "Lincoln", "West Lincoln"] },
  // Its obituaries, sports and the local MPP's announcements are filed as their own categories
  { name: "The Meaford Independent", urls: ["https://themeafordindependent.ca/feed/"], excludeCategories: ["Obituaries", "Athletics", "Queen's Park News"], serves: ["Meaford"] },
  // Bilingual: each story runs in English ("News") and French ("Actualité")
  { name: "West Nipissing This Week", urls: ["https://westnipissing.com/feed/"], onlyCategories: ["News"], serves: ["West Nipissing"] },
  /* Peterborough and the Kawarthas. Its arts and entertainment, event
     round-ups (encoreNOW, nightlifeNOW) and sponsored business and tourism
     features are left out (see filters.js). */
  { name: "kawarthaNOW", urls: ["https://kawarthanow.com/feed/"], excludeCategories: ["Arts & Entertainment", "Local Business", "Keep It In The Kawarthas"], home: "Peterborough", area: "Peterborough and the Kawarthas", ownedBy: "Jeannine Taylor", serves: ["Asphodel-Norwood", "Cavan Monaghan", "Douro-Dummer", "Havelock-Belmont-Methuen", "Kawartha Lakes", "North Kawartha", "Otonabee-South Monaghan", "Peterborough", "Selwyn", "Trent Lakes"] },
  /* Three sister sites run by a radio newsroom. Only what they file as news
     is kept: the daily gas-price and things-to-do posts, event promotions
     and obituaries are filed apart. */
  { name: "Pembroke Today", urls: ["https://www.pembroketoday.ca/feed/"], pages: 2, onlyCategories: ["Post To 104.9 Pembroke"], home: "Pembroke", area: "Upper Ottawa Valley", owner: "My Broadcasting Corporation", serves: ["Admaston/Bromley", "Bonnechere Valley", "Brudenell, Lyndoch and Raglan", "Deep River", "Greater Madawaska", "Head, Clara and Maria", "Horton", "Killaloe, Hagarty, Richards", "Laurentian Hills", "Laurentian Valley", "Madawaska Valley", "McNab/Braeside", "North Algona Wilberforce", "Pembroke", "Petawawa", "Renfrew"] },
  { name: "Napanee Today", urls: ["https://www.napaneetoday.ca/feed/"], pages: 2, onlyCategories: ["Post To Napanee News"], home: "Greater Napanee", area: "Lennox and Addington", owner: "My Broadcasting Corporation", serves: ["Addington Highlands", "Deseronto", "Greater Napanee", "Loyalist", "Stone Mills", "Tyendinaga"] },
  { name: "Strathroy Today", urls: ["https://www.strathroytoday.ca/feed/"], pages: 2, onlyCategories: ["Post To Strathroy News"], owner: "My Broadcasting Corporation", serves: ["Strathroy-Caradoc"] },
  { name: "Quinte News", urls: ["https://www.quintenews.com/feed"], pages: 3, owner: "Quinte Broadcasting", home: "Belleville", area: "Quinte and Hastings", serves: ["Bancroft", "Belleville", "Carlow/Mayo", "Centre Hastings", "Deseronto", "Faraday", "Hastings Highlands", "Limerick", "Madoc", "Marmora and Lake", "Quinte West", "Stirling-Rawdon", "Tudor and Cashel", "Tweed", "Tyendinaga"] },
  { name: "Renfrew Today", urls: ["https://renfrewtoday.ca/feed"], owner: "My Broadcasting Corporation", serves: ["Renfrew"] },
  // Each week's death notices arrive in one batch, which can fill nearly
  // the whole feed (14 of the newest 15 on December 21; its feed has no
  // second page). So it's read from its News section's own feed, with the
  // main feed as the fallback.
  { name: "Wellington Advertiser", urls: ["https://www.wellingtonadvertiser.com/category/news/feed/", "https://www.wellingtonadvertiser.com/feed"], home: "Centre Wellington", area: "Wellington County", serves: ["Centre Wellington", "Erin", "Guelph", "Guelph/Eramosa", "Mapleton", "Minto", "Puslinch", "Wellington North"] },
  { name: "The Temiskaming Speaker", urls: ["https://northernontario.ca/feed", "https://northernontario.ca/rss"], home: "Temiskaming Shores", area: "Temiskaming", serves: ["Armstrong", "Brethour", "Casey", "Chamberlain", "Charlton and Dack", "Cobalt", "Englehart", "Evanturel", "Gauthier", "Harley", "Harris", "Hilliard", "Hudson", "James", "Kerns", "Kirkland Lake", "Larder Lake", "Latchford", "Matachewan", "McGarry", "Temiskaming Shores"] },
  { name: "Kingstonist", urls: ["https://www.kingstonist.com/feed"], fallback: KINGSTONIST_API, ownName: true, home: "Kingston", area: "Kingston and Frontenac", ownedBy: "Tori Stafford, AJ Keilty and Cris Vilela", serves: ["Central Frontenac", "Frontenac Islands", "Kingston", "North Frontenac", "South Frontenac"] },
  { name: "The Napanee Beaver", urls: ["https://napaneebeaver.ca/feed", "https://www.napaneebeaver.ca/feed"], ownName: true, home: "Greater Napanee", area: "Lennox and Addington", ownedBy: "Adam Prudhomme", serves: ["Addington Highlands", "Deseronto", "Greater Napanee", "Loyalist", "Stone Mills", "Tyendinaga"] },
  { name: "Your Kenora", urls: ["https://yourkenora.ca/feed"], home: "Kenora", area: "Kenora District", owner: "Acadia Broadcasting", serves: ["Dryden", "Ear Falls", "Ignace", "Kenora", "Machin", "Pickle Lake", "Red Lake", "Sioux Lookout", "Sioux Narrows-Nestor Falls"] },
  { name: "Bayshore Broadcasting", urls: ["https://www.bayshorebroadcasting.ca/feed"], pages: 3, owner: "Bayshore Broadcasting", home: "Owen Sound", area: "Grey-Bruce", serves: ["Arran-Elderslie", "Brockton", "Chatsworth", "Georgian Bluffs", "Hanover", "Kincardine", "Northern Bruce Peninsula", "Owen Sound", "Saugeen Shores", "South Bruce", "South Bruce Peninsula", "Southgate", "West Grey"] },
  { name: "My Bancroft Now", urls: ["https://www.mybancroftnow.com/feed/"], fallback: vistaApi("mybancroftnow.com"), owner: "Vista Radio", serves: ["Bancroft"] },
  { name: "My Kap-Hearst Now", urls: ["https://www.mykaphearstnow.com/feed/"], fallback: vistaApi("mykaphearstnow.com"), owner: "Vista Radio", serves: ["Hearst", "Kapuskasing"] },
  { name: "My West Nipissing Now", urls: ["https://www.mywestnipissingnow.com/feed/"], fallback: vistaApi("mywestnipissingnow.com"), owner: "Vista Radio", serves: ["West Nipissing"] },
  { name: "My Kemptville Now", urls: ["https://www.mykemptvillenow.com/feed/"], fallback: vistaApi("mykemptvillenow.com"), owner: "Vista Radio", serves: ["North Grenville"] },
  { name: "My Parry Sound Now", urls: ["https://www.myparrysoundnow.com/feed/"], fallback: vistaApi("myparrysoundnow.com"), owner: "Vista Radio", serves: ["Parry Sound"] },
  { name: "My Stratford Now", urls: ["https://www.mystratfordnow.com/feed/"], fallback: vistaApi("mystratfordnow.com"), owner: "Vista Radio", home: "Stratford", area: "Stratford and Perth County", serves: ["Perth East", "Perth South", "St. Marys", "Stratford", "West Perth"] },
  /* Grant Haven publishes its papers through one shared feed of its latest
     20 stories and labels each with its paper. Its sister West Northumberland
     Independent is labelled plain "West Northumberland", so each paper's
     likely spellings are listed. The feed is dominated by the Tillsonburg and
     Cobourg papers, so these weekly papers' stories pass through it in a
     batch; /api/health shows the labels it carried whenever a paper comes
     back empty. */
  { name: "St. Marys Independent", urls: ["https://www.granthaven.com/blog-feed.xml"], owner: "Grant Haven Media", onlyCategories: ["St Marys", "St. Marys", "St Marys Independent", "St. Marys Independent", "The St Marys Independent"], serves: ["St. Marys"] },
  { name: "Paris Independent", urls: ["https://www.granthaven.com/blog-feed.xml"], owner: "Grant Haven Media", onlyCategories: ["Paris Independent", "The Paris Independent", "Paris"], serves: ["Brant"] },
  { name: "West Northumberland", urls: ["https://www.granthaven.com/blog-feed.xml"], owner: "Grant Haven Media", onlyCategories: ["West Northumberland"], serves: ["Cobourg", "Hamilton Township", "Port Hope"] },
  { name: "Brantford Expositor", wp: { api: "https://www.brantfordexpositor.ca", categoryId: 12, category: "news" }, owner: "Postmedia", serves: ["Brant", "Brantford"] },
  { name: "Northern News", wp: { api: "https://www.northernnews.ca", categoryId: 73, category: "news" }, owner: "Postmedia", home: "Kirkland Lake", area: "Kirkland Lake and area", serves: ["Gauthier", "Kirkland Lake", "Larder Lake", "Matachewan", "McGarry"] },
  { name: "North Bay Nugget", wp: { api: "https://www.nugget.ca", categoryId: 14, category: "news" }, owner: "Postmedia", paywall: true, serves: ["North Bay"] },
  { name: "Ottawa Citizen", urls: ["https://www.ottawacitizen.com/feed"], owner: "Postmedia", paywall: true, serves: ["Ottawa"] },
  { name: "Sarnia Observer", wp: { api: "https://www.theobserver.ca", categoryId: 10, category: "news" }, owner: "Postmedia", home: "Sarnia", area: "Sarnia-Lambton", serves: ["Brooke-Alvinston", "Dawn-Euphemia", "Enniskillen", "Lambton Shores", "Oil Springs", "Petrolia", "Plympton-Wyoming", "Point Edward", "Sarnia", "St. Clair", "Warwick"] },
  { name: "Simcoe Reformer", wp: { api: "https://www.simcoereformer.ca", categoryId: 8, category: "news" }, owner: "Postmedia", serves: ["Norfolk", "Tillsonburg"] },
  { name: "Timmins Daily Press", wp: { api: "https://www.timminspress.com", categoryId: 5, category: "news" }, owner: "Postmedia", paywall: true, serves: ["Timmins"] },
  { name: "Mid-North Monitor", wp: { api: "https://www.thesudburystar.com", categoryId: 6143, category: "mid-north" }, owner: "Postmedia", serves: ["Espanola", "Sables-Spanish Rivers"] },
  { name: "Kingston Whig-Standard", wp: { api: "https://www.thewhig.com", categoryId: 5, category: "news" }, owner: "Postmedia", serves: ["Kingston"] },
  { name: "Windsor Star", wp: { api: "https://windsorstar.com", categoryId: 2382, category: "news" }, owner: "Postmedia", home: "Windsor", area: "Windsor-Essex", serves: ["Amherstburg", "Essex", "Kingsville", "Lakeshore", "LaSalle", "Leamington", "Pelee", "Tecumseh", "Windsor"] },
  { name: "London Free Press", wp: { api: "https://lfpress.com", categoryId: 12, category: "news" }, owner: "Postmedia", home: "London", area: "London and area", serves: ["Adelaide Metcalfe", "London", "Lucan Biddulph", "Strathroy-Caradoc", "Thames Centre"] },
  { name: "Goderich Signal-Star", wp: { api: "https://lfpress.com", categoryId: 5, category: "goderich" }, owner: "Postmedia", serves: ["Ashfield-Colborne-Wawanosh", "Bluewater", "Goderich"] },
  { name: "Clinton News-Record", wp: { api: "https://lfpress.com", categoryId: 6, category: "clinton" }, owner: "Postmedia", serves: ["Central Huron"] },
  { name: "Mitchell Advocate", wp: { api: "https://lfpress.com", categoryId: 7, category: "mitchell" }, owner: "Postmedia", serves: ["West Perth"] },
  { name: "Seaforth Huron Expositor", wp: { api: "https://lfpress.com", categoryId: 8, category: "seaforth-huron" }, owner: "Postmedia", serves: ["Huron East"] },
  { name: "Woodstock Sentinel-Review", wp: { api: "https://lfpress.com", categoryId: 9, category: "woodstock" }, owner: "Postmedia", home: "Woodstock", area: "Oxford County", serves: ["Blandford-Blenheim", "East Zorra-Tavistock", "Ingersoll", "Norwich", "South-West Oxford", "Tillsonburg", "Woodstock", "Zorra"] },
  { name: "St. Thomas Times-Journal", wp: { api: "https://lfpress.com", categoryId: 10, category: "st-thomas" }, owner: "Postmedia", home: "St. Thomas", area: "Elgin County", serves: ["Aylmer", "Bayham", "Central Elgin", "Dutton/Dunwich", "Malahide", "Southwold", "St. Thomas", "West Elgin"] },
  { name: "Strathroy Age Dispatch", wp: { api: "https://lfpress.com", categoryId: 11, category: "strathroy" }, owner: "Postmedia", serves: ["Strathroy-Caradoc"] },
  { name: "Chatham Daily News", wp: { api: "https://www.chathamdailynews.ca", categoryId: 7, category: "news" }, owner: "Postmedia", serves: ["Chatham-Kent"] },
  { name: "Belleville Intelligencer", wp: { api: "https://www.intelligencer.ca", categoryId: 8, category: "news" }, owner: "Postmedia", serves: ["Belleville", "Quinte West"] },
  { name: "Owen Sound Sun Times", wp: { api: "https://www.owensoundsuntimes.com", categoryId: 9, category: "news" }, owner: "Postmedia", serves: ["Chatsworth", "Georgian Bluffs", "Owen Sound"] },
  { name: "Shoreline Beacon", wp: { api: "https://www.owensoundsuntimes.com", categoryId: 6120, category: "port-elgin" }, owner: "Postmedia", serves: ["Arran-Elderslie", "Saugeen Shores"] },
  { name: "Kincardine News", wp: { api: "https://www.owensoundsuntimes.com", categoryId: 6123, category: "kincardine" }, owner: "Postmedia", serves: ["Kincardine"] },
  { name: "Hanover Post", wp: { api: "https://www.owensoundsuntimes.com", categoryId: 6124, category: "hanover" }, owner: "Postmedia", serves: ["Hanover", "Southgate", "West Grey"] },
  { name: "Lucknow Sentinel", wp: { api: "https://www.owensoundsuntimes.com", categoryId: 6121, category: "lucknow" }, owner: "Postmedia", serves: ["Huron-Kinloss"] },
  { name: "Wiarton Echo", wp: { api: "https://www.owensoundsuntimes.com", categoryId: 6122, category: "wiarton" }, owner: "Postmedia", serves: ["South Bruce Peninsula"] },
  { name: "Cornwall Standard-Freeholder", wp: { api: "https://www.standard-freeholder.com", categoryId: 4, category: "news" }, owner: "Postmedia", serves: ["Cornwall"] },
  { name: "Brockville Recorder and Times", wp: { api: "https://www.recorder.ca", categoryId: 3, category: "news" }, owner: "Postmedia", home: "Brockville", area: "Brockville and area", serves: ["Athens", "Augusta", "Brockville", "Front of Yonge", "Prescott", "Rideau Lakes"] },
  { name: "Gananoque Reporter", wp: { api: "https://www.recorder.ca", categoryId: 4774, category: "gananoque" }, owner: "Postmedia", serves: ["Gananoque", "Leeds and the Thousand Islands"] },
  { name: "Pembroke Observer", wp: { api: "https://www.pembrokeobserver.com", categoryId: 9, category: "news" }, owner: "Postmedia", home: "Pembroke", area: "Upper Ottawa Valley", serves: ["Admaston/Bromley", "Bonnechere Valley", "Brudenell, Lyndoch and Raglan", "Deep River", "Greater Madawaska", "Head, Clara and Maria", "Horton", "Killaloe, Hagarty, Richards", "Laurentian Hills", "Laurentian Valley", "Madawaska Valley", "McNab/Braeside", "North Algona Wilberforce", "Pembroke", "Petawawa", "Renfrew"] },
  { name: "Niagara Falls Review", blox: "niagarafallsreview.ca", sections: dailySections("niagara-region"), owner: "Torstar (NordStar Capital)", paywall: true, serves: ["Fort Erie", "Niagara Falls", "Wainfleet"] },
  { name: "St. Catharines Standard", blox: "stcatharinesstandard.ca", sections: dailySections("niagara-region"), owner: "Torstar (NordStar Capital)", paywall: true, home: "St. Catharines", area: "Niagara Region", serves: ["Grimsby", "Lincoln", "Port Colborne", "St. Catharines", "West Lincoln"] },
  { name: "Welland Tribune", blox: "wellandtribune.ca", sections: dailySections("niagara-region"), owner: "Torstar (NordStar Capital)", paywall: true, serves: ["Welland"] },
  { name: "Waterloo Region Record", blox: "therecord.com", sections: dailySections("waterloo-region"), owner: "Torstar (NordStar Capital)", paywall: true, home: "Kitchener", area: "Waterloo Region", serves: ["Cambridge", "Kitchener", "North Dumfries", "Waterloo", "Wellesley", "Wilmot", "Woolwich"] },
  { name: "Peterborough Examiner", blox: "thepeterboroughexaminer.com", sections: dailySections("peterborough-region"), owner: "Torstar (NordStar Capital)", paywall: true, home: "Peterborough", area: "Peterborough and the Kawarthas", serves: ["Asphodel-Norwood", "Cavan Monaghan", "Douro-Dummer", "Havelock-Belmont-Methuen", "Kawartha Lakes", "North Kawartha", "Otonabee-South Monaghan", "Peterborough", "Selwyn", "Trent Lakes"] },
  { name: "The Chronicle-Journal", blox: "chroniclejournal.com", sections: ["news/local", "business/local_business"], owner: "Continental Newspapers", serves: ["Thunder Bay"] },
  { name: "ParrySound.com", blox: "parrysound.com", owner: "Metroland Media (Torstar)", home: "Parry Sound", area: "Parry Sound District", serves: ["Armour", "Carling", "Joly", "Kearney", "Machar", "McDougall", "McKellar", "McMurrich/Monteith", "Parry Sound", "Perry", "Powassan", "Ryerson", "Seguin", "South River", "Strong", "Sundridge", "The Archipelago", "Whitestone"] },
  // Behind a "checking your browser" screen. If Vercel can't get through,
  // these towns simply stay without a local tab, which is where they are now.
  { name: "The Review", wp: { api: "https://thereview.ca", categoryId: 17, category: "news" }, ownName: true, home: "Hawkesbury", area: "Prescott and Russell", ownedBy: "James Morgan and Stephen Yantzi", serves: ["Alfred and Plantagenet","Casselman","Champlain","Clarence-Rockland","East Hawkesbury","Hawkesbury","Russell"] },

  /* ---- Added 2 Dec 2026 ----
     Each feed answered from Vercel on 24 Nov 2026 (/api/verify-feeds,
     scope=cbc and scope=independent), with stories from that week, and each
     newsroom was checked for who owns and funds it before going in. */
  // CBC's local stations: the public broadcaster, like CBC Toronto and CBC
  // Ottawa. Their regions otherwise rely on chain papers.
  { name: "CBC Hamilton", urls: ["https://www.cbc.ca/webfeed/rss/rss-canada-hamiltonnews"], color: "#B8342B", owner: "CBC/Radio-Canada", desk: "hamilton", serves: ["Hamilton"] },
  { name: "CBC Kitchener-Waterloo", urls: ["https://www.cbc.ca/webfeed/rss/rss-canada-kitchenerwaterloo"], color: "#B8342B", owner: "CBC/Radio-Canada", desk: "kitchener-waterloo", serves: ["Kitchener", "Waterloo", "Cambridge"] },
  { name: "CBC London", urls: ["https://www.cbc.ca/webfeed/rss/rss-canada-london"], color: "#B8342B", owner: "CBC/Radio-Canada", desk: "london", serves: ["London"] },
  { name: "CBC Windsor", urls: ["https://www.cbc.ca/webfeed/rss/rss-canada-windsor"], color: "#B8342B", owner: "CBC/Radio-Canada", desk: "windsor", serves: ["Windsor"] },
  { name: "CBC Sudbury", urls: ["https://www.cbc.ca/webfeed/rss/rss-canada-sudbury"], color: "#B8342B", owner: "CBC/Radio-Canada", desk: "sudbury", serves: ["Greater Sudbury"] },
  { name: "CBC Thunder Bay", urls: ["https://www.cbc.ca/webfeed/rss/rss-canada-thunderbay"], color: "#B8342B", owner: "CBC/Radio-Canada", desk: "thunder-bay", serves: ["Thunder Bay"] },
  // Owned since 2025 by the Peterborough Association for Local News, a
  // non-profit with a volunteer board; publishes a yearly financial report.
  // Its feed carries its whole archive (490 stories on December 21), which
  // once took longer than 8 seconds to arrive
  { name: "Peterborough Currents", urls: ["https://peterboroughcurrents.ca/feed"], slow: true, owner: "Peterborough Association for Local News", note: "non-profit, reader-funded", serves: ["Peterborough"] },
  // Joey Coleman's reader-funded coverage of Hamilton city hall, since 2014.
  { name: "The Public Record", urls: ["https://www.thepublicrecord.ca/feed"], ownedBy: "Joey Coleman", note: "reader-funded, owned by Joey Coleman", serves: ["Hamilton"] },
  // Free weekly from Six Nations of the Grand River, owned by its publisher.
  // Six Nations isn't a municipality, so it reaches readers in the three
  // that border it.
  { name: "Two Row Times", urls: ["https://tworowtimes.com/feed"], owner: "Garlow Media", note: "independent, owned by its publisher, Garlow Media", serves: ["Brant", "Brantford", "Haldimand"] },
];
