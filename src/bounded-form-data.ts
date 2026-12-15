export async function boundedFormData(req: Request, maxBytes: number): Promise<FormData> {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) {
    throw new Error("invalid_multipart_limit");
  }

  const declaredLength = req.headers.get("content-length");
  if (declaredLength !== null) {
    const parsedLength = Number(declaredLength);
    if (Number.isFinite(parsedLength) && parsedLength > maxBytes) {
      throw new Error("kyc_upload_too_large");
    }
  }

  if (!req.body) throw new Error("invalid_multipart_form_data");

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  try {
    while (true) {
      const part = await reader.read();
      if (part.done) break;
      if (!part.value) continue;

      totalBytes += part.value.byteLength;
      if (totalBytes > maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // The size limit remains the authoritative result.
        }
        throw new Error("kyc_upload_too_large");
      }
      chunks.push(part.value);
    }
  } catch (error) {
    try {
      await reader.cancel();
    } catch {
      // Preserve the original stream error.
    }
    throw error;
  } finally {
    try {
      reader.releaseLock();
    } catch {
      // The reader may already have been cancelled and released.
    }
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const headers = new Headers(req.headers);
  headers.delete("content-length");

  try {
    return await new Request(req.url, {
      method: "POST",
      headers,
      body
    }).formData();
  } catch {
    throw new Error("invalid_multipart_form_data");
  }
}
