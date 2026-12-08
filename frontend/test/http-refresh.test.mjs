import assert from "node:assert/strict";
import { test } from "./spec-runner.mjs";
import { loadSource } from "./kanban-fixture.mjs";

test("a delayed unauthorized response reuses a refresh that already completed", async (t) => {
  const load = await loadSource(t);
  const { api } = await load("lib/http.ts");
  const fetchBefore = globalThis.fetch;
  t.after(() => { globalThis.fetch = fetchBefore; });
  let release;
  const delayed = new Promise((resolve) => { release = resolve; });
  const visits = new Map();
  globalThis.fetch = async (url) => {
    const { pathname } = new URL(url, "http://localhost");
    const count = (visits.get(pathname) ?? 0) + 1;
    visits.set(pathname, count);
    if (pathname.endsWith("/auth/refresh")) return new Response(null, { status: 204 });
    if (count > 1) return Response.json({ ok: true });
    if (pathname.endsWith("/late")) await delayed;
    return Response.json({ message: "Expired" }, { status: 401 });
  };

  const late = api("/late");
  try {
    assert.deepEqual(await api("/immediate"), { ok: true });
  } finally {
    release();
  }
  assert.deepEqual(await late, { ok: true });
  assert.equal([...visits].filter(([path]) => path.endsWith("/auth/refresh"))[0][1], 1);
});

test("HTTP and RTK Query keep the NestJS status, code and validation details", async (t) => {
  const load = await loadSource(t);
  const { api, ApiError } = await load("lib/http.ts");
  const { store } = await load("app/store.ts");
  const { baseApi } = await load("lib/base-api.ts");
  const { accountQuery } = await load("features/profile/api/account-query.ts");
  const fetchBefore = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = fetchBefore;
    store.dispatch(baseApi.util.resetApiState());
  });
  const details = ["Nhập mã xác thực hai bước."];
  globalThis.fetch = async () => Response.json({
    statusCode: 403, error: "Forbidden", message: details[0], code: "TOTP_REQUIRED", details,
  }, { status: 403 });

  await assert.rejects(api("/users/me"), (error) => {
    assert.ok(error instanceof ApiError);
    assert.equal(error.status, 403);
    assert.equal(error.code, "TOTP_REQUIRED");
    assert.deepEqual(error.details, details);
    return true;
  });
  const result = await store.dispatch(accountQuery.endpoints.getAccount.initiate(undefined, { subscribe: false }));
  assert.deepEqual(result.error, { status: 403, message: details[0], code: "TOTP_REQUIRED", details });
});

test("aborting a user lookup does not start a session refresh", async (t) => {
  const load = await loadSource(t);
  const { api } = await load("lib/http.ts");
  const fetchBefore = globalThis.fetch;
  t.after(() => { globalThis.fetch = fetchBefore; });
  let requests = 0;
  globalThis.fetch = async (_url, { signal }) => {
    requests++;
    return new Promise((_resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
  };
  const controller = new AbortController();
  const request = api("/users/me", { signal: controller.signal });
  controller.abort();

  await assert.rejects(request, (error) => error.name === "AbortError");
  assert.equal(requests, 1);
});

test("HTTP reports invalid successful JSON while preserving no-content and HTTP failures", async (t) => {
  const load = await loadSource(t);
  const { api } = await load("lib/http.ts");
  const fetchBefore = globalThis.fetch;
  t.after(() => { globalThis.fetch = fetchBefore; });
  globalThis.fetch = async (url) => {
    const { pathname } = new URL(url, "http://localhost");
    if (pathname.endsWith("/empty")) return new Response(null, { status: 204 });
    if (pathname.endsWith("/proxy-error")) return new Response("<html>Unavailable</html>", { status: 502 });
    return new Response("<html>Not JSON</html>");
  };
  assert.equal(await api("/empty"), undefined);
  await assert.rejects(api("/proxy-error"), { status: 502, message: "Yêu cầu thất bại (502)." });
  await assert.rejects(api("/invalid"), { status: "PARSING_ERROR" });
});
