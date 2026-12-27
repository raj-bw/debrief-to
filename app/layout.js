import { DM_Sans } from "next/font/google";
import "./globals.css";
import { Analytics } from "@vercel/analytics/next";

const dmSans = DM_Sans({
  variable: "--font-dm-sans",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata = {
  title: "Debrief.TO — Ontario's local news, in one place",
  description:
    "Debrief.TO gathers headlines from local and independent newsrooms across Ontario. All content belongs to the newsroom that reported it.",
  // Browser-tab icons are added in app/home.js (<SiteIcons>) so they can follow
  // the site's Dark button. This one is for iPhone/iPad "Add to Home Screen".
  icons: {
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  // Opened from the iPhone Home Screen, the site runs full-screen like an app
  // (see app/web-app-manifest/route.js), with this name under its icon.
  appleWebApp: {
    title: "Debrief.TO",
    statusBarStyle: "default",
  },
  // Used to build full links for the share preview below
  metadataBase: new URL("https://debrief.to"),
  // The one address search engines should list, whatever ?view= or ?town=
  // a link carried
  alternates: { canonical: "/" },
  // What people see when the link is shared in a text, on social media or in Slack
  openGraph: {
    type: "website",
    siteName: "Debrief.TO",
    locale: "en_CA",
    url: "https://debrief.to",
    title: "Debrief.TO — Ontario's local news, in one place",
    description:
      "Headlines from local and independent newsrooms across Ontario, free and in one feed. Every story links back to the publisher.",
    images: [{ url: "/icons/og-image.png", width: 1200, height: 630, alt: "Debrief.TO — Ontario's local news, in one place" }],
  },
  twitter: {
    card: "summary_large_image",
    title: "Debrief.TO — Ontario's local news, in one place",
    description:
      "Headlines from local and independent newsrooms across Ontario, free and in one feed.",
    images: ["/icons/og-image.png"],
  },
};

// Who and what the site is, in the vocabulary search engines read
// (schema.org), so a search for Debrief.TO can show it by name.
const STRUCTURED_DATA = {
  "@context": "https://schema.org",
  "@type": "WebSite",
  name: "Debrief.TO",
  alternateName: "Debrief TO",
  url: "https://debrief.to",
  description: "A free reader for Ontario's local news: headlines from local and independent newsrooms in one place, each linking to the original story.",
  inLanguage: "en-CA",
};

/* Runs before the page is drawn, from the reader's saved settings:
   - data-theme="dark": the page arrives light and only turns dark once its
     code has run, so a dark-mode reader saw a white flash every time they
     opened the site (and the Home Screen app). This paints the dark
     background straight away, and globals.css keeps the light-coloured
     content out of sight until the page is ready (data-ready).
   - data-filters: a reader with a filter on (or on a town's page) gets a
     row of filter pills once the page is ready. Knowing that now lets the
     header hold the row's space, so the stories don't jump down.
   - data-own-view: the page arrives with the stories a first-time visitor
     sees (app/lib/initial-feed.js: Newmarket on the front page, the town's
     tab on a town's page, This Week). A reader whose own town, filters or
     time range differ would see those for a moment before their own, so
     globals.css keeps them out of sight until the page is ready.
   - data-broken, on a picture that didn't load: each story's picture comes
     from its newsroom's own server, and when one stops answering (CBC's, on
     December 27, 2026) its cards showed a broken-picture icon. Listening from
     here catches the ones that fail before the page's code has run too.
   Reads only this device's own storage; sends nothing anywhere. */
const BEFORE_PAINT = `(function(){
function mark(e){var i=e.target;if(i&&i.tagName==="IMG"){if(e.type==="error")i.setAttribute("data-broken","");else i.removeAttribute("data-broken")}}
document.addEventListener("error",mark,true);document.addEventListener("load",mark,true);
try{
var d=document.documentElement,s=localStorage,p=location.pathname,q=new URLSearchParams(location.search);
var dm=s.getItem("cp_darkMode");
if(dm==="true"||(dm===null&&q.get("dark")==="1"))d.setAttribute("data-theme","dark");
var c=[];try{c=JSON.parse(s.getItem("cp_categories")||"[]")||[]}catch(e){}
var town=/^\\/[a-z0-9-]+$/.test(p)&&p!=="/privacy";
if((c.length||town)&&!q.get("view"))d.setAttribute("data-filters","1");
var t=s.getItem("cp_town"),tf=s.getItem("cp_timeFilter"),qt=q.get("town");
var own=(tf&&tf!=="This Week")||q.get("show")||q.get("story")||(town?(t===p.slice(1)&&c.length>1):((t&&t!=="newmarket")||(!t&&qt&&qt!=="newmarket")||c.length));
if(own&&!q.get("view"))d.setAttribute("data-own-view","1");
}catch(e){}})();`;

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BEFORE_PAINT }} />
      </head>
      <body className={dmSans.variable} style={{ fontFamily: "var(--font-dm-sans), -apple-system, BlinkMacSystemFont, sans-serif" }} suppressHydrationWarning>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA).replace(/</g, "\\u003c") }}
        />
        {children}
        <Analytics />
      </body>
    </html>
  );
}
