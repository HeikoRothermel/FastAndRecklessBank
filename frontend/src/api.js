export async function requestJson(url, options, fallback) {
  let response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new Error(fallback);
  }

  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const message = error?.message || error?.detail || fallback;
    const reference = error?.requestId
      ? ` (Request-ID: ${error.requestId})`
      : "";
    throw new Error(message + reference);
  }

  return response.json().catch(() => {
    throw new Error(fallback);
  });
}
