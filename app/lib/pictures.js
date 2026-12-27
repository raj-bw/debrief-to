/* Story photos sit behind each card at 18% opacity, so they don't need to
   be sharp. Village Media's image server (vmcdn.ca, about half of all story
   photos) sizes a photo to whatever width the address asks for, and the
   feeds ask for 960px: one TorontoToday collage was 1.4 MB. At 480px the
   same photos are about a third of the size (tested 4 Oct 2026: 133 KB to
   43 KB; the collage 1.46 MB to 398 KB). Other image servers are left
   alone: CBC's returns a broken image when asked for a smaller one. */
export function cardImage(url) {
  if (typeof url !== "string") return url;
  return /^https:\/\/www\.vmcdn\.ca\//.test(url) ? url.replace(/;w=\d+/, ";w=480") : url;
}
