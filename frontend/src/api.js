function logApiEvent(level, reason, url, options, details = {}) {
  // Log the route shape without account identifiers or query values.
  const route = url
    .split("?")[0]
    .replace(/^\/api\/accounts\/[^/]+(?=\/|$)/, "/api/accounts/{id}");
  console[level]("[Bank API]", {
    reason,
    method: options?.method ?? "GET",
    route,
    ...details,
  });
}

function debugEnabled() {
  try {
    return globalThis.window?.sessionStorage.getItem("bank-api-debug") === "1";
  } catch {
    return false;
  }
}

/** Reads the API response and exposes a displayable error with its request ID when available. */
export async function requestJson(url, options, fallback) {
  const startedAt = debugEnabled() ? performance.now() : null;
  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    if (!options?.signal?.aborted && error?.name !== "AbortError") {
      logApiEvent("warn", "network-error", url, options);
    }
    throw new Error(fallback);
  }

  // Fetch resolves when headers arrive. JSON decoding is outside the timing measurement.
  if (startedAt !== null && !options?.signal?.aborted) {
    logApiEvent("debug", "http-response", url, options, {
      status: response.status,
      durationMs: Math.round(performance.now() - startedAt),
    });
  }

  if (!response.ok) {
    const error = await response.json().catch(() => null);
    if (response.status >= 500 && !options?.signal?.aborted) {
      logApiEvent("error", "server-error", url, options, {
        status: response.status,
        ...(error?.requestId && { requestId: error.requestId }),
      });
    }
    const message = error?.message || error?.detail || fallback;
    const reference = error?.requestId
      ? ` (Request-ID: ${error.requestId})`
      : "";
    throw new Error(message + reference);
  }

  return response.json().catch((error) => {
    if (!options?.signal?.aborted && error?.name !== "AbortError") {
      logApiEvent("error", "invalid-response", url, options, {
        status: response.status,
      });
    }
    throw new Error(fallback);
  });
}
