import PLACES from "./ontario-places.json";

/* ---- Recognising when several newsrooms covered the same story ----
   When the Star, CBC and The Trillium all write up the same provincial
   announcement, three cards for one story is just noise. Worse, it hides the
   fact that three newsrooms thought it mattered — which is itself the most
   useful signal on the page.

   So matching stories are folded into one card, and the card says who else
   covered it.

   How the matching works: by how much two stories have in common, headline
   and summary together, each shared word counting for as much as it is
   unusual that week. "Orangutan" says a lot about which story this is;
   "police", "Toronto" and, in the week everyone writes about one, a
   premier's name say little. The more hours lie between two stories, the
   more they must share: newsrooms covering one event mostly publish within
   a few hours of each other, and stories a day or two apart that sound
   alike are usually two events.

   It used to read headlines alone, and look for unusual names in both. Two
   stories with "Christmas" and "tree" in the headline became one card, so
   did a London COVID story and Toronto's mpox outbreak, and many stories
   that several newsrooms really had covered stayed apart, each having put
   it in its own words. Judged by hand on a month of real pages (December
   2026), about one pairing in seven was wrong or loose. Now about one in
   thirty is loose, two sides of one event for the most part, and none was
   plainly wrong, in the eight towns this was tuned on or in eight others.

   A wrong match hides a story and a missed one only repeats it, so in doubt
   two stories stay apart. ---- */

const HOUR = 3600 * 1000;
const FORTY_EIGHT_HOURS = 48 * HOUR;   // further apart, only a word-for-word copy matches
const ALIKE = 0.37;                    // how alike two stories must be, from 0 to 1...
const PER_HOUR = 0.004;                // ...and this much more for each hour between them
const ELSEWHERE = 0.15;                // ...and this much more when they name different towns
const GROUP_ALIKE = 0.33;              // what two groups must average, story by story, to join
const SUMMARY_WEIGHT = 0.6;            // a word in the summary alone, against one in the headline
const WORDS_IN_COMMON = 3;             // fewer than this is chance (one more if either has no summary)
const QUIET_STORIES = 400;             // see weigh()

// Words that say nothing about which story this is
const FILLER = new Set(`a an the of to in on at by for from with and or but nor so as is are was were be been being
  it its this that these those there here he she they them his hers her their our your my we you i who whom whose
  which what when where why how not no do does did done has have had having can could will would shall should may
  might must if then than too very just also more most much many some any all both each few other another such only
  own same into over under about across after before again against between during without within through while up
  down out off get gets got go goes going make makes made take takes took say says said tell told first last new
  amid via per`.split(/\s+/));

// "Two dead" and "2 dead", "$1.4B" and "$1.4 billion"
const NUMBERS = { one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10", second: "2nd", third: "3rd" };
const SCALES = { b: "billion", bn: "billion", m: "million", k: "thousand" };

// "Charged", "charges" and "charging" are one word here
function stem(w) {
  if (/^\d/.test(w)) return w;
  const undouble = (x) => x.replace(/([bdfgmnprt])\1$/, "$1");
  if (w.length > 4 && w.endsWith("ies")) w = w.slice(0, -3) + "y";
  else if (w.length > 4 && /(ss|sh|ch|x)es$/.test(w)) w = w.slice(0, -2);
  else if (w.length > 3 && w.endsWith("s") && !/(ss|us|is)$/.test(w)) w = w.slice(0, -1);
  if (w.length > 5 && w.endsWith("ing")) w = undouble(w.slice(0, -3));
  else if (w.length > 4 && w.endsWith("ed")) w = undouble(w.slice(0, -2));
  return w.length > 4 && w.endsWith("e") ? w.slice(0, -1) : w;
}

function wordsIn(text) {
  return String(text || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/(\d),(?=\d{3})/g, "$1")
    .replace(/(\d)\s?(bn|b|m|k)\b/g, (_, d, s) => `${d} ${SCALES[s]}`)
    .replace(/(\d)\.(?=\d)/g, "$1_")
    .replace(/['\u2019]s\b/g, "").replace(/['\u2019]/g, "")
    .split(/[^a-z0-9_]+/)
    .filter((w) => w && (w.length > 1 || /\d/.test(w)) && !FILLER.has(w))
    .map((w) => NUMBERS[w] || stem(w));
}

// WordPress ends its summaries with "The post <headline> appeared first on
// <site>", often cut short. ("The post office..." isn't that.)
function summaryOf(a) {
  const text = String(a.description || ""), title = String(a.title || "");
  const at = text.lastIndexOf("The post ");
  if (at < 0) return text;
  const rest = text.slice(at + "The post ".length).replace(/(?:\u2026|\.\.\.)$/, "");
  return rest.startsWith(title.slice(0, 12)) || title.startsWith(rest) ? text.slice(0, at) : text;
}

/* ---- Same thing, different town ----
   Two Santa parades on one mild Saturday, or the police watchdog clearing
   an officer in Kingston and one in Toronto, read almost alike. When each
   story names a town and they have none in common, they must be more alike
   still. A town and its region go together (Whitby and Durham), and so do
   Toronto and its old boroughs.

   Left out: townships whose names are everyday words or people's (Strong,
   James, Erin), and any name followed by a street word or an institution's
   ("Kingston Road" is in Toronto). */
const NOT_PLACES = new Set(["King", "Prince", "Prince Edward", "Strong", "James", "Tiny", "Tay", "Lincoln", "Loyalist", "Armstrong",
  "Johnson", "Russell", "Erin", "Marathon", "Spanish", "Dawson", "Hudson", "Harris", "Perry", "Casey", "Chisholm", "Harley", "Hilton",
  "Horton", "O'Connor", "McDougall", "Coleman", "Baldwin", "Calvin", "Jocelyn", "Joly", "Laird", "Gauthier", "McGarry", "McKellar",
  "Montague", "Kearney", "Whitestone", "Armour", "Cobalt", "Emo", "Limerick", "Faraday", "Dorion", "Billings", "The Nation", "Carling",
  "Champlain", "Clearview", "Warwick", "Augusta", "Alberton", "Morley", "Wellesley", "Essex", "St. Clair", "St. Joseph", "Brant"]);
const REGION_OF = new Map(PLACES.places.filter(([name]) => !NOT_PLACES.has(name)).map(([name, division]) => [name, PLACES.divisions[division]]));
for (const borough of ["Scarborough", "Etobicoke", "North York", "East York"]) REGION_OF.set(borough, "Toronto");
for (const name of ["Niagara", "Durham", "Peel", "Halton", "Muskoka", "Haliburton", "Northumberland",
  "Quebec", "Montreal", "Gatineau", "Manitoba", "Winnipeg", "Saskatchewan", "Regina", "Saskatoon", "Alberta", "Calgary", "Edmonton",
  "British Columbia", "B.C", "BC", "Vancouver", "Nova Scotia", "Halifax", "New Brunswick", "Newfoundland", "Nunavut", "Yukon"]) REGION_OF.set(name, name);
const PLACE = new RegExp(`\\b(?:${[...REGION_OF.keys()].sort((a, b) => b.length - a.length).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\b`
  + "(?!\\s+(?:Street|St\\b|Avenue|Ave\\b|Road|Rd\\b|Drive|Boulevard|Blvd|Parkway|Lane|Crescent|College|University))", "g");
// Two places are Hamilton: "Township of Hamilton" is the one by Cobourg
const placesIn = (a) => [...new Set(`${a.title} . ${summaryOf(a)}`.replace(/\bTownship of Hamilton\b/g, "Hamilton Township").match(PLACE) || [])];
const together = (p, q) => p === q || REGION_OF.get(p) === q || REGION_OF.get(q) === p;
const elsewhere = (ps, qs) => ps.length > 0 && qs.length > 0 && !ps.some((p) => qs.some((q) => together(p, q)));

/* ---- When a story has moved on ----
   "Pedestrian injured by streetcar" and, the next day, "Pedestrian dead
   after being struck by streetcar" are one matter, but the second is news.
   Folded together, the card would lead with the first and hide it. So when
   a later headline reports a death, an arrest or charge, a verdict or a
   vote that the earlier story, summary included, doesn't, both keep a card.
   What is only expected ("to be sentenced") hasn't happened yet. */
const TURNS = [
  /\b(?:dead|die[sd]|deaths?|kill(?:ed|s|ing)|fatal(?:ly)?|deadly|homicide|murder(?:ed)?|sla(?:in|ying))\b/i,
  /\b(?:arrest(?:s|ed)?|charge[sd])\b/i,
  /\b(?:guilty|acquitted|convicted|sentenced|jailed)\b/i,
  /\b(?:pass(?:es|ed)|approve[sd]|reject(?:s|ed)|wins?|won|elect(?:s|ed))\b/i,
];
const EXPECTED = /\b(?:to|will|could|may|might|expected|set|due)\s+(?:to\s+)?(?:be\s+)?[a-z]+/gi;
const TURN_AFTER = 2 * HOUR;           // sooner, it's one event as each newsroom had it
const turnsIn = (text) => { const t = String(text || "").replace(EXPECTED, " "); return TURNS.reduce((bits, r, i) => bits | (r.test(t) ? 1 << i : 0), 0); };

/* Daily lists differ only by date: "Niagara highway closures for planned
   roadwork on Dec. 2" isn't Dec. 1's. */
const butForDates = (title) => String(title || "").toLowerCase()
  .replace(/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)\b\.?/g, "#")
  .replace(/\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/g, "#").replace(/\d+/g, "#")
  .replace(/[^a-z#]+/g, " ").replace(/#(?: #)+/g, "#").trim();

// Where x would go in a list of numbers from low to high
function spot(list, x) {
  let lo = 0, hi = list.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (list[mid] < x) lo = mid + 1; else hi = mid; }
  return lo;
}

/* How alike each two stories within 48 hours are, for those that share
   anything much; and the ones that must not share a card whatever else
   matches (`apart`). Both are keyed by the two stories' places in the list. */
function compare(articles, times, key) {
  // Newest first. Stories without a usable date aren't compared.
  const order = articles.map((_, i) => i).filter((i) => Number.isFinite(times[i])).sort((x, y) => times[y] - times[x] || x - y);
  const n = order.length;
  const headline = order.map((i) => new Set(wordsIn(articles[i].title)));
  const summary = order.map((i) => new Set(wordsIn(summaryOf(articles[i]))));

  // Each word's stories, and each story's neighbours: from `near` up to `far`
  const uses = new Map();
  for (let p = 0; p < n; p++) {
    for (const w of new Set([...headline[p], ...summary[p]])) {
      if (!uses.has(w)) uses.set(w, []);
      uses.get(w).push(p);
    }
  }
  const near = new Int32Array(n), far = new Int32Array(n);
  for (let p = 0, a = 0, b = 0; p < n; p++) {
    while (times[order[a]] - times[order[p]] > FORTY_EIGHT_HOURS) a++;
    while (b < n && times[order[p]] - times[order[b]] <= FORTY_EIGHT_HOURS) b++;
    near[p] = a; far[p] = b;
  }

  /* A word counts for as much as it is unusual among the stories of those
     few days, not the whole view, so the answer is the same in Today, This
     Week and This Month. A few hundred imagined stories without the word
     are counted in, or on a thin day nothing would look common. */
  const weigh = (w, p) => {
    const list = uses.get(w);
    return Math.log((far[p] - near[p] + QUIET_STORIES) / (spot(list, far[p]) - spot(list, near[p])));
  };
  const weights = order.map((_, p) => {
    const v = new Map();
    for (const w of headline[p]) v.set(w, weigh(w, p));
    for (const w of summary[p]) if (!v.has(w)) v.set(w, SUMMARY_WEIGHT * weigh(w, p));
    const size = Math.sqrt([...v.values()].reduce((sum, x) => sum + x * x, 0)) || 1;
    for (const [w, x] of v) v.set(w, x / size);
    return v;
  });

  const places = order.map((i) => placesIn(articles[i]));
  const verbatim = order.map((i) => headlineKey(articles[i].title));
  const dateless = order.map((i) => butForDates(articles[i].title));
  const turned = order.map((i) => turnsIn(articles[i].title));
  const known = order.map((i, p) => turned[p] | turnsIn(articles[i].description));
  const least = (p, q) => WORDS_IN_COMMON + (summary[p].size && summary[q].size ? 0 : 1);

  const alike = new Map(), apart = new Set();
  const sum = new Float64Array(n), common = new Int32Array(n);
  for (let p = 0; p < n; p++) {
    // Word by word through the older stories that share it, rather than pair
    // by pair through a month: the same answer for a fraction of the work
    const met = [];
    for (const [w, x] of weights[p]) {
      const list = uses.get(w);
      for (let k = spot(list, p + 1); k < list.length && list[k] < far[p]; k++) {
        const q = list[k];
        if (!common[q]) met.push(q);
        sum[q] += x * weights[q].get(w);
        common[q]++;
      }
    }
    for (const q of met) {
      const i = order[p], j = order[q], score = sum[q], shared = common[q];
      sum[q] = 0; common[q] = 0;
      if (score < 0.15 || shared < least(p, q)) continue;
      if (articles[i].source === articles[j].source) continue;     // a newsroom doesn't corroborate itself
      if (verbatim[p] && verbatim[p] === verbatim[q]) continue;    // word for word: clusterStories sees to those
      const gap = times[i] - times[j];
      const movedOn = gap >= TURN_AFTER && (turned[p] & ~known[q]) !== 0;
      const anotherDay = dateless[p] === dateless[q] && dateless[p].includes("#");
      if (movedOn || anotherDay) { apart.add(key(i, j)); continue; }
      alike.set(key(i, j), score - PER_HOUR * (gap / HOUR) - (elsewhere(places[p], places[q]) ? ELSEWHERE : 0));
    }
  }
  return { alike, apart };
}

/* How local a story is, for deciding which version of it to show.
   The most local newsroom wins: they were there. */
const PLACE_RANK = { home: 0, Toronto: 1, Ontario: 2, Canada: 3, National: 3 };
function localness(article) {
  const p = article.sourcePlace;
  return PLACE_RANK[p] !== undefined ? PLACE_RANK[p] : 3;
}

/* Takes the articles, returns the same list with matched stories folded into
   a single card carrying `alsoCoveredBy` (the other newsrooms' names) and
   `alsoLinks` (each one's version). Order is otherwise preserved. Every
   story folded in is linked from its card: none leaves the page unnamed. */
export function clusterStories(articles) {
  if (!Array.isArray(articles) || articles.length < 2) return articles || [];

  const times = articles.map((a) => new Date(a.pubDate).getTime());
  const key = (i, j) => (i < j ? i * articles.length + j : j * articles.length + i);
  const { alike, apart } = compare(articles, times, key);

  /* Identical headlines from different newsrooms, within 48 hours, are one
     story whatever the summaries say: a Canadian Press story carried word for
     word, or one Village Media feature on several of its sites. Headlines
     under five words ("Letters to the editor") are too generic to go on alone.

     Further apart than 48 hours, an identical headline can be one newsroom
     republishing another's story days later (Village Media's sites carry Be
     Giant's features a week or more after Be Giant runs them), but it can
     also be a new announcement under a stock headline ("Province announces
     new funding for long-term care homes"). If the summary matches too, it's
     one card, and the later copy is marked as republished from the first. If
     only the headline does, but it's ten words or more, too particular to be
     a stock one, it's one card without that label: the Whig-Standard runs
     Kingstonist's stories days later under a summary of its own ("Haaima
     verdict pushed to September 2027 as delays impact other trials: ..."). */
  const byHeadline = new Map();
  for (let i = 0; i < articles.length; i++) {
    if (!Number.isFinite(times[i])) continue;
    const words = headlineKey(articles[i].title);
    if (!words) continue;
    if (!byHeadline.has(words)) byHeadline.set(words, []);
    byHeadline.get(words).push(i);
  }
  const copyOf = new Map();    // index of a later copy -> index of the first
  for (const [headline, same] of byHeadline) {
    const particular = headline.split(" ").length >= 10;
    for (let a = 0; a < same.length; a++) {
      for (let b = a + 1; b < same.length; b++) {
        const i = same[a], j = same[b];
        if (articles[i].source === articles[j].source) continue;
        if (Math.abs(times[i] - times[j]) <= FORTY_EIGHT_HOURS) { alike.set(key(i, j), 1); continue; }
        if (sameSummary(articles[i], articles[j])) {
          alike.set(key(i, j), 1);
          const [first, later] = times[i] <= times[j] ? [i, j] : [j, i];
          const known = copyOf.get(later);
          if (known === undefined || times[first] < times[known]) copyOf.set(later, first);
        } else if (particular) alike.set(key(i, j), 1);
      }
    }
  }

  /* Gather the groups, the most alike first. Two groups join only if their
     stories are alike on the whole, each with each: A like B on one thing and
     B like C on another doesn't make A and C one story. And a card holds one
     story per newsroom, since it links one: a newsroom's second story on an
     event keeps its own card. */
  const groupOf = articles.map((_, i) => [i]);
  const pairs = [...alike].filter(([, score]) => score >= ALIKE)
    .map(([k, score]) => [Math.floor(k / articles.length), k % articles.length, score])
    .sort((x, y) => y[2] - x[2] || Math.abs(times[x[0]] - times[x[1]]) - Math.abs(times[y[0]] - times[y[1]]));
  for (const [i, j] of pairs) {
    const g = groupOf[i], h = groupOf[j];
    if (g === h) continue;
    if (h.some((y) => g.some((x) => articles[x].source === articles[y].source || apart.has(key(x, y))))) continue;
    let total = 0;
    for (const x of g) for (const y of h) total += alike.get(key(x, y)) || 0;
    if (total < GROUP_ALIKE * g.length * h.length) continue;
    g.push(...h);
    for (const y of h) groupOf[y] = g;
  }

  // Pick the card to keep: most local wins, and among equals whoever
  // published first — they broke it.
  const winnerOf = new Map();
  for (const members of new Set(groupOf)) {
    if (members.length === 1) { winnerOf.set(members[0], members[0]); continue; }
    const best = members.slice().sort((x, y) =>
      localness(articles[x]) - localness(articles[y]) || times[x] - times[y]
    )[0];
    members.forEach((m) => winnerOf.set(m, best));
  }

  const out = [];
  const emitted = new Set();
  for (let i = 0; i < articles.length; i++) {
    const winner = winnerOf.get(i);
    if (winner !== i) continue;              // folded into someone else's card
    if (emitted.has(winner)) continue;
    emitted.add(winner);
    const members = groupOf[i];
    /* A republished story names where it came from, and links to the
       original when that is in view; the original isn't then listed as
       having "also covered" its own story. */
    const card = { ...articles[winner] };
    if (!card.republishedFrom && copyOf.has(winner)) card.republishedFrom = articles[copyOf.get(winner)].source;
    if (card.republishedFrom) {
      const original = members.find((m) => articles[m].source === card.republishedFrom);
      if (original !== undefined) card.republishedLink = articles[original].link;
    }
    // One mention per newsroom: its name, and a link to its version
    const also = [];
    for (const m of members) {
      if (m === winner || also.some((x) => x.source === articles[m].source)) continue;
      if (articles[m].source === card.republishedFrom || articles[m].source === card.source) continue;
      also.push({ source: articles[m].source, link: articles[m].link });
    }
    if (also.length) { card.alsoCoveredBy = also.map((x) => x.source); card.alsoLinks = also; }
    out.push(card.republishedFrom || also.length ? card : articles[winner]);
  }
  return out;
}

// A headline as a matching key: lower case, letters and digits. Under five
// words ("Letters to the editor") it's too generic to match on: null.
export function headlineKey(title) {
  const words = String(title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  return words && words.split(" ").length >= 5 ? words : null;
}

/* ---- Copies, found when they're filed ----
   clusterStories only sees the stories in the reader's view, and in Today
   that leaves out a Be Giant original from a week before. So the collector
   also checks each new story against the Toronto, Ontario and Canada
   newsrooms' last month: the same headline and summary, from another
   newsroom, more than 48 hours earlier, and the copy is filed already
   marked as republished, with a link to the original. */
export function originalsIndex(articles) {
  const index = new Map();
  for (const a of articles || []) {
    const key = headlineKey(a.title);
    const t = new Date(a.pubDate).getTime();
    if (!key || !Number.isFinite(t)) continue;
    if (!index.has(key)) index.set(key, []);
    index.get(key).push({ source: a.source, link: a.link, description: a.description, t });
  }
  return index;
}

export function markCopies(articles, index) {
  if (!index?.size) return articles;
  for (const a of articles || []) {
    if (a.republishedFrom) continue;
    const key = headlineKey(a.title);
    const t = new Date(a.pubDate).getTime();
    if (!key || !Number.isFinite(t) || !index.has(key)) continue;
    const first = index.get(key)
      .filter((o) => o.source !== a.source && o.t < t - FORTY_EIGHT_HOURS && sameSummary(o, a))
      .sort((x, y) => x.t - y.t)[0];
    if (first) { a.republishedFrom = first.source; a.republishedLink = first.link; }
  }
  return articles;
}

// Two summaries that are the same text (one may be cut shorter than the other)
function sameSummary(a, b) {
  const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const x = norm(a.description), y = norm(b.description);
  const n = Math.min(x.length, y.length, 120);
  return n >= 40 && x.slice(0, n) === y.slice(0, n);
}

/* One newsroom, one headline. Some posts recur under the same headline: the
   Star's weekly "Where North York home break-ins were reported this week",
   one per neighbourhood, every week, came up three or four times in a month.
   Village Media's sites also run a story again days later under a label
   ("MUST READ: Surfing Santa braves choppy waters..."), so the label doesn't count.
   Given stories newest first, keeps each newsroom's newest edition of a
   headline. Different newsrooms' matching headlines are clusterStories'. */
const RERUN_LABEL = /^\s*(?:must read|beyond local|(?:holiday )?replay|updated?)\s*:\s*/i;
export function newestPerHeadline(articles) {
  const seen = new Set();
  return (articles || []).filter((a) => {
    const words = String(a.title || "").replace(RERUN_LABEL, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!words) return true;
    const key = `${a.source}|${words}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
