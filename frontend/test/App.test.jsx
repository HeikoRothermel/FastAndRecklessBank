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

test.each([
  ["network failure", vi.fn().mockRejectedValue(new Error("offline"))],
  [
    "server error",
    vi.fn().mockResolvedValue(new Response(null, { status: 503 })),
  ],
])("shows an account list error for a %s", async (_caseName, fetchMock) => {
  vi.stubGlobal("fetch", fetchMock);

  await render();

  expect(container.querySelector('[role="alert"]').textContent).toContain(
    "Konten konnten nicht geladen werden.",
  );
});

test("submits a name and displays the returned account details", async () => {
  const accountId = "92f34ff0-38dd-4b6a-9c08-ccba66929b45";
  const fetchMock = vi
    .fn()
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
      Response.json([
        account,
        { id: "second", name: "Alltag", balance: "0.00" },
      ]),
    )
    .mockResolvedValueOnce(Response.json({ ...account, balance: "5.50" }))
    .mockResolvedValueOnce(Response.json([]));
  vi.stubGlobal("fetch", fetchMock);
  await render();

  const items = container.querySelectorAll("li");
  expect(items).toHaveLength(2);
  expect(items[0].textContent).toContain("4,00 €");
  expect(items[1].textContent).toContain("Alltag");

  await act(async () => items[0].querySelector("button").click());

  expect(fetchMock).toHaveBeenCalledWith("/api/accounts/first", {
    signal: expect.any(AbortSignal),
  });
  const details = container.querySelector("dl").textContent;
  expect(details).toContain("Urlaub");
  expect(details).toContain("first");
  expect(details).toContain("5,50 €");
  expect(container.querySelector("li").textContent).toContain("5,50 €");
  expect(container.textContent).toContain("Keine ausgehenden Überweisungen.");
});

test("shows an empty state when no accounts exist", async () => {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(Response.json([])));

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

test("updates the selected account and list only after the deposit is confirmed", async () => {
  const account = { id: "first", name: "Urlaub", balance: "5.00" };
  let confirmDeposit;
  const depositResponse = new Promise((resolve) => {
    confirmDeposit = resolve;
  });
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(Response.json([account]))
    .mockResolvedValueOnce(Response.json(account))
    .mockResolvedValueOnce(Response.json([]))
    .mockReturnValueOnce(depositResponse);
  vi.stubGlobal("fetch", fetchMock);
  await render();
  await act(async () => container.querySelector("li button").click());

  const amountInput = container.querySelector("#movement-amount");
  amountInput.value = "10,25";
  await act(async () => amountInput.form.querySelector("button").click());

  expect(fetchMock).toHaveBeenLastCalledWith("/api/accounts/first/deposits", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ amount: "10.25" }),
  });
  expect(container.querySelector("dl").textContent).toContain("5,00 €");
  expect(amountInput.disabled).toBe(true);

  await act(async () => {
    confirmDeposit(Response.json({ ...account, balance: "15.25" }));
  });

  expect(container.querySelector("dl").textContent).toContain("15,25 €");
  expect(container.querySelector("li").textContent).toContain("15,25 €");
  expect(amountInput.value).toBe("");
  expect(amountInput.disabled).toBe(false);
});

test("shows an error and preserves the displayed balance when a deposit is rejected", async () => {
  const account = { id: "first", name: "Urlaub", balance: "5.00" };
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json([account]))
      .mockResolvedValueOnce(Response.json(account))
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(new Response(null, { status: 400 })),
  );
  await render();
  await act(async () => container.querySelector("li button").click());

  const amountInput = container.querySelector("#movement-amount");
  amountInput.value = "0,001";
  await act(async () => amountInput.form.querySelector("button").click());

  expect(container.querySelector('[role="alert"]').textContent).toContain(
    "centgenau",
  );
  expect(container.querySelector("dl").textContent).toContain("5,00 €");
  expect(amountInput.value).toBe("0,001");
});

test("withdraws from the selected account and displays its confirmed balance", async () => {
  const account = { id: "first", name: "Urlaub", balance: "5.25" };
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(Response.json([account]))
    .mockResolvedValueOnce(Response.json(account))
    .mockResolvedValueOnce(Response.json([]))
    .mockResolvedValueOnce(Response.json({ ...account, balance: "0.00" }));
  vi.stubGlobal("fetch", fetchMock);
  await render();
  await act(async () => container.querySelector("li button").click());

  const amountInput = container.querySelector("#movement-amount");
  amountInput.value = "5,25";
  await act(async () =>
    amountInput.form.querySelector('[value="withdrawals"]').click(),
  );

  expect(fetchMock).toHaveBeenLastCalledWith(
    "/api/accounts/first/withdrawals",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ amount: "5.25" }),
    },
  );
  expect(container.querySelector("dl").textContent).toContain("0,00 €");
  expect(container.querySelector("li").textContent).toContain("0,00 €");
});

test.each([
  [400, "centgenau"],
  [409, "Das verfügbare Guthaben reicht"],
])("explains a withdrawal rejected with HTTP %s", async (status, message) => {
  const account = { id: "first", name: "Urlaub", balance: "5.00" };
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json([account]))
      .mockResolvedValueOnce(Response.json(account))
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(new Response(null, { status })),
  );
  await render();
  await act(async () => container.querySelector("li button").click());

  const amountInput = container.querySelector("#movement-amount");
  amountInput.value = "5,01";
  await act(async () =>
    amountInput.form.querySelector('[value="withdrawals"]').click(),
  );

  expect(container.querySelector('[role="alert"]').textContent).toContain(
    message,
  );
  expect(container.querySelector("dl").textContent).toContain("5,00 €");
  expect(amountInput.value).toBe("5,01");
});

test("refreshes the outgoing history and both balances after a confirmed transfer", async () => {
  const source = { id: "first", name: "Urlaub", balance: "100.00" };
  const destination = { id: "second", name: "Alltag", balance: "0.00" };
  const firstBooking = {
    destinationId: "second",
    amount: "12.00",
    bookedAt: "2026-12-05T12:00:00Z",
  };
  const latestBooking = {
    ...firstBooking,
    amount: "30.00",
    bookedAt: "2026-12-06T12:00:00Z",
  };
  const fetchMock = vi
    .fn()
    .mockResolvedValueOnce(Response.json([source, destination]))
    .mockResolvedValueOnce(Response.json(source))
    .mockResolvedValueOnce(Response.json([firstBooking]))
    .mockResolvedValueOnce(
      Response.json({
        source: { ...source, balance: "70.00" },
        destination: { ...destination, balance: "30.00" },
      }),
    )
    .mockResolvedValueOnce(Response.json([latestBooking, firstBooking]));
  vi.stubGlobal("fetch", fetchMock);
  await render();
  await act(async () => container.querySelector("li button").click());
  expect(container.querySelector("ol li").textContent).toContain(
    "12,00 € an second",
  );

  const target = container.querySelector("#transfer-destination");
  expect(Array.from(target.options, ({ value }) => value)).toEqual([
    "",
    "second",
  ]);
  target.value = "second";
  container.querySelector("#transfer-amount").value = "30,00";
  await act(async () => target.form.querySelector("button").click());

  expect(fetchMock).toHaveBeenCalledWith("/api/accounts/first/transfers", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ amount: "30.00", destinationId: "second" }),
  });
  const [sourceRow, destinationRow] = container.querySelectorAll("li");
  expect(sourceRow.textContent).toContain("70,00 €");
  expect(destinationRow.textContent).toContain("30,00 €");
  expect(container.querySelector("dl").textContent).toContain("70,00 €");
  expect(fetchMock).toHaveBeenLastCalledWith("/api/accounts/first/transfers", {
    signal: expect.any(AbortSignal),
  });
  const bookings = container.querySelectorAll("ol li");
  expect(bookings).toHaveLength(2);
  expect(bookings[0].textContent).toContain("30,00 € an second");
  expect(bookings[0].querySelector("time").dateTime).toBe(
    latestBooking.bookedAt,
  );
  expect(bookings[1].textContent).toContain("12,00 € an second");
});

test("shows insufficient funds and keeps both balances when a transfer is rejected", async () => {
  const source = { id: "first", name: "Urlaub", balance: "20.00" };
  const destination = { id: "second", name: "Alltag", balance: "5.00" };
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json([source, destination]))
      .mockResolvedValueOnce(Response.json(source))
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(new Response(null, { status: 409 })),
  );
  await render();
  await act(async () => container.querySelector("li button").click());

  const target = container.querySelector("#transfer-destination");
  target.value = "second";
  container.querySelector("#transfer-amount").value = "30,00";
  await act(async () => target.form.querySelector("button").click());

  expect(container.querySelector('[role="alert"]').textContent).toContain(
    "Das verfügbare Guthaben reicht für diese Überweisung nicht aus.",
  );
  const [sourceRow, destinationRow] = container.querySelectorAll("li");
  expect(sourceRow.textContent).toContain("20,00 €");
  expect(destinationRow.textContent).toContain("5,00 €");
  expect(container.textContent).toContain("Keine ausgehenden Überweisungen.");
});

test("keeps the account details visible when the history request fails", async () => {
  const account = { id: "first", name: "Urlaub", balance: "5.00" };
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json([account]))
      .mockResolvedValueOnce(Response.json(account))
      .mockResolvedValueOnce(new Response(null, { status: 503 })),
  );
  await render();
  await act(async () => container.querySelector("li button").click());

  expect(container.querySelector("dl").textContent).toContain("5,00 €");
  expect(container.querySelector('[role="alert"]').textContent).toBe(
    "Überweisungsverlauf konnte nicht geladen werden.",
  );
});
