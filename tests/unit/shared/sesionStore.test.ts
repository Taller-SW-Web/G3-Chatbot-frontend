// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import {
  useChatStore,
  partializeChatStore,
  migrateChatStore,
  mergeChatStore,
} from "@/shared/auth/chatStore";
import { queryClient } from "@/shared/di/queryClient";

function reset() {
  useChatStore.setState({
    accessToken: null,
    expiraEn: null,
    cliente: null,
    accionPendiente: null,
  });
}

describe("chatStore session (SPEC-03)", () => {
  beforeEach(reset);

  it("applySession stores the token and its expiry", () => {
    const before = Date.now();
    useChatStore.getState().applySession("token-1", 900);
    const s = useChatStore.getState();
    expect(s.accessToken).toBe("token-1");
    expect(s.expiraEn).toBeGreaterThanOrEqual(before + 900 * 1000);
  });

  it("isTokenExpiringSoon is true inside the refresh margin", () => {
    useChatStore.getState().applySession("token-1", 30);
    expect(useChatStore.getState().isTokenExpiringSoon()).toBe(true);
  });

  it("isTokenExpiringSoon is false without a token", () => {
    expect(useChatStore.getState().isTokenExpiringSoon()).toBe(false);
  });

  it("logout clears the session and pending action", () => {
    const s = useChatStore.getState();
    s.applySession("token-1", 900);
    s.setCliente({ nombreCompleto: "Ana", correo: "a@b.pe", celularVerificado: true });
    s.setAccionPendiente("/checkout");

    useChatStore.getState().logout();

    const after = useChatStore.getState();
    expect(after.accessToken).toBeNull();
    expect(after.cliente).toBeNull();
    expect(after.accionPendiente).toBeNull();
  });

  it("logout drops user-scoped cached queries but keeps the public catalog", () => {
    queryClient.setQueryData(["pedidos"], [1]);
    queryClient.setQueryData(["catalogo", "ofertas"], [2]);
    useChatStore.getState().logout();
    expect(queryClient.getQueryData(["pedidos"])).toBeUndefined();
    expect(queryClient.getQueryData(["catalogo", "ofertas"])).toEqual([2]);
  });

  describe("Minimización de datos y no persistencia de PII (Issue #210)", () => {
    it("partialize no persiste cliente ni ultimoPedido en localStorage", () => {
      const estadoCompleto = {
        ...useChatStore.getState(),
        accessToken: "jwt-test-token",
        expiraEn: 1732800000000,
        chatSid: "sid-anonimo-123",
        cliente: {
          id: "cli-99",
          nombreCompleto: "Diego Arevalo",
          correo: "diego@test.pe",
          celular: "987654321",
          celularEnmascarado: "*** *** 321",
          celularVerificado: true,
        },
        ultimoPedido: {
          orderId: "PED-2026-99999",
          total: 250.0,
          subtotal: 235.0,
          costoEnvio: 15.0,
          lineas: [{ nombre: "Zapatilla Runner", cantidad: 1, precio: 235.0 }],
          direccion: "Av. Javier Prado 1234",
          distrito: "San Isidro",
          nombre: "Diego Arevalo",
          tarjetaMarca: "Visa",
          tarjetaLast4: "4321",
          correoEnmascarado: "d***@test.pe",
        },
      };

      const persistido = partializeChatStore(estadoCompleto) as Record<string, unknown>;

      expect(persistido.accessToken).toBe("jwt-test-token");
      expect(persistido.chatSid).toBe("sid-anonimo-123");
      expect(persistido.cliente).toBeUndefined();
      expect(persistido.ultimoPedido).toBeUndefined();

      const serializado = JSON.stringify(persistido);
      expect(serializado).not.toContain("Diego Arevalo");
      expect(serializado).not.toContain("diego@test.pe");
      expect(serializado).not.toContain("987654321");
      expect(serializado).not.toContain("Av. Javier Prado");
      expect(serializado).not.toContain("4321");
      expect(serializado).not.toContain("PED-2026-99999");
    });

    it("migrate y merge eliminan cliente y ultimoPedido si existían previamente en almacenamiento", () => {
      const almacenadoPrevio = {
        accessToken: "token-previo",
        cliente: { nombreCompleto: "Antiguo Usuario", correo: "antiguo@test.pe" },
        ultimoPedido: { orderId: "PED-VIEJO", direccion: "Calle Antigua 1" },
        mensajes: [{ texto: "hola" }],
      };

      const migrado = migrateChatStore(almacenadoPrevio) as Record<string, unknown>;
      expect(migrado.cliente).toBeUndefined();
      expect(migrado.ultimoPedido).toBeUndefined();
      expect(migrado.mensajes).toBeUndefined();

      const estadoBase = useChatStore.getState();
      const fusionado = mergeChatStore(almacenadoPrevio, estadoBase) as Record<string, unknown>;
      expect(fusionado.cliente).toBeNull();
      expect(fusionado.ultimoPedido).toBeNull();
    });
  });
});
