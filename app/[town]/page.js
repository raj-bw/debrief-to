import Home from "../home";
import { initialFeed } from "../lib/initial-feed";
import { pickerOptions, resolveTown, newsroomList } from "../lib/towns";

/* ---- A page for each town ----
   debrief.to/kingston, debrief.to/greater-napanee: the same site, opened on
   that town's news, with its own title and share preview, so a search for a
   town's news can find it and a link to it can be texted or posted. Every
   municipality the town picker offers has one, made when the site is built,
   Toronto included (it opens on the Toronto tab); any other address is the
   "page not found" page. */

export const dynamicParams = false;

// Drawn again with the town's latest stories at most every 15 minutes
// (app/lib/initial-feed.js)
export const revalidate = 900;

export function generateStaticParams() {
  return pickerOptions().map((t) => ({ town: t.slug }));
}

function townDescription(slug) {
  const town = resolveTown(slug);
  const from = newsroomList(slug);
  const where = town.usingRegion ? `newsrooms covering ${town.regionName}` : "local newsrooms";
  return `Local news for ${town.townName}, Ontario: headlines from ${where}${from ? ` (${from})` : ""}, free and in one place. Every story links back to the newsroom that reported it.`;
}

export async function generateMetadata({ params }) {
  const { town: slug } = await params;
  const town = resolveTown(slug);
  const title = `${town.townName} news — Debrief.TO`;
  const description = townDescription(slug);
  return {
    title,
    description,
    alternates: { canonical: `/${slug}` },
    openGraph: {
      type: "website",
      siteName: "Debrief.TO",
      locale: "en_CA",
      url: `https://debrief.to/${slug}`,
      title,
      description,
      // The picture is the town's own (opengraph-image.js, twitter-image.js)
    },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default async function TownPage({ params }) {
  const { town } = await params;
  return <Home pageTown={town} initialFeed={await initialFeed(town)} />;
}
