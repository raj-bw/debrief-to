import Home from "./home";
import { initialFeed } from "./lib/initial-feed";

/* The front page, drawn on the server with its first stories in it (see
   app/lib/initial-feed.js), and drawn again at most every 15 minutes.
   Everything else happens in the browser (app/home.js). */
export const revalidate = 900;

export default async function Page() {
  return <Home initialFeed={await initialFeed()} />;
}
