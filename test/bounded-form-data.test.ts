import { describe, expect, it } from "vitest";
import { boundedFormData } from "../src/bounded-form-data";

describe("bounded KYC multipart parser", () => {
  it("parses a valid multipart body within the byte limit", async () => {
    const form = new FormData();
    form.set("document_country", "NG");
    form.set("document_type", "passport");
    form.set(
      "id_front",
      new File([new Uint8Array([0xff, 0xd8, 0xff, 0x00])], "front.jpg", { type: "image/jpeg" })
    );

    const request = new Request("https://example.test/api/v1/kyc", {
      method: "POST",
      body: form
    });

    const parsed = await boundedFormData(request, 1024 * 1024);
    expect(parsed.get("document_country")).toBe("NG");
    expect(parsed.get("document_type")).toBe("passport");
    const file = parsed.get("id_front");
    expect(file).toBeInstanceOf(File);
    expect((file as File).type).toBe("image/jpeg");
    expect((file as File).size).toBe(4);
  });

  it("rejects an oversized stream when Content-Length is absent", async () => {
    const request = new Request("https://example.test/api/v1/kyc", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=test-boundary" },
      body: new Uint8Array(256)
    });

    expect(request.headers.has("content-length")).toBe(false);
    await expect(boundedFormData(request, 128)).rejects.toThrow("kyc_upload_too_large");
  });

  it("rejects a declared oversized body before parsing", async () => {
    const request = new Request("https://example.test/api/v1/kyc", {
      method: "POST",
      headers: {
        "content-type": "multipart/form-data; boundary=test-boundary",
        "content-length": "1000"
      },
      body: "small"
    });

    await expect(boundedFormData(request, 128)).rejects.toThrow("kyc_upload_too_large");
  });

  it("rejects malformed multipart data with a stable error", async () => {
    const request = new Request("https://example.test/api/v1/kyc", {
      method: "POST",
      headers: { "content-type": "multipart/form-data; boundary=broken" },
      body: "not a multipart body"
    });

    await expect(boundedFormData(request, 1024)).rejects.toThrow("invalid_multipart_form_data");
  });
});
