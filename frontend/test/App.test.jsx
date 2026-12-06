// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import App from "../src/App.jsx";

let container;
let root;

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

async function render() {
  await act(async () => root.render(<App />));
}

test("shows the greeting returned by the backend", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(Response.json({ message: "Hello from Spring Boot!" })),
  );

  await render();

  expect(fetch).toHaveBeenCalledWith(
    "/api/hello",
    expect.objectContaining({ signal: expect.any(AbortSignal) }),
  );
  expect(container.querySelector('[role="status"]').textContent).toBe(
    "Hello from Spring Boot!",
  );
});

test.each([
  ["network failure", vi.fn().mockRejectedValue(new Error("offline"))],
  [
    "server error",
    vi.fn().mockResolvedValue(new Response(null, { status: 503 })),
  ],
])("shows a clear error for a %s", async (_caseName, fetchMock) => {
  vi.stubGlobal("fetch", fetchMock);

  await render();

  expect(container.querySelector('[role="alert"]').textContent).toContain(
    "Backend nicht erreichbar",
  );
});
