import assert from "node:assert/strict";
import worker from "../worker.mjs";

function fakeAssets(body = "asset", sourceHeaders = {}) {
  const calls = [];
  return {
    calls,
    async fetch(request) {
      calls.push(request);
      return new Response(body, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "public, max-age=0, must-revalidate",
          "X-Frame-Options": "SAMEORIGIN",
          ...sourceHeaders
        }
      });
    }
  };
}

const privatePaths = ["/editor.html", "/owner.html", "/owner.js"];
for (const path of privatePaths) {
  const assets = fakeAssets("private asset");
  const request = new Request("https://example.test" + path);
  const response = await worker.fetch(request, { ASSETS: assets });

  assert.equal(response.status, 200, path + " status");
  assert.equal(await response.text(), "private asset", path + " body");
  assert.equal(assets.calls.length, 1, path + " asset fetch count");
  assert.equal(response.headers.get("Cache-Control"), "no-store", path + " cache policy");
  assert.equal(response.headers.get("X-Robots-Tag"), "noindex, nofollow", path + " robots");
  assert.equal(response.headers.get("X-Frame-Options"), "DENY", path + " frame policy");
  assert.equal(response.headers.get("X-Content-Type-Options"), "nosniff", path + " MIME policy");
  assert.equal(response.headers.get("Referrer-Policy"), "no-referrer", path + " referrer policy");
}

const ownerAssets = fakeAssets("owner");
const owner = await worker.fetch(
  new Request("https://example.test/owner.html"),
  { ASSETS: ownerAssets }
);
const ownerCsp = owner.headers.get("Content-Security-Policy") || "";
assert.match(ownerCsp, /script-src 'self'/);
assert.match(ownerCsp, /script-src-attr 'none'/);
assert.match(ownerCsp, /object-src 'none'/);
assert.match(ownerCsp, /frame-ancestors 'none'/);
assert.doesNotMatch(ownerCsp, /unsafe-inline/);

const editorAssets = fakeAssets("editor");
const editor = await worker.fetch(
  new Request("https://example.test/editor.html"),
  { ASSETS: editorAssets }
);
const editorCsp = editor.headers.get("Content-Security-Policy") || "";
assert.match(editorCsp, /script-src 'self' 'unsafe-inline'/);
assert.match(editorCsp, /script-src-attr 'unsafe-inline'/);
assert.match(editorCsp, /frame-ancestors 'none'/);

const scriptAssets = fakeAssets("owner script", {
  "Content-Type": "application/javascript; charset=utf-8"
});
const ownerScript = await worker.fetch(
  new Request("https://example.test/owner.js"),
  { ASSETS: scriptAssets }
);
assert.equal(ownerScript.headers.get("Content-Type"), "application/javascript; charset=utf-8");
assert.equal(ownerScript.headers.get("Content-Security-Policy"), null);

const publicAssets = fakeAssets("public page");
const publicResponse = await worker.fetch(
  new Request("https://example.test/index.html"),
  { ASSETS: publicAssets }
);
assert.equal(await publicResponse.text(), "public page");
assert.equal(publicResponse.headers.get("Cache-Control"), "public, max-age=0, must-revalidate");
assert.equal(publicResponse.headers.get("X-Robots-Tag"), null);
assert.equal(publicResponse.headers.get("X-Frame-Options"), "SAMEORIGIN");

const rejectedAssets = fakeAssets("must not fetch");
const rejected = await worker.fetch(
  new Request("https://example.test/owner.html", { method: "POST" }),
  { ASSETS: rejectedAssets }
);
assert.equal(rejected.status, 405);
assert.equal(rejected.headers.get("Allow"), "GET, HEAD");
assert.equal(rejected.headers.get("Cache-Control"), "no-store");
assert.equal(rejectedAssets.calls.length, 0);

console.log("PASS worker private-route header middleware runtime tests");
