// Reads the recommend request's body safely (baseline review #4). Route handlers have no size
// limit of their own, so without this a request of any size is read into memory before it's
// checked. The limit is enforced twice: a declared Content-Length over it is refused before
// reading, and the bytes are counted as they arrive, since a request can misstate its size or
// declare none. Only JSON is accepted.

// The largest request a real reader can send is a full taste profile, every list at its cap
// and every text at its length limit: about 22,000 characters, so about 69 KB when every
// character is a three-byte one (Chinese, Japanese, Korean). 96 KB leaves room for that;
// tests/input-limits.test.mts checks it still fits whenever the profile's limits change.
export const MAX_BODY_BYTES = 96 * 1024;

export type BodyRead =
  | { ok: true; body: unknown }
  | { ok: false; status: 400 | 413 | 415; message: string };

export async function readJsonBody(request: Request, maxBytes = MAX_BODY_BYTES): Promise<BodyRead> {
  const type = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  if (type !== "application/json") return { ok: false, status: 415, message: "Send the request as JSON" };

  const tooLarge = { ok: false, status: 413, message: "The request is too large" } as const;
  const declared = request.headers.get("content-length");
  if (declared !== null && Number(declared) > maxBytes) return tooLarge;
  if (!request.body) return { ok: false, status: 400, message: "The request has no body" };

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        return tooLarge;
      }
      chunks.push(value);
    }
  } catch {
    // The sender dropped the connection mid-upload: their fault, not ours, so a 400, not a 500.
    await reader.cancel().catch(() => {});
    return { ok: false, status: 400, message: "The request couldn't be read" };
  }

  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return { ok: true, body: JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) };
  } catch {
    return { ok: false, status: 400, message: "The request isn't valid JSON" };
  }
}
