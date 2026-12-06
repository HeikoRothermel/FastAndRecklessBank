function logApiEvent(level, reason, url, options, details = {}) {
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
