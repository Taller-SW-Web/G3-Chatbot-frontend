// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ListaDevoluciones } from "@/modules/mod-postventa/ui/blocks/ListaDevoluciones";
import { ListaReclamos } from "@/modules/mod-postventa/ui/blocks/ListaReclamos";
import {
  HistorialDevoluciones,
  HistorialReclamos,
  MENSAJE_CREAR_RECLAMO,
  humanizarEstado,
} from "@/modules/mod-postventa/ui/HistorialPostventa";

const push = vi.hoisted(() => vi.fn());
const listarDevoluciones = vi.hoisted(() => vi.fn());
const listarReclamos = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
}));

vi.mock("@/shared/di/container", () => ({
  container: {
    postventa: { listarDevoluciones, listarReclamos },
  },
}));

function renderWithClient(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(cleanup);

describe("HistorialPostventa y bloques", () => {
  it("humaniza badges de estado", () => {
    expect(humanizarEstado("SOLICITADA")).toBe("Recibida");
    expect(humanizarEstado("EN_EVALUACION")).toBe("En revisión");
    expect(humanizarEstado("APROBADA")).toBe("Aprobada");
    expect(humanizarEstado("RECHAZADA")).toBe("Rechazada");
    expect(humanizarEstado("REGISTRADO")).toBe("Recibido");
    expect(humanizarEstado("EN_PROCESO")).toBe("En revisión");
    expect(humanizarEstado("ATENDIDO")).toBe("Respondido");
    expect(humanizarEstado("DERIVADO")).toBe("Derivado a otro equipo");
    expect(humanizarEstado("RESUELTO")).toBe("Resuelto");
    expect(humanizarEstado("")).toBe("—");
    expect(humanizarEstado("OTRO_ESTADO")).toBe("Otro_estado");
  });

  it("HistorialDevoluciones muestra lista con estados humanizados", async () => {
    listarDevoluciones.mockResolvedValueOnce({
      items: [
        {
          devolucionId: "DEV-10",
          pedidoId: "PED-10",
          tipo: "CAMBIO",
          estado: "SOLICITADA",
          motivo: "TALLA_INCORRECTA",
          fechaRegistro: "2026-11-20T10:00:00Z",
          estadoReembolso: null,
        },
      ],
      total: 1,
      page: 1,
      pageSize: 20,
    });

    renderWithClient(<HistorialDevoluciones />);

    expect(await screen.findByText(/DEV-10/)).toBeDefined();
    expect(screen.getByText("Recibida")).toBeDefined();
  });

  it("HistorialDevoluciones dispara MIS_DEVOLUCIONES desde el estado vacío y mantiene fallback sin callback (#253)", async () => {
    const onConsultarAsistente = vi.fn();
    listarDevoluciones.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 });

    const { unmount } = renderWithClient(
      <HistorialDevoluciones onConsultarAsistente={onConsultarAsistente} />
    );

    expect(await screen.findByRole("heading", { name: /SIN SOLICITUDES/i })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /CONSULTAR CON EL ASISTENTE/i }));
    expect(onConsultarAsistente).toHaveBeenCalledWith("MIS_DEVOLUCIONES");
    expect(push).not.toHaveBeenCalled();
    unmount();

    listarDevoluciones.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 });
    const { unmount: unmountBusy } = renderWithClient(
      <HistorialDevoluciones onConsultarAsistente={vi.fn()} chatOcupado />
    );
    expect(await screen.findByRole("heading", { name: /SIN SOLICITUDES/i })).toBeDefined();
    expect(
      (screen.getByRole("button", { name: /CONSULTAR CON EL ASISTENTE/i }) as HTMLButtonElement).disabled
    ).toBe(true);
    unmountBusy();

    listarDevoluciones.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 });
    renderWithClient(<HistorialDevoluciones />);
    expect(await screen.findByRole("heading", { name: /SIN SOLICITUDES/i })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /CONSULTAR CON EL ASISTENTE/i }));
    expect(push).toHaveBeenCalledWith("/");
  });

  it("HistorialDevoluciones muestra error cuando falla la consulta", async () => {
    listarDevoluciones.mockRejectedValueOnce(new Error("Network"));

    renderWithClient(<HistorialDevoluciones />);

    expect(await screen.findByText(/No puedo consultar tus devoluciones/i)).toBeDefined();
  });

  it("HistorialReclamos muestra lista con estados humanizados", async () => {
    listarReclamos.mockResolvedValueOnce({
      items: [
        {
          reclamoId: "REC-20",
          codigoSeguimiento: "REC-20",
          tipo: "RECLAMO",
          estado: "EN_PROCESO",
          motivo: "ATENCION_INADECUADA",
          fechaRegistro: "2026-11-20T10:00:00Z",
          fechaLimiteSLA: "2026-12-10",
        },
      ],
      total: 1,
      page: 1,
      pageSize: 20,
    });

    renderWithClient(<HistorialReclamos />);

    expect(await screen.findByText(/REC-20/)).toBeDefined();
    expect(screen.getByText("En revisión")).toBeDefined();
  });

  it("HistorialReclamos dispara MIS_RECLAMOS desde el estado vacío y mantiene fallback sin callback (#253)", async () => {
    const onConsultarAsistente = vi.fn();
    listarReclamos.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 });

    const { unmount } = renderWithClient(
      <HistorialReclamos onConsultarAsistente={onConsultarAsistente} />
    );

    expect(await screen.findByRole("heading", { name: "NO TIENES RECLAMOS REGISTRADOS" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /CONSULTAR CON EL ASISTENTE/i }));
    expect(onConsultarAsistente).toHaveBeenCalledWith("MIS_RECLAMOS");
    expect(push).not.toHaveBeenCalled();
    unmount();

    listarReclamos.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 });
    const { unmount: unmountBusy } = renderWithClient(
      <HistorialReclamos onConsultarAsistente={vi.fn()} chatOcupado />
    );
    expect(await screen.findByRole("heading", { name: "NO TIENES RECLAMOS REGISTRADOS" })).toBeDefined();
    expect(
      (screen.getByRole("button", { name: /CONSULTAR CON EL ASISTENTE/i }) as HTMLButtonElement).disabled
    ).toBe(true);
    unmountBusy();

    listarReclamos.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 });
    renderWithClient(<HistorialReclamos />);
    expect(await screen.findByRole("heading", { name: "NO TIENES RECLAMOS REGISTRADOS" })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: /CONSULTAR CON EL ASISTENTE/i }));
    expect(push).toHaveBeenCalledWith("/");
  });

  it("HistorialReclamos ofrece crear un reclamo abriendo el chat (frontend#254)", async () => {
    listarReclamos.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 });
    const onPreguntarEnChat = vi.fn();

    renderWithClient(<HistorialReclamos onPreguntarEnChat={onPreguntarEnChat} />);

    fireEvent.click(screen.getByRole("button", { name: "CREAR RECLAMO" }));
    expect(onPreguntarEnChat).toHaveBeenCalledWith(MENSAJE_CREAR_RECLAMO);
    expect(push).not.toHaveBeenCalled();
  });

  it("HistorialReclamos muestra Crear reclamo también con reclamos y lo deshabilita mientras abre el chat", async () => {
    listarReclamos.mockResolvedValueOnce({
      items: [{ codigoSeguimiento: "REC-2026-0007", fechaRegistro: "2026-11-20T10:00:00Z", pedidoId: "PED-1", tipo: "RECLAMO", motivo: "ATENCION_INADECUADA", estado: "REGISTRADO" }],
      total: 1, page: 1, pageSize: 20,
    });

    renderWithClient(<HistorialReclamos onPreguntarEnChat={vi.fn()} chatOcupado />);

    expect(await screen.findByText(/REC-2026-0007/)).toBeDefined();
    expect((screen.getByRole("button", { name: "CREAR RECLAMO" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("HistorialReclamos deja Crear reclamo accesible por teclado, con foco y ancho móvil", async () => {
    listarReclamos.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 });
    const onPreguntarEnChat = vi.fn();

    renderWithClient(<HistorialReclamos onPreguntarEnChat={onPreguntarEnChat} />);

    const boton = screen.getByRole("button", { name: "CREAR RECLAMO" });
    // Botón nativo: alcanzable con Tab y activable con Enter/Space; el icono no
    // contamina el nombre accesible. `w-full` mantiene el área táctil a 320 px.
    expect(boton.tagName).toBe("BUTTON");
    expect(boton.getAttribute("type")).toBe("button");
    expect(boton.className).toContain("w-full");
    expect(boton.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    expect(boton.tabIndex).toBe(0);

    boton.focus();
    expect(document.activeElement).toBe(boton);
    fireEvent.keyDown(boton, { key: "Enter" });
    fireEvent.keyUp(boton, { key: "Enter" });
    fireEvent.click(boton);
    expect(onPreguntarEnChat).toHaveBeenCalledWith(MENSAJE_CREAR_RECLAMO);
  });

  it("HistorialReclamos no muestra Crear reclamo sin apertura de chat inyectada", async () => {
    listarReclamos.mockResolvedValueOnce({ items: [], total: 0, page: 1, pageSize: 20 });

    renderWithClient(<HistorialReclamos />);

    await screen.findByRole("heading", { name: "NO TIENES RECLAMOS REGISTRADOS" });
    expect(screen.queryByRole("button", { name: "CREAR RECLAMO" })).toBeNull();
  });

  it("HistorialReclamos muestra error cuando falla la consulta", async () => {
    listarReclamos.mockRejectedValueOnce(new Error("Network"));

    renderWithClient(<HistorialReclamos />);

    expect(await screen.findByText(/No puedo consultar tus reclamos/i)).toBeDefined();
  });

  it("ListaDevoluciones no renderiza botón cuando no hay onSeleccionar", () => {
    const devoluciones = [
      {
        devolucionId: "DEV-1",
        pedidoId: "PED-1",
        tipo: "CAMBIO",
        estado: "SOLICITADA",
        estadoEtiqueta: "Solicitada",
        motivo: "TALLA_INCORRECTA",
        fecha: "2026-11-20",
      },
    ];

    render(<ListaDevoluciones devoluciones={devoluciones} />);

    expect(screen.getByText(/DEV-1/)).toBeDefined();
    expect(screen.getByText("Talla incorrecta")).toBeDefined();
    expect(screen.queryByText("TALLA_INCORRECTA")).toBeNull();
    expect(screen.queryByRole("button", { name: "VER SOLICITUD" })).toBeNull();
  });

  it("ListaDevoluciones traduce los motivos que devuelve G5", () => {
    const base = {
      pedidoId: "PED-1",
      tipo: "CAMBIO",
      estado: "SOLICITADA",
      estadoEtiqueta: "Solicitada",
      fecha: "2026-11-20",
    };
    render(
      <ListaDevoluciones
        devoluciones={[
          { ...base, devolucionId: "DEV-1", motivo: "OTRO" },
          { ...base, devolucionId: "DEV-2", motivo: "PRODUCTO_DEFECTUOSO" },
        ]}
      />
    );

    expect(screen.getByText("Otro motivo")).toBeDefined();
    expect(screen.getByText("Producto defectuoso")).toBeDefined();
    expect(screen.queryByText("OTRO")).toBeNull();
  });

  it("ListaDevoluciones renderiza botón cuando onSeleccionar está presente y lo activa", () => {
    const devoluciones = [
      {
        devolucionId: "DEV-1",
        pedidoId: "PED-1",
        tipo: "CAMBIO",
        estado: "SOLICITADA",
        estadoEtiqueta: "Solicitada",
        motivo: "TALLA_INCORRECTA",
        fecha: "2026-11-20",
      },
    ];
    const onSeleccionar = vi.fn();

    render(<ListaDevoluciones devoluciones={devoluciones} onSeleccionar={onSeleccionar} />);

    const btn = screen.getByRole("button", { name: "VER SOLICITUD" });
    expect(btn).toBeDefined();
    fireEvent.click(btn);
    expect(onSeleccionar).toHaveBeenCalledWith("DEV-1");
  });

  it("ListaReclamos no renderiza botón cuando no hay onSeleccionar", () => {
    const reclamos = [
      {
        reclamoId: "REC-1",
        codigoSeguimiento: "REC-1",
        tipo: "RECLAMO",
        motivo: "ATENCION_INADECUADA",
        estado: "REGISTRADO",
        estadoEtiqueta: "Registrado",
        fecha: "2026-11-20",
      },
    ];

    render(<ListaReclamos reclamos={reclamos} />);

    expect(screen.getByText(/REC-1/)).toBeDefined();
    expect(screen.queryByRole("button", { name: "VER RECLAMO" })).toBeNull();
  });

  it("ListaReclamos renderiza botón cuando onSeleccionar está presente y lo activa", () => {
    const reclamos = [
      {
        reclamoId: "REC-1",
        codigoSeguimiento: "REC-1",
        tipo: "RECLAMO",
        motivo: "ATENCION_INADECUADA",
        estado: "REGISTRADO",
        estadoEtiqueta: "Registrado",
        fecha: "2026-11-20",
      },
    ];
    const onSeleccionar = vi.fn();

    render(<ListaReclamos reclamos={reclamos} onSeleccionar={onSeleccionar} />);

    expect(screen.getByText("Atención inadecuada")).toBeDefined();
    expect(screen.queryByText("ATENCION_INADECUADA")).toBeNull();
    const btn = screen.getByRole("button", { name: "VER RECLAMO" });
    expect(btn).toBeDefined();
    fireEvent.click(btn);
    expect(onSeleccionar).toHaveBeenCalledWith("REC-1");
    expect(screen.queryByRole("button", { name: /Preguntar en el chat/i })).toBeNull();
  });

  it("HistorialDevoluciones muestra 'Preguntar en el chat' con el mensaje contextual de RN-CNV-31", async () => {
    const onPreguntarEnChat = vi.fn();
    listarDevoluciones.mockResolvedValueOnce({
      items: [
        {
          devolucionId: "DEV-2026-0042",
          pedidoId: "PED-10",
          tipo: "CAMBIO",
          estado: "SOLICITADA",
          motivo: "TALLA_INCORRECTA",
          fechaRegistro: "2026-11-20T10:00:00Z",
          estadoReembolso: null,
        },
      ],
      total: 1,
      page: 1,
      pageSize: 20,
    });

    renderWithClient(<HistorialDevoluciones onPreguntarEnChat={onPreguntarEnChat} />);

    const btn = await screen.findByRole("button", {
      name: /Preguntar en el chat.*DEV-2026-0042/i,
    });
    fireEvent.click(btn);
    expect(onPreguntarEnChat).toHaveBeenCalledWith(
      "Tengo una consulta sobre mi solicitud DEV-2026-0042"
    );
  });

  it("HistorialReclamos muestra 'Preguntar en el chat' con el mensaje contextual de RN-CNV-31", async () => {
    const onPreguntarEnChat = vi.fn();
    listarReclamos.mockResolvedValueOnce({
      items: [
        {
          reclamoId: "REC-2026-0042",
          codigoSeguimiento: "REC-2026-0042",
          tipo: "RECLAMO",
          estado: "EN_PROCESO",
          motivo: "ATENCION_INADECUADA",
          fechaRegistro: "2026-11-20T10:00:00Z",
          fechaLimiteSLA: "2026-12-10",
        },
      ],
      total: 1,
      page: 1,
      pageSize: 20,
    });

    renderWithClient(<HistorialReclamos onPreguntarEnChat={onPreguntarEnChat} />);

    const btn = await screen.findByRole("button", {
      name: /Preguntar en el chat.*REC-2026-0042/i,
    });
    fireEvent.click(btn);
    expect(onPreguntarEnChat).toHaveBeenCalledWith(
      "Tengo una consulta sobre mi reclamo REC-2026-0042"
    );
  });

  it("ListaDevoluciones y ListaReclamos ocultan 'Preguntar en el chat' sin callback y lo deshabilitan si chatOcupado", () => {
    const { unmount } = render(
      <ListaDevoluciones
        devoluciones={[
          {
            devolucionId: "DEV-1",
            pedidoId: "PED-1",
            tipo: "CAMBIO",
            estado: "SOLICITADA",
            estadoEtiqueta: "Solicitada",
            motivo: "TALLA_INCORRECTA",
            fecha: "2026-11-20",
          },
        ]}
        onPreguntarEnChat={vi.fn()}
        chatOcupado
      />
    );
    expect(
      (screen.getByRole("button", { name: /Preguntar en el chat.*DEV-1/i }) as HTMLButtonElement).disabled
    ).toBe(true);
    unmount();

    render(
      <ListaReclamos
        reclamos={[
          {
            codigoSeguimiento: "REC-1",
            tipo: "RECLAMO",
            motivo: "ATENCION_INADECUADA",
            estado: "REGISTRADO",
            estadoEtiqueta: "Registrado",
            fecha: "2026-11-20",
          },
        ]}
        onPreguntarEnChat={vi.fn()}
        chatOcupado
      />
    );
    expect(
      (screen.getByRole("button", { name: /Preguntar en el chat.*REC-1/i }) as HTMLButtonElement).disabled
    ).toBe(true);
  });
});
