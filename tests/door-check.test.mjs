/* What a refusal page tells, read from made-up ones in the shapes firewalls use */
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { checkDoors, readAnswer } from "../app/lib/door-check.js";

test("a refusal page's title and code are kept, our server's address isn't", () => {
  const a = readAnswer({ status: 403, headers: { server: "cloudflare", "cf-ray": "abc-IAD", "content-type": "text/html" },
    body: "<html><head><title>Access denied | x.ca used Cloudflare to restrict access</title><style>a{}</style></head><body><h1>Error 1006</h1> Your IP: 203.0.113.9</body></html>" });
  assert.deepEqual([a.ok, a.code, a.headers["cf-ray"]], [false, "1006", "abc-IAD"]);
  assert.match(a.title, /^Access denied/); assert.match(a.says, /\[address\]/); assert.doesNotMatch(JSON.stringify(a), /203\.0\.113/);
  assert.equal(readAnswer({ status: 200, headers: { "content-type": "text/html" }, body: "<html>robot check</html>" }).ok, false, "a web page instead of a feed is a refusal too");
  assert.equal(readAnswer({ status: 200, headers: { "content-type": "application/rss+xml" }, body: "<rss/>" }).ok, true);
});

test("asked once under our own name, as a browser only when told to", async () => {
  const seen = [];
  const server = createServer((req, res) => { seen.push(`${req.url} ${/Chrome/.test(req.headers["user-agent"]) ? "browser" : "ours"}`); res.writeHead(200, { "Content-Type": req.url === "/robots.txt" ? "text/plain" : "application/rss+xml" }).end("ok"); });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const feed = { name: "X", urls: [`http://127.0.0.1:${server.address().port}/feed`] };
  try {
    const a = await checkDoors(feed); assert.deepEqual(seen, ["/feed ours", "/robots.txt ours"]); assert.equal(a.robots, "ok"); assert.equal(a.asBrowser, undefined);
    seen.length = 0; await checkDoors(feed, { browser: true }); assert.deepEqual(seen, ["/feed ours", "/feed browser", "/robots.txt ours"]);
    seen.length = 0; await checkDoors(feed, { browser: "first" }); assert.deepEqual(seen, ["/feed browser", "/feed ours", "/robots.txt ours"]);
  } finally { server.close(); }
});
