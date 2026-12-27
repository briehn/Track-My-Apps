// Only for URLs built from the fixed API origins in the source adapters.
// User-supplied destinations must go through safe-public-html-fetch instead.
export async function fetchFixedApiJson(url: URL, on404: "reject" | "read" | "skip" = "reject") {
  const response = await fetch(url, {
    cache: "no-store",
    credentials: "omit",
    headers: { Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
  const { body, headers, status } = response;
  if (status === 404 && on404 === "skip") {
    await body?.cancel();
    return { status, json: undefined };
  }
  const maxBytes = 1_000_000;
  const mediaType = headers.get("content-type")?.split(";", 1)[0].trim().toLowerCase();
  if (
    (!response.ok && !(status === 404 && on404 === "read")) ||
    mediaType !== "application/json" ||
    Number(headers.get("content-length")) > maxBytes ||
    !body
  ) {
    await body?.cancel();
    throw new Error("Unexpected posting response.");
  }

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maxBytes) {
        await reader.cancel();
        throw new Error("Posting response too large.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const json: unknown = JSON.parse(new TextDecoder().decode(Buffer.concat(chunks)));
  return { status, json };
}
