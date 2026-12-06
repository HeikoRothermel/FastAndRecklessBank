// @vitest-environment jsdom

import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import App from "../src/App.jsx";

let container;
let root;

const savings = { id: "ef8c888f-example", name: "Urlaub", balance: "100.00" };
const daily = { id: "c35babf3-example", name: "Alltag", balance: "0.00" };
const outgoing = {
  destinationId: daily.id,
  amount: "30.25",
  bookedAt: "2026-12-06T15:51:00Z",
};

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  localStorage.clear();
  vi.unstubAllGlobals();
});

async function render() {
  await act(async () => root.render(<App />));
}

async function click(selector) {
  await act(async () => container.querySelector(selector).click());
}

async function change(selector, value) {
  const element = container.querySelector(selector);
  const prototype = Object.getPrototypeOf(element);
  Object.getOwnPropertyDescriptor(prototype, "value").set.call(element, value);
  await act(async () => {
    element.dispatchEvent(new Event("input", { bubbles: true }));
    if (element instanceof HTMLSelectElement) {
      element.dispatchEvent(new Event("change", { bubbles: true }));
    }
  });
}

function installApi(initialAccounts = []) {
  const accounts = initialAccounts.map((account) => ({ ...account }));
  const history = new Map();
  const fetchMock = vi.fn(async (url, options) => {
    const method = options?.method ?? "GET";
    if (url === "/api/accounts" && method === "GET")
      return Response.json(accounts);
    if (url === "/api/accounts" && method === "POST") {
      const account = {
        ...[savings, daily][accounts.length],
        name: JSON.parse(options.body).name,
        balance: "0.00",
      };
      accounts.push(account);
      return Response.json(account, { status: 201 });
    }
    const match = url.match(
      /^\/api\/accounts\/([^/]+)\/(deposits|withdrawals|transfers)$/,
    );
    if (!match) throw new Error(`Unexpected request for ${url}`);
    const [, id, movement] = match;
    const source = accounts.find((account) => account.id === id);
    if (method === "GET") return Response.json(history.get(id) ?? []);
    const { amount, destinationId } = JSON.parse(options.body);
    const cents = (value) => Math.round(Number(value) * 100);
    const nextBalance = (difference) =>
      ((cents(source.balance) + difference) / 100).toFixed(2);
    if (movement === "deposits") {
      source.balance = nextBalance(cents(amount));
      return Response.json(source);
    }
    if (cents(amount) > cents(source.balance)) {
      return Response.json(
        {
          status: 409,
          code: "INSUFFICIENT_FUNDS",
          message: "Insufficient funds.",
        },
        { status: 409 },
      );
    }
    source.balance = nextBalance(-cents(amount));
    if (movement === "withdrawals") return Response.json(source);
    const destination = accounts.find(
      (account) => account.id === destinationId,
    );
    destination.balance = (
      (cents(destination.balance) + cents(amount)) /
      100
    ).toFixed(2);
    history.set(id, [
      { ...outgoing, amount, destinationId },
      ...(history.get(id) ?? []),
    ]);
    return Response.json({ source, destination });
  });
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function addAccount(name) {
  await click(".hero .primary");
  await change("#account-name", name);
  await click("form:has(#account-name) button[type=submit]");
}

async function navigate(page) {
  await click(
    `.primary-nav button:${page === "accounts" ? "first-child" : "last-child"}`,
  );
}

test("follows the system theme until the user chooses a mode and remembers that choice", async () => {
  const preference = new EventTarget();
  preference.matches = false;
  vi.stubGlobal("matchMedia", vi.fn().mockReturnValue(preference));
  installApi();
  await render();

  const shell = () => container.querySelector(".app-shell");
  const toggle = () => container.querySelector(".theme-toggle");
  expect(shell().dataset.theme).toBe("light");

  await act(async () => {
    preference.matches = true;
    preference.dispatchEvent(
      Object.assign(new Event("change"), { matches: true }),
    );
  });
  expect(shell().dataset.theme).toBe("dark");
  expect(toggle().getAttribute("aria-label")).toBe("Helles Design aktivieren");

  await click(".theme-toggle");
  expect(shell().dataset.theme).toBe("light");
  expect(toggle().getAttribute("aria-label")).toBe("Dunkles Design aktivieren");
  expect(localStorage.getItem("bank-color-theme")).toBe("light");

  act(() => root.unmount());
  root = createRoot(container);
  await render();
  expect(shell().dataset.theme).toBe("light");

  await click(".theme-toggle");
  expect(shell().dataset.theme).toBe("dark");
  expect(localStorage.getItem("bank-color-theme")).toBe("dark");
});

test("shows loading and empty states, then provides a path to create an account from bookings", async () => {
  let loadAccounts;
  vi.stubGlobal(
    "fetch",
    vi.fn(
      () =>
        new Promise((resolve) => {
          loadAccounts = resolve;
        }),
    ),
  );
  await render();
  expect(container.textContent).toContain("Konten werden geladen…");
  await act(async () => loadAccounts(Response.json([])));
  expect(container.textContent).toContain("Noch keine Konten.");

  await navigate("booking");
  expect(container.querySelector("h1").textContent).toBe("Geld bewegen");
  expect(container.querySelector("button[type=submit]").disabled).toBe(true);
  await click(".form-stack .text-button");
  expect(container.querySelector("h1").textContent).toBe("Kontoübersicht");
});

test("creates two accounts, deposits, transfers, and shows the updated balances and outgoing record", async () => {
  const fetchMock = installApi();
  await render();

  await addAccount("Urlaub");
  await addAccount("Alltag");
  expect(container.querySelectorAll(".account-mark")).toHaveLength(2);

  await navigate("booking");
  await change("#booking-account", savings.id);
  await change("#booking-amount", "100,00");
  await click("button[type=submit]");
  expect(container.querySelector(".success").textContent).toContain(
    "Urlaub: 100,00",
  );

  await click('input[value="transfers"]');
  await change("#transfer-destination", daily.id);
  await change("#booking-amount", "30,25");
  await click("button[type=submit]");
  expect(fetchMock).toHaveBeenCalledWith(
    `/api/accounts/${savings.id}/transfers`,
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ amount: "30.25", destinationId: daily.id }),
    }),
  );
  expect(container.querySelector(".success").textContent).toContain(
    "Urlaub: 69,75",
  );
  expect(container.querySelector(".success").textContent).toContain(
    "Alltag: 30,25",
  );

  await navigate("accounts");
  const balances = [
    ...container.querySelectorAll(
      '[aria-labelledby="accounts-heading"] .money',
    ),
  ].map((element) => element.textContent);
  expect(balances).toEqual(["69,75 €", "30,25 €"]);
  expect(container.querySelector("ol li").textContent).toContain("An Alltag");
  expect(container.querySelector("ol li").textContent).toContain("30,25");
  expect(container.querySelector("time").dateTime).toBe(outgoing.bookedAt);
  expect(
    fetchMock.mock.calls.filter(
      ([url, options]) => url === "/api/accounts" && !options?.method,
    ),
  ).toHaveLength(1);
});

test("preserves amount and destination for a rejected transfer and displays the backend message", async () => {
  installApi([savings, daily]);
  await render();
  await navigate("booking");
  await click('input[value="transfers"]');
  await change("#transfer-destination", daily.id);
  await change("#booking-amount", "110,00");
  await click("button[type=submit]");

  expect(container.querySelector('[role="alert"]').textContent).toBe(
    "Insufficient funds.",
  );
  expect(container.querySelector("#booking-amount").value).toBe("110,00");
  expect(container.querySelector("#transfer-destination").value).toBe(daily.id);
  await navigate("accounts");
  expect(container.textContent).toContain("Keine ausgehenden Überweisungen.");
  expect(
    container.querySelector('[aria-labelledby="accounts-heading"] .money')
      .textContent,
  ).toContain("100,00");
});

test("books a withdrawal from the selected account", async () => {
  const fetchMock = installApi([savings]);
  await render();
  await navigate("booking");
  await click('input[value="withdrawals"]');
  await change("#booking-amount", "12,50");
  await click("button[type=submit]");
  expect(fetchMock).toHaveBeenCalledWith(
    `/api/accounts/${savings.id}/withdrawals`,
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ amount: "12.50" }),
    }),
  );
  expect(container.querySelector(".success").textContent).toContain("87,50");
});

test("selects history by account ID and shows the short ID beside each name", async () => {
  const fetchMock = installApi([savings, daily]);
  await render();

  const picker = container.querySelector("#history-account");
  expect(picker.options[1].textContent).toBe(
    `${daily.name} · ${daily.id.slice(0, 8)}`,
  );
  expect(
    container.querySelectorAll(
      '[aria-labelledby="accounts-heading"] li button',
    ),
  ).toHaveLength(0);
  await change("#history-account", daily.id);

  expect(picker.value).toBe(daily.id);
  expect(fetchMock).toHaveBeenLastCalledWith(
    `/api/accounts/${daily.id}/transfers`,
    { signal: expect.any(AbortSignal) },
  );
});

test("dismisses the account-created confirmation and restores focus", async () => {
  installApi();
  await render();
  await addAccount("Urlaub");

  expect(
    container.querySelector(".dismissible-feedback").textContent,
  ).toContain("wurde angelegt");
  await click('button[aria-label="Hinweis schließen"]');

  expect(container.querySelector(".dismissible-feedback")).toBeNull();
  expect(document.activeElement).toBe(
    container.querySelector(".hero .primary"),
  );
});

test("shows a server reference and keeps a rejected account name", async () => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (_url, options) =>
      options?.method === "POST"
        ? Response.json(
            {
              message: "An unexpected error occurred.",
              requestId: "request-42",
            },
            { status: 500 },
          )
        : Response.json([]),
    ),
  );
  await render();
  await addAccount("Urlaub");

  expect(container.querySelector('[role="alert"]').textContent).toBe(
    "An unexpected error occurred. (Request-ID: request-42)",
  );
  expect(container.querySelector("#account-name").value).toBe("Urlaub");
});

test("allows refreshing a failed account list and shows the selected history error", async () => {
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(
      Response.json({ detail: "Account list unavailable." }, { status: 503 }),
    )
    .mockResolvedValueOnce(Response.json([savings]))
    .mockResolvedValueOnce(
      Response.json({ detail: "History unavailable." }, { status: 503 }),
    );
  vi.stubGlobal("fetch", fetchMock);
  await render();
  expect(container.querySelector('[role="alert"]').textContent).toBe(
    "Account list unavailable.",
  );
  await click(".compact");

  expect(
    container.querySelector('[aria-labelledby="accounts-heading"] .money')
      .textContent,
  ).toContain("100,00");
  expect(container.querySelector('[role="alert"]').textContent).toBe(
    "History unavailable.",
  );
});
