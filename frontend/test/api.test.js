import { afterEach, expect, test, vi } from "vitest";
import { requestJson } from "../src/api.js";

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

test("debug mode traces successful and rejected HTTP responses without request data", async () => {
  const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("window", {
    sessionStorage: {
      getItem: (key) => (key === "bank-api-debug" ? "1" : null),
    },
  });
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        Response.json({ balance: "35.00" }, { status: 201 }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 500 })),
  );
  const url = "/api/accounts/private-id/deposits?target=private-target";
  const options = { method: "POST", body: '{"amount":"35.00"}' };

  await expect(requestJson(url, options, "Fallback")).resolves.toEqual({
    balance: "35.00",
  });
  await expect(requestJson(url, options, "Fallback")).rejects.toThrow(
    "Fallback",
  );

  for (const [index, status] of [201, 500].entries()) {
    expect(debug).toHaveBeenNthCalledWith(index + 1, "[Bank API]", {
      reason: "http-response",
      method: "POST",
      route: "/api/accounts/{id}/deposits",
      status,
      durationMs: expect.any(Number),
    });
  }
  expect(debug).toHaveBeenCalledTimes(2);
  expect(error).toHaveBeenCalledExactlyOnceWith("[Bank API]", {
    reason: "server-error",
    method: "POST",
    route: "/api/accounts/{id}/deposits",
    status: 500,
  });
});

test("logs server failures with a sanitized route and the request ID", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { detail: "Unerwarteter Fehler", requestId: "request-42" },
          { status: 500 },
        ),
      ),
  );

  await expect(
    requestJson(
      "/api/accounts/private-id/transfers?destinationId=private-target",
      { method: "POST", body: '{"amount":"35.00"}' },
      "Fallback",
    ),
  ).rejects.toThrow("Unerwarteter Fehler (Request-ID: request-42)");

  expect(log).toHaveBeenCalledExactlyOnceWith("[Bank API]", {
    reason: "server-error",
    method: "POST",
    route: "/api/accounts/{id}/transfers",
    status: 500,
    requestId: "request-42",
  });
});

test("warns about a network failure without logging the original exception", async () => {
  const log = vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.stubGlobal(
    "fetch",
    vi.fn().mockRejectedValue(new Error("internal network detail")),
  );

  await expect(requestJson("/api/accounts", {}, "Fallback")).rejects.toThrow(
    "Fallback",
  );

  expect(log).toHaveBeenCalledExactlyOnceWith("[Bank API]", {
    reason: "network-error",
    method: "GET",
    route: "/api/accounts",
  });
});

test("logs a proxy failure even when no request ID is available", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
  );

  await expect(
    requestJson("/api/accounts", { method: "POST" }, "Fallback"),
  ).rejects.toThrow("Fallback");
  expect(log).toHaveBeenCalledExactlyOnceWith("[Bank API]", {
    reason: "server-error",
    method: "POST",
    route: "/api/accounts",
    status: 500,
  });
});

test("logs an unexpected non-JSON success response", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("<html>")));

  await expect(requestJson("/api/accounts", {}, "Fallback")).rejects.toThrow(
    "Fallback",
  );

  expect(log).toHaveBeenCalledExactlyOnceWith("[Bank API]", {
    reason: "invalid-response",
    method: "GET",
    route: "/api/accounts",
    status: 200,
  });
});

test("keeps successful requests, business rejections, and cancellations out of the console", async () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  const error = vi.spyOn(console, "error").mockImplementation(() => {});
  const debug = vi.spyOn(console, "debug").mockImplementation(() => {});
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(Response.json([]))
      .mockResolvedValueOnce(
        Response.json({ detail: "Insufficient funds" }, { status: 409 }),
      )
      .mockRejectedValueOnce(new DOMException("Aborted", "AbortError")),
  );

  await expect(requestJson("/api/accounts", {}, "Fallback")).resolves.toEqual(
    [],
  );
  await expect(
    requestJson("/api/accounts/id/withdrawals", { method: "POST" }, "Fallback"),
  ).rejects.toThrow("Insufficient funds");
  await expect(requestJson("/api/accounts", {}, "Fallback")).rejects.toThrow(
    "Fallback",
  );

  expect(warn).not.toHaveBeenCalled();
  expect(error).not.toHaveBeenCalled();
  expect(debug).not.toHaveBeenCalled();
});
