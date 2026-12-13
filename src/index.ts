export interface Env {
  DB?: D1Database;
  KYC_DOCUMENTS?: R2Bucket;
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      "referrer-policy": "no-referrer",
      "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
    },
  });

const notReady = (feature: string): Response =>
  json({
    error: "service_not_configured",
    feature,
    message: "This capability is not enabled. Required infrastructure and security controls must be configured first.",
  }, 503);

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
      return json({
        service: "cape-oreo-investments-api",
        status: "ok",
        version: "0.1.0",
        capabilities: {
          databaseConfigured: Boolean(env.DB),
          privateDocumentStorageConfigured: Boolean(env.KYC_DOCUMENTS),
          kyc: "disabled_until_auth_and_storage_are_configured",
          deposits: "disabled",
          withdrawals: "disabled",
        },
      });
    }

    if (url.pathname.startsWith("/api/v1/kyc")) {
      if (!env.DB || !env.KYC_DOCUMENTS) return notReady("kyc");
      return notReady("kyc_authentication_and_admin_workflow");
    }

    if (
      url.pathname.startsWith("/api/v1/deposits") ||
      url.pathname.startsWith("/api/v1/withdrawals") ||
      url.pathname.startsWith("/api/v1/wallet")
    ) {
      return notReady("wallet_operations");
    }

    return json({ error: "not_found" }, 404);
  },
};
