import assert from "node:assert/strict";
import test from "node:test";

async function render() {
  const workerUrl = new URL("../dist/server/index.js", import.meta.url);
  workerUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const previousTimeout = process.env.CENTERSEAT_TRENDING_TIMEOUT_MS;
  process.env.CENTERSEAT_TRENDING_TIMEOUT_MS = "25";

  try {
    const { default: worker } = await import(workerUrl.href);
    return await worker.fetch(
      new Request("http://localhost/", { headers: { accept: "text/html" } }),
      { ASSETS: { fetch: async () => new Response("Not found", { status: 404 }) } },
      { waitUntil() {}, passThroughOnException() {} },
    );
  } finally {
    if (previousTimeout === undefined) delete process.env.CENTERSEAT_TRENDING_TIMEOUT_MS;
    else process.env.CENTERSEAT_TRENDING_TIMEOUT_MS = previousTimeout;
  }
}

test("server-renders the CenterSeat product surface", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type") ?? "", /^text\/html\b/i);

  const html = await response.text();
  assert.doesNotMatch(html, /example\.com|Crown Arc Cinema/);
  assert.doesNotMatch(html, /codex-preview|Your site is taking shape|react-loading-skeleton/i);
});

test("the public description and canonical URL match the server-rendered app", async () => {
  const html = await (await render()).text();
  const data = html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/);
  assert.ok(data);
  const app = JSON.parse(data[1]);
  assert.equal(app["@type"], "WebApplication");
  assert.equal(app.url, "https://movies.angl.gg/");
  assert.ok(html.includes(`<p>${app.description}</p>`));
  assert.ok(html.includes(`rel="canonical" href="${app.url}"`));
});
