import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { config, middleware } from "@/middleware";
import {
  applyGatewayApiKeyHeader,
  GATEWAY_API_KEY_HEADER,
  resolveGatewayApiKey,
} from "@/shared/config/gatewayApiKey";

describe("gatewayApiKey & Next.js middleware (#234)", () => {
  const originalKey = process.env.GATEWAY_API_KEY;

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.GATEWAY_API_KEY;
    } else {
      process.env.GATEWAY_API_KEY = originalKey;
    }
  });

  it("resolveGatewayApiKey devuelve undefined cuando falta o son solo espacios", () => {
    expect(resolveGatewayApiKey({})).toBeUndefined();
    expect(resolveGatewayApiKey({ GATEWAY_API_KEY: "   " })).toBeUndefined();
    expect(resolveGatewayApiKey({ GATEWAY_API_KEY: "  konnect-key-123  " })).toBe(
      "konnect-key-123",
    );
  });

  it("applyGatewayApiKeyHeader inyecta apikey y sobrescribe cualquier valor enviado por el cliente", () => {
    const incoming = new Headers({
      accept: "application/json",
      apikey: "spoofed-client-key",
    });

    const withoutEnv = applyGatewayApiKeyHeader(incoming, {});
    expect(withoutEnv).toBeNull();

    const updated = applyGatewayApiKeyHeader(incoming, {
      GATEWAY_API_KEY: "real-konnect-key",
    });
    expect(updated).not.toBeNull();
    expect(updated?.get(GATEWAY_API_KEY_HEADER)).toBe("real-konnect-key");
    expect(updated?.get("accept")).toBe("application/json");
  });

  it("middleware propaga apikey al upstream solo cuando GATEWAY_API_KEY está configurada", () => {
    delete process.env.GATEWAY_API_KEY;
    const reqNoKey = new NextRequest("https://app.example.com/api/v1/catalogo/productos");
    const resNoKey = middleware(reqNoKey);
    expect(resNoKey.headers.get("x-middleware-request-apikey")).toBeNull();

    process.env.GATEWAY_API_KEY = "prod-konnect-key";
    const reqWithKey = new NextRequest("https://app.example.com/api/v1/catalogo/productos", {
      headers: { apikey: "client-attempt" },
    });
    const resWithKey = middleware(reqWithKey);
    expect(resWithKey.headers.get("x-middleware-request-apikey")).toBe("prod-konnect-key");
    // Nunca expone la clave en headers de respuesta al navegador.
    expect(resWithKey.headers.get("apikey")).toBeNull();
  });

  it("matcher cubre solo /api/v1/:path* y deja fuera rutas locales como /api/csp-report", () => {
    expect(config.matcher).toEqual(["/api/v1/:path*"]);
  });
});
