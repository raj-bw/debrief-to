/* Shared links lead to Debrief.TO, name a story by a short code and a page
   by its town and tabs (app/lib/share.js). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { storyId, viewPath, storyPath, shownTabs, STORY_ID } from "../app/lib/share.js";

test("a story's code is short, the same every time, and different for another story", () => {
  const a = "https://www.cbc.ca/news/canada/toronto/ttc-route-test-story";
  assert.equal(storyId(a), storyId(a));
  assert.notEqual(storyId(a), storyId(a + "-2"));
  assert.match(storyId(a), STORY_ID);
  assert.ok(storyId(a).length <= 14);
  assert.equal(storyPath({ townSlug: "kingston", link: a }), `/kingston?story=${storyId(a)}`);
});

test("a page's link is its town's page with the other tabs, or the front page without the town's", () => {
  assert.equal(viewPath({ townSlug: "kingston", homeChip: "Kingston", activeCats: [] }), "/kingston");
  assert.equal(viewPath({ townSlug: "kingston", homeChip: "Kingston", activeCats: ["Kingston"] }), "/kingston");
  assert.equal(viewPath({ townSlug: "kingston", homeChip: "Kingston", activeCats: ["Kingston", "Environment"] }), "/kingston?show=Environment");
  assert.equal(viewPath({ townSlug: "kingston", homeChip: "Kingston", activeCats: ["Canada"] }), "/?show=Canada");
  assert.equal(viewPath({ townSlug: "kingston", homeChip: "Kingston", activeCats: ["Urbanism & Transit", "Toronto"] }), "/?show=Urbanism%20%26%20Transit,Toronto");
  // Toronto's tab is a Toronto reader's own
  assert.equal(viewPath({ townSlug: "toronto", homeChip: "Toronto", activeCats: ["Toronto", "Investigative"] }), "/toronto?show=Investigative");
  // A town with no tab of its own
  assert.equal(viewPath({ townSlug: "pickle-lake", homeChip: null, activeCats: ["Ontario"] }), "/?show=Ontario");
});

test("a link's tabs are read back as given, without repeats, eight at most", () => {
  assert.deepEqual(shownTabs("Urbanism & Transit,Toronto"), ["Urbanism & Transit", "Toronto"]);
  assert.deepEqual(shownTabs(" Canada , Canada ,"), ["Canada"]);
  assert.deepEqual(shownTabs(null), []);
  assert.equal(shownTabs("a,b,c,d,e,f,g,h,i,j").length, 8);
});
