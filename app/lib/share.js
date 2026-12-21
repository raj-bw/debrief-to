/* ---- Sharing ----
   Every shared link leads to Debrief.TO itself, not to the newsroom:

     a page      debrief.to/kingston, with the sharer's other tabs if any
                 (debrief.to/kingston?show=Environment), or the front page
                 with their tabs when their town's own isn't among them
                 (debrief.to/?show=Canada)
     a story     the town's page with the story pinned at the top
                 (debrief.to/kingston?story=1x2y3z...), linking on to the
                 newsroom's own page

   A story is named by a short code worked out from its address (storyId),
   never by its headline or address in the link: the page only pins a story
   it finds in the archive under that code, so nobody can make a link that
   puts words on this site. A story older than the archive's month, or one
   since left out, opens the town's page with a note instead.

   Opening a shared link is a visit: the reader's own town and saved tabs
   stay as they were (see the hydration in app/home.js). ---- */

// Two 32-bit FNV-1a hashes of the address, in base 36: about 13 characters,
// the same in every browser and on the server
export function storyId(link = "") {
  const fnv = (seed, mult) => {
    let h = seed >>> 0;
    for (let i = 0; i < link.length; i++) {
      h ^= link.charCodeAt(i);
      h = Math.imul(h, mult) >>> 0;
    }
    return h.toString(36);
  };
  return fnv(2166136261, 16777619) + fnv(374761393, 2246822519);
}
export const STORY_ID = /^[0-9a-z]{2,14}$/;

const tabs = (cats) => cats.map(encodeURIComponent).join(",");

/* The page a reader is looking at, as a link: their town's page (the one
   they're on, or their own), plus any other tabs they have on. Without the
   town's own tab among them, the front page with those tabs, since a
   town's page always shows the town. */
export function viewPath({ townSlug, homeChip = null, activeCats = [] }) {
  if (activeCats.length === 0 || (homeChip && activeCats.includes(homeChip))) {
    const others = activeCats.filter((c) => c !== homeChip);
    return `/${townSlug}${others.length ? `?show=${tabs(others)}` : ""}`;
  }
  return `/?show=${tabs(activeCats)}`;
}

export function storyPath({ townSlug, link }) {
  return `/${townSlug}?story=${storyId(link)}`;
}

// The tabs a link asks for (?show=), at most eight, as given; the page
// keeps only the ones it has
export function shownTabs(param) {
  return [...new Set(String(param || "").split(",").map((s) => s.trim()).filter(Boolean))].slice(0, 8);
}
