import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "./spec-runner.mjs";
import { createElement } from "react";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { JSDOM } from "jsdom";
import { loadSource, makeBoard } from "./kanban-fixture.mjs";

const require = createRequire(import.meta.url);

test("task card displays metadata and opens details only from the pencil button", async (t) => {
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
  const { default: KanbanTaskCard } = await load("features/board/components/KanbanTaskCard.tsx");
  const task = { ...makeBoard().items[0].tasks[0], taskNumber: 2, isCompleted: true, isBlocked: true };
  const opened = [];
  const user = userEvent.setup({ document: dom.window.document });
  const onOpen = (id) => opened.push(id);
  const card = rtl.render(createElement(KanbanTaskCard, {
    task, onOpen,
  }));

  const title = card.getByRole("heading", { name: task.title });
  assert.ok(card.getByText("R-2"));
  assert.ok(card.getByTitle("Bị chặn"));
  assert.ok(card.getByRole("article").classList.contains("h-16"));
  const detailsButton = card.getByRole("button", { name: `Mở chi tiết ${task.title}` });
  assert.equal(detailsButton.getAttribute("aria-haspopup"), "dialog");
  assert.equal(card.queryByText(task.description), null);
  assert.ok(card.getByTitle("Ưu tiên: Trung bình"));
  assert.equal(card.container.querySelector("time").dateTime, task.dueDate);
  await user.tab();
  assert.equal(dom.window.document.activeElement, detailsButton);
  await user.keyboard("{Enter}");
  await user.click(title);
  assert.deepEqual(opened, [task.id]);

  card.rerender(createElement(KanbanTaskCard, {
    task: { ...task, coverThumbnail: "aurora" }, onOpen,
  }));
  assert.ok(card.container.querySelector("[data-kanban-cover-card]"));
  assert.ok(card.getByRole("article").classList.contains("h-16"));
  assert.ok(card.getByText("R-2"));
  assert.ok(card.getByText("Đã hoàn thành"));
  await user.click(card.getByRole("button", { name: `Mở chi tiết ${task.title}` }));
  assert.deepEqual(opened, [task.id, task.id]);

  const openTask = { ...task, isCompleted: false };
  const deadline = Date.parse(openTask.dueDate);
  card.rerender(createElement(KanbanTaskCard, { task: openTask, now: deadline, onOpen }));
  assert.equal(card.container.querySelector("time").hasAttribute("aria-label"), false);
  card.rerender(createElement(KanbanTaskCard, { task: openTask, now: deadline + 1, onOpen }));
  assert.match(card.container.querySelector("time").getAttribute("aria-label"), /^Quá hạn:/);

  const { store } = await load("app/store.ts");
  const { baseApi } = await load("lib/base-api.ts");
  const { NotificationProvider } = await load("app/providers/NotificationProvider.tsx");
  const { ConfirmationProvider } = await load("components/ui/confirmation-dialog.tsx");
  const { default: TaskDetailsDialog } = await load("features/board/components/TaskDetailsDialog.tsx");
  const originalFetch = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = originalFetch;
    store.dispatch(baseApi.util.resetApiState());
  });
  globalThis.fetch = async (url) => {
    const { pathname } = new URL(url, "http://localhost");
    if (pathname.endsWith(`/tasks/${task.id}`)) return Response.json(openTask);
    if (pathname.endsWith("/checklist")) return Response.json({ items: [], totalItems: 0, completedItems: 0, progress: 0 });
    if (pathname.endsWith("/comments")) return Response.json({ items: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } });
    return Response.json({ message: "Not Found" }, { status: 404 });
  };
  const dialog = rtl.render(createElement(Provider, { store },
    createElement(MemoryRouter, {},
      createElement(NotificationProvider, {},
        createElement(ConfirmationProvider, { container: null },
          createElement(TaskDetailsDialog, {
            taskId: task.id,
            boardId: "board-a",
            groupId: "project-a",
            canEdit: false,
            onClose: () => dialog.unmount(),
            returnFocus: () => detailsButton.focus(),
          }),
        ),
      ),
    ),
  ));
  assert.ok(await dialog.findByRole("dialog", { name: task.title }));
  await user.keyboard("{Escape}");
  await rtl.waitFor(() => assert.equal(dom.window.document.activeElement, detailsButton));
});
