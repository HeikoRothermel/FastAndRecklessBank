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
      .mockResolvedValueOnce(
        Response.json({ message: "Hello from Spring Boot!" }),
      )
      .mockResolvedValueOnce(Response.json([])),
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
  vi.stubGlobal("fetch", (url) =>
    url === "/api/accounts" ? Promise.resolve(Response.json([])) : fetchMock(),
  );

  await render();

  expect(container.querySelector('[role="alert"]').textContent).toContain(
    "Backend nicht erreichbar",
  );
});

test("submits a name and displays the returned account details", async () => {
  const accountId = "92f34ff0-38dd-4b6a-9c08-ccba66929b45";
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ message: "Hello from Spring Boot!" }),
    )
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(
      Response.json(
        { id: accountId, name: "Urlaub", balance: "0.00" },
        { status: 201 },
      ),
    );
  vi.stubGlobal("fetch", fetchMock);
  await render();

  container.querySelector("input").value = "  Urlaub  ";
  await act(async () => container.querySelector("button").click());

  expect(fetchMock).toHaveBeenLastCalledWith("/api/accounts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: "Urlaub" }),
  });
  expect(container.textContent).toContain("Kontoname: Urlaub");
  expect(container.textContent).toContain(accountId);
  expect(container.textContent).toContain("0,00 €");
  expect(container.querySelector("li").textContent).toContain(accountId);
});

test("shows an error and re-enables creation when the API fails", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ message: "Hello from Spring Boot!" }),
      )
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(new Response(null, { status: 503 })),
  );
  await render();

  const button = container.querySelector("button");
  container.querySelector("input").value = "Urlaub";
  await act(async () => button.click());

  expect(container.querySelector('[role="alert"]').textContent).toBe(
    "Konto konnte nicht erstellt werden.",
  );
  expect(button.disabled).toBe(false);
});

test("lists accounts with their balances and loads details when selected", async () => {
  const account = { id: "first", name: "Urlaub", balance: "4.00" };
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ message: "Hello from Spring Boot!" }),
    )
    .mockResolvedValueOnce(
      Response.json([
        account,
        { id: "second", name: "Alltag", balance: "0.00" },
      ]),
    )
    .mockResolvedValueOnce(Response.json({ ...account, balance: "5.50" }));
  vi.stubGlobal("fetch", fetchMock);
  await render();

  const items = container.querySelectorAll("li");
  expect(items).toHaveLength(2);
  expect(items[0].textContent).toContain("4,00 €");
  expect(items[1].textContent).toContain("Alltag");

  await act(async () => items[0].querySelector("button").click());

  expect(fetchMock).toHaveBeenLastCalledWith("/api/accounts/first", {
    signal: expect.any(AbortSignal),
  });
  const details = container.querySelector("dl").textContent;
  expect(details).toContain("Urlaub");
  expect(details).toContain("first");
  expect(details).toContain("5,50 €");
  expect(container.querySelector("li").textContent).toContain("5,50 €");
});

test("shows an empty state when no accounts exist", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ message: "Hello from Spring Boot!" }),
      )
      .mockResolvedValueOnce(Response.json([])),
  );

  await render();

  expect(container.textContent).toContain("Es sind keine Konten vorhanden.");
  expect(container.querySelectorAll("li")).toHaveLength(0);
});

test("shows an error when the selected account cannot be loaded", async () => {
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ message: "Hello from Spring Boot!" }),
      )
      .mockResolvedValueOnce(
        Response.json([{ id: "first", name: "Urlaub", balance: "0.00" }]),
      )
      .mockResolvedValueOnce(new Response(null, { status: 404 })),
  );
  await render();

  await act(async () => container.querySelector("li button").click());

  expect(container.querySelector('[role="alert"]').textContent).toBe(
    "Kontodetails konnten nicht geladen werden.",
  );
});
