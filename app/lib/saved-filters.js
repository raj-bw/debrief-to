/* ---- Starting over ----
   Tapping the logo goes to the front page with nothing picked: every place
   and topic, Today. The filters a reader last used are kept in their browser
   (cp_categories, cp_timeFilter), and the front page opens on them, so
   starting over from another page (a town's, Privacy) means clearing them
   there first. The reader's town, saved stories and dark mode stay. */
export const HOME_TIME = "Today";

export function clearSavedFilters() {
  try {
    localStorage.setItem("cp_categories", "[]");
    localStorage.setItem("cp_timeFilter", HOME_TIME);
  } catch {}
}
