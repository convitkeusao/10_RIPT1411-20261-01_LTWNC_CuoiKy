import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createElement } from "react";
import { JSDOM } from "jsdom";
import { loadSource } from "./kanban-fixture.mjs";
import { test } from "./spec-runner.mjs";

const require = createRequire(import.meta.url);

test("empty member tags hide search and create with the default color", async (t) => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { url: "http://localhost/" });
  const globals = new Map();
  let cleanup;
  t.after(() => {
    cleanup?.();
    dom.window.close();
    for (const [key, previous] of globals) {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  for (const key of ["window", "document", "navigator", "HTMLElement", "HTMLInputElement", "Node", "NodeFilter", "MutationObserver", "CustomEvent", "getComputedStyle"]) {
    globals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, value: key === "window" ? dom.window : dom.window[key] });
  }
  const rtl = require("@testing-library/react/pure");
  cleanup = rtl.cleanup;
  const { default: userEvent } = await import("@testing-library/user-event");
  const load = await loadSource(t);
  const { default: GroupTags } = await load("features/members/components/GroupTags.tsx");
  const user = userEvent.setup({ document: dom.window.document });
  const created = [];
  const view = rtl.render(createElement(GroupTags, {
    tags: [],
    busy: false,
    onCreate: async (name, color) => {
      created.push({ name, color });
      return true;
    },
    onViewMembers: () => {},
  }));

  assert.equal(view.queryByRole("searchbox"), null);
  await user.click(view.getByRole("button", { name: "Tạo nhãn đầu tiên" }));
  assert.equal(view.container.querySelector('input[type="color"]'), null);
  await user.type(view.getByRole("textbox", { name: "Tên nhãn" }), "Backend");
  await user.click(view.getByRole("button", { name: "Lưu nhãn" }));
  await rtl.waitFor(() => assert.deepEqual(created, [{ name: "Backend", color: "#2563eb" }]));
});
