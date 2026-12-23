/* ---- Recognising when several newsrooms covered the same story ----
   When the Star, CBC and The Trillium all write up the same provincial
   announcement, three cards for one story is just noise. Worse, it hides the
   fact that three newsrooms thought it mattered — which is itself the most
   useful signal on the page.

   So matching stories are folded into one card, and the card says who else
   covered it.

   How the matching works: not by how many words two headlines share, which
   in testing matched "Toronto wants..." to "Toronto wants..." about entirely
   unrelated things. It works on shared *rare* proper nouns. "Chow",
   "Stronach", "Metrolinx" are signal. "Toronto", "Ontario", "York", "City"
   are noise and caused every false match we saw. Rarity is measured against
   the articles actually in front of us, so it adapts on its own: on a day
   when everything is about one name, that name stops counting as rare.

   Two headlines need to share at least two rare names, within 48 hours of
   each other, before they are called the same story. One shared name is not
   enough — two unrelated stories can both mention a premier. ---- */

// Words that look like proper nouns but tell us nothing about which story
// this is. Places we cover, and the furniture of headline writing.
const NOISE = new Set([
  "toronto", "ontario", "york", "canada", "canadian", "canadians", "gta",
  "newmarket", "aurora", "markham", "vaughan", "barrie", "ottawa", "hamilton",
  "city", "town", "region", "regional", "council", "province", "provincial",
  "federal", "national", "police", "court", "mayor", "premier", "minister",
  "the", "a", "an", "new", "news", "this", "that", "what", "why", "how",
  "here", "there", "after", "before", "first", "last", "next", "more", "most",
  "opinion", "analysis", "update", "report", "reports", "says", "said",
  "monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday",
  "january", "february", "march", "april", "may", "june", "july", "august",
  "september", "october", "november", "december",
  "street", "road", "avenue", "west", "east", "north", "south",
  "project", "plan", "program", "budget", "government", "people", "residents",
  // Ordinary words that only ever look like names because they start a headline
  "report", "study", "video", "photos", "watch", "breaking", "exclusive",
  "inside", "meet", "local", "man", "woman", "men", "women", "family",
  "families", "students", "school", "schools", "hospital", "fire", "crash",
  "driver", "home", "homes", "group", "board", "staff", "work", "world",
  "year", "years", "week", "weeks", "day", "days", "time", "times",
  "one", "two", "three", "four", "five", "six", "some", "many", "several",
  "both", "all", "not", "now", "then", "later", "again", "still", "just",
  "even", "also", "but", "and", "for", "with", "from", "into", "over",
  "under", "about", "across", "among", "between", "during", "without",
  "within", "around", "through", "when", "which", "who", "whose", "will",
  "can", "could", "should", "would", "may", "might", "must", "has", "have",
  "was", "were", "are", "its", "their", "your", "our", "his", "her",
  // Election season: every race's headline has these, whatever the race
  "election", "elections", "vote", "votes", "voters", "voting", "ballot",
  "candidate", "candidates", "ward", "wards", "race", "campaign", "results",
]);

const FORTY_EIGHT_HOURS = 48 * 60 * 60 * 1000;
const THIRTY_SIX_HOURS = 36 * 60 * 60 * 1000;
// Headlines with no name in common: the same story only if they share at
// least this many uncommon words, and those make up this much of the
// shorter headline's.
const WORDS_ALONE_MIN = 4;
const WORDS_ALONE_SHARE = 0.75;

/* The names in a headline, as whole entities rather than loose words.
   "Doug Ford" is one name, not two — counting it as two was enough on its own
   to fold together two unrelated stories that happened to mention the same
   premier.

   Consecutive capitalised words are joined into a single entity. A run longer
   than three words is not a name at all, it is a headline written in Title
   Case, so those are broken back up into individual words.

   The first word of a headline counts like any other: "Stronach verdict
   delivered..." carries its whole signal in the word that happens to start the
   sentence. The noise list, plus the rarity test, is what keeps ordinary
   sentence-starters ("Police", "Residents", "Report") out. */
function properNouns(title) {
  const tokens = String(title || "").split(/[^A-Za-z0-9'\u2019-]+/).filter(Boolean);
  const out = new Set();
  let run = [];
  const flush = () => {
    if (run.length === 0) return;
    const kept = run.filter((w) => w.length >= 3 && !NOISE.has(w.toLowerCase()));
    if (kept.length === 0) { run = []; return; }
    if (run.length > 3) kept.forEach((w) => out.add(w.toLowerCase()));  // Title Case headline
    else out.add(kept.map((w) => w.toLowerCase()).join(" "));
    run = [];
  };
  for (const w of tokens) {
    if (/^[A-Z]/.test(w)) run.push(w);
    else flush();
  }
  flush();
  return out;
}

/* The ordinary words of a headline — no capitals required — that are long
   enough to carry meaning. These are the second signal. A shared name says
   two headlines are about the same *person*; a shared subject word is what
   says they are about the same *event*. "Doug Ford announces hospital
   funding" and "Doug Ford defends highway plan" share the politician and
   nothing else, and should not be folded together. */
const COMMON = new Set([
  "about", "after", "again", "against", "among", "another", "around", "because",
  "before", "being", "between", "could", "during", "every", "first", "found",
  "from", "further", "going", "great", "into", "issue", "issues", "large",
  "later", "local", "makes", "making", "might", "more", "most", "moves", "never",
  "other", "over", "people", "plans", "public", "really", "residents", "saying",
  "says", "should", "since", "small", "some", "still", "such", "take", "takes",
  "than", "that", "their", "them", "then", "there", "these", "they", "thing",
  "things", "think", "this", "those", "three", "through", "time", "under",
  "until", "using", "very", "want", "wants", "week", "were", "what", "when",
  "where", "which", "while", "will", "with", "without", "would", "year", "years",
  "could", "before", "already", "amid", "ahead", "across",
]);
function contentWords(title) {
  const words = String(title || "").split(/[^A-Za-z0-9'\u2019-]+/).filter(Boolean);
  const out = new Set();
  for (const w of words) {
    if (w.length < 5) continue;
    const lower = w.toLowerCase();
    if (COMMON.has(lower) || NOISE.has(lower)) continue;
    out.add(lower);
  }
  return out;
}

/* How local a story is, for deciding which version of it to show.
   The most local newsroom wins: they were there. */
const PLACE_RANK = { home: 0, Toronto: 1, Ontario: 2, Canada: 3, National: 3 };
function localness(article) {
  const p = article.sourcePlace;
  return PLACE_RANK[p] !== undefined ? PLACE_RANK[p] : 3;
}

/* Union-find, so a three-way match ends up as one cluster rather than
   two overlapping pairs. */
function makeFinder(n) {
  const parent = Array.from({ length: n }, (_, i) => i);
  const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
  const union = (a, b) => { const ra = find(a), rb = find(b); if (ra !== rb) parent[ra] = rb; };
  return { find, union };
}

/* Takes the articles, returns the same list with matched stories folded into
   a single card carrying `alsoCoveredBy` (the other newsrooms' names) and
   `alsoLinks` (each one's version). Order is otherwise preserved.
   `matched`, if given, is a Set that collects the links of every story that
   was matched with another (see tidy.js). */
export function clusterStories(articles, matched = null) {
  if (!Array.isArray(articles) || articles.length < 2) return articles || [];

  const names = articles.map((a) => properNouns(a.title));
  const words = articles.map((a) => contentWords(a.title));
  const times = articles.map((a) => new Date(a.pubDate).getTime());

  // How many articles each token appears in. A token in lots of articles today
  // is today's wallpaper, not today's story.
  // Counted once per article, not once per list — a word that is both a name
  // and a content word would otherwise look twice as common as it is, and the
  // most important names in a story are exactly the ones that appear in both.
  const df = new Map();
  for (let i = 0; i < articles.length; i++) {
    for (const tok of new Set([...names[i], ...words[i]])) {
      df.set(tok, (df.get(tok) || 0) + 1);
    }
  }
  // A token is "rare" if few of today's articles mention it. The floor of 3
  // matters: a story three newsrooms covered puts its key names in three
  // articles, and a tighter ceiling would rule out the very thing we're
  // looking for.
  const rarityCeiling = Math.max(3, Math.ceil(articles.length * 0.06));
  const isRare = (n) => (df.get(n) || 0) <= rarityCeiling;
  const rareNames = names.map((set) => new Set([...set].filter(isRare)));
  const rareWords = words.map((set) => new Set([...set].filter(isRare)));

  /* Only stories within 48 hours of each other can match, so compare each
     story with its neighbours in time rather than with every other story.
     With a month of news (several thousand stories) comparing every pair was
     most of the server's work on each page; this does the same matching for
     a small fraction of it. Stories without a usable date aren't matched —
     they never could be, as the 48-hour test always failed for them. */
  const { find, union } = makeFinder(articles.length);
  const order = articles.map((_, i) => i)
    .filter((i) => Number.isFinite(times[i]) && (rareNames[i].size >= 1 || rareWords[i].size >= WORDS_ALONE_MIN))
    .sort((x, y) => times[y] - times[x] || x - y);
  for (let p = 0; p < order.length; p++) {
    const i = order[p];
    for (let q = p + 1; q < order.length; q++) {
      const j = order[q];
      if (times[i] - times[j] > FORTY_EIGHT_HOURS) break;            // everything further is older still
      if (articles[i].source === articles[j].source) continue;      // a newsroom doesn't corroborate itself

      // Two signals are needed, and usually one of them must be a name.
      // A shared name alone means only that two stories mention the same
      // person; a word or two in common is the loose word-overlap matching
      // that produced nothing but false positives when we tested it.
      let sharedNames = 0;
      for (const n of rareNames[i]) if (rareNames[j].has(n)) sharedNames++;
      let sharedWords = 0;
      for (const w of rareWords[i]) if (rareWords[j].has(w)) sharedWords++;
      if (sharedNames > 0) {
        if (sharedNames + sharedWords >= 2) union(i, j);
        continue;
      }
      /* No name in common: a provincial announcement written up by two
         newsrooms ("Ontario environment minister hopes to burn more garbage,
         build more landfills" / "Province should burn more garbage, build
         more landfills, Ontario environment minister says") names nobody
         rare. Those match only when nearly the whole headline is the same
         uncommon words, and within a day and a half. */
      if (times[i] - times[j] > THIRTY_SIX_HOURS) continue;
      const shorter = Math.min(rareWords[i].size, rareWords[j].size);
      if (sharedWords >= WORDS_ALONE_MIN && sharedWords >= WORDS_ALONE_SHARE * shorter) union(i, j);
    }
  }

  /* Identical headlines from different newsrooms, within 48 hours, are one
     story whatever words they use: a Canadian Press story carried word for
     word ("Ontario to allow over-the-counter hearing aids for sale in the
     province", in CBC and TorontoToday), or one Village Media feature on
     several of its sites ("Is this the end of math as we know it?"). Neither
     names anyone, so the rules above can't see it. Headlines under five
     words ("Letters to the editor") are too generic to go on alone.

     Further apart than 48 hours, an identical headline can be one newsroom
     republishing another's story days later (Village Media's sites carry Be
     Giant's features a week or more after Be Giant runs them), but it can
     also be a new announcement under a stock headline ("Province announces
     new funding for long-term care homes"). So the summary must match too:
     then it's one card, and the later copy is marked as republished from the
     first. */
  const byHeadline = new Map();
  for (let i = 0; i < articles.length; i++) {
    if (!Number.isFinite(times[i])) continue;
    const words = headlineKey(articles[i].title);
    if (!words) continue;
    if (!byHeadline.has(words)) byHeadline.set(words, []);
    byHeadline.get(words).push(i);
  }
  const copyOf = new Map();    // index of a later copy -> index of the first
  for (const same of byHeadline.values()) {
    for (let a = 0; a < same.length; a++) {
      for (let b = a + 1; b < same.length; b++) {
        const i = same[a], j = same[b];
        if (articles[i].source === articles[j].source) continue;
        if (Math.abs(times[i] - times[j]) <= FORTY_EIGHT_HOURS) { union(i, j); continue; }
        if (sameSummary(articles[i], articles[j])) {
          union(i, j);
          const [first, later] = times[i] <= times[j] ? [i, j] : [j, i];
          const known = copyOf.get(later);
          if (known === undefined || times[first] < times[known]) copyOf.set(later, first);
        }
      }
    }
  }

  // Gather the clusters
  const groups = new Map();
  for (let i = 0; i < articles.length; i++) {
    const root = find(i);
    if (!groups.has(root)) groups.set(root, []);
    groups.get(root).push(i);
  }

  // Pick the card to keep: most local wins, and among equals whoever
  // published first — they broke it.
  const winnerOf = new Map();
  for (const members of groups.values()) {
    if (members.length === 1) { winnerOf.set(members[0], members[0]); continue; }
    if (matched) for (const m of members) matched.add(articles[m].link);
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
    const members = groups.get(find(i)) || [i];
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
   Given stories newest first, keeps each newsroom's newest edition of a
   headline. Different newsrooms' matching headlines are clusterStories'. */
export function newestPerHeadline(articles) {
  const seen = new Set();
  return (articles || []).filter((a) => {
    const words = String(a.title || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    if (!words) return true;
    const key = `${a.source}|${words}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
