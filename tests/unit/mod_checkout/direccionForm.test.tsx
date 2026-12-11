// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DireccionForm } from "@/modules/mod-checkout/ui/forms/DireccionForm";
import { useChatStore } from "@/shared/auth/chatStore";

beforeEach(() => useChatStore.setState({ cliente: null }));
afterEach(() => cleanup());

it("muestra solo los errores de los campos tocados", async () => {
  render(<DireccionForm onValid={vi.fn()} />);
  const nombre = screen.getByLabelText("Nombre completo");
  fireEvent.change(nombre, { target: { value: "Ma" } });
  expect(screen.queryByText("Elige distrito")).toBeNull();
  expect(screen.queryByText("El DNI tiene 8 dígitos")).toBeNull();
  expect(screen.queryByText("Requerido")).toBeNull();

  fireEvent.blur(nombre);
  expect(await screen.findByText("Requerido")).toBeDefined();
  expect(nombre.getAttribute("aria-invalid")).toBe("true");
  expect(nombre.getAttribute("aria-describedby")).toBe("direccion-nombre-error");
  expect(screen.queryByText("Elige distrito")).toBeNull();
});

it("avisa al padre cuando una dirección válida deja de serlo", async () => {
  const onValid = vi.fn();
  render(<DireccionForm onValid={onValid} />);
  fireEvent.change(screen.getByLabelText("Nombre completo"), { target: { value: "Ana Pérez" } });
  fireEvent.change(screen.getByLabelText("Dirección exacta"), { target: { value: "Av. Arequipa 123" } });
  fireEvent.change(screen.getByLabelText("Distrito de entrega"), { target: { value: "Miraflores" } });
  fireEvent.change(screen.getByLabelText("Número de documento"), { target: { value: "12345678" } });
  await waitFor(() => expect(onValid).toHaveBeenLastCalledWith(expect.objectContaining({ docNum: "12345678" })));

  fireEvent.change(screen.getByLabelText("Dirección exacta"), { target: { value: "" } });
  await waitFor(() => expect(onValid).toHaveBeenLastCalledWith(null));
});

it("precarga el nombre y tipo del perfil sin copiar el documento enmascarado", () => {
  useChatStore.setState({ cliente: {
    nombreCompleto: "Ana Pérez", correo: "ana@test.pe", celularVerificado: true,
    tipoDocumento: "DNI", ultimoDocumento: { tipo: "RUC", numeroEnmascarado: "*******1234" },
  } });
  render(<DireccionForm onValid={vi.fn()} />);
  expect((screen.getByLabelText("Nombre completo") as HTMLInputElement).value).toBe("Ana Pérez");
  expect((screen.getByLabelText("Tipo de documento") as HTMLSelectElement).value).toBe("RUC");
  const numero = screen.getByLabelText("Número de documento") as HTMLInputElement;
  expect(numero.value).toBe("");
  expect(numero.inputMode).toBe("numeric");
  expect(numero.maxLength).toBe(11);
  expect((screen.getByLabelText("Dirección exacta") as HTMLInputElement).autocomplete).toBe("street-address");
});

it("revalida un número tocado al cambiar el tipo de documento", async () => {
  render(<DireccionForm onValid={vi.fn()} />);
  const numero = screen.getByLabelText("Número de documento") as HTMLInputElement;
  fireEvent.change(numero, { target: { value: "12345678" } });
  fireEvent.blur(numero);
  fireEvent.change(screen.getByLabelText("Tipo de documento"), { target: { value: "RUC" } });
  expect(await screen.findByText("El RUC tiene 11 dígitos")).toBeDefined();
  expect(numero.maxLength).toBe(11);
  fireEvent.change(screen.getByLabelText("Tipo de documento"), { target: { value: "CE" } });
  expect(numero.inputMode).toBe("text");
  expect(numero.maxLength).toBe(20);
});

it("prellena los campos con la dirección guardada y muestra aviso con opción de cambiar", () => {
  const direccionGuardada = {
    nombre: "Carlos Ramos",
    direccion: "Av. Larco 1234, dpto. 502",
    distrito: "Miraflores",
    referencia: "Cerca al parque",
    docTipo: "DNI" as const,
    docNum: "72458912",
  };
  render(<DireccionForm onValid={vi.fn()} direccionGuardada={direccionGuardada} />);

  expect((screen.getByLabelText("Nombre completo") as HTMLInputElement).value).toBe("Carlos Ramos");
  expect((screen.getByLabelText("Dirección exacta") as HTMLInputElement).value).toBe("Av. Larco 1234, dpto. 502");
  expect((screen.getByLabelText("Distrito de entrega") as HTMLSelectElement).value).toBe("Miraflores");
  expect(screen.getByTestId("aviso-direccion-guardada")).toBeDefined();
  expect(screen.getByText("Usando tu dirección guardada")).toBeDefined();
  expect(screen.getByRole("button", { name: "Cambiar" })).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: "Cambiar" }));
  expect((screen.getByLabelText("Dirección exacta") as HTMLInputElement).value).toBe("");
  expect((screen.getByLabelText("Distrito de entrega") as HTMLSelectElement).value).toBe("");
  expect(screen.queryByTestId("aviso-direccion-guardada")).toBeNull();
});

it("cliente sin dirección guardada mantiene los campos vacíos y no muestra aviso de guardada", () => {
  render(<DireccionForm onValid={vi.fn()} />);

  expect((screen.getByLabelText("Dirección exacta") as HTMLInputElement).value).toBe("");
  expect((screen.getByLabelText("Distrito de entrega") as HTMLSelectElement).value).toBe("");
  expect(screen.queryByTestId("aviso-direccion-guardada")).toBeNull();
});

it("muestra el aviso cuando Seguridad falla al guardar la dirección", () => {
  render(
    <DireccionForm
      onValid={vi.fn()}
      avisoDireccion="No pudimos guardar tu dirección para la próxima vez"
    />
  );

  const aviso = screen.getByTestId("aviso-direccion-seguridad");
  expect(aviso).toBeDefined();
  expect(aviso.textContent).toContain("No pudimos guardar tu dirección para la próxima vez");
});

it("prellena documento y dirección desde checkout.summary (SPEC-12 :89-91, :104-107)", () => {
  const summary = {
    contacto: {
      tipoDocumento: "DNI",
      numeroDocumento: "72458912",
    },
    direccion: {
      destinatario: "Carlos Ramos",
      direccion: "Av. Larco 1234, dpto. 502",
      distrito: "Miraflores",
      referencia: "Cerca al parque",
    },
  };
  render(<DireccionForm onValid={vi.fn()} summary={summary} />);

  expect((screen.getByLabelText("Nombre completo") as HTMLInputElement).value).toBe("Carlos Ramos");
  expect((screen.getByLabelText("Dirección exacta") as HTMLInputElement).value).toBe("Av. Larco 1234, dpto. 502");
  expect((screen.getByLabelText("Distrito de entrega") as HTMLSelectElement).value).toBe("Miraflores");
  expect((screen.getByLabelText("Tipo de documento") as HTMLSelectElement).value).toBe("DNI");
  expect((screen.getByLabelText("Número de documento") as HTMLInputElement).value).toBe("72458912");
  expect(screen.getByTestId("aviso-direccion-guardada")).toBeDefined();
});

it("ofrece los 50 distritos del ubigeo y resuelve departamento y provincia (RN-CHK-03)", () => {
  render(<DireccionForm onValid={vi.fn()} />);
  const select = screen.getByLabelText("Distrito de entrega") as HTMLSelectElement;

  // 50 distritos + la opción vacía "Elige un distrito".
  expect(select.querySelectorAll("option")).toHaveLength(51);
  expect(screen.getByRole("option", { name: "Barranco" })).toBeDefined();
  expect(screen.getByRole("option", { name: "Comas" })).toBeDefined();
  expect(screen.getByRole("option", { name: "Ventanilla" })).toBeDefined();
  expect(screen.queryByTestId("direccion-ubicacion")).toBeNull();

  fireEvent.change(select, { target: { value: "Barranco" } });
  expect(screen.getByTestId("direccion-ubicacion").textContent).toBe("Lima · Lima");

  fireEvent.change(select, { target: { value: "La Punta" } });
  expect(screen.getByTestId("direccion-ubicacion").textContent).toBe("Callao · Callao");
});

it("publica destinatario, dirección y distrito sin esperar el documento (RN-CHK-03)", async () => {
  const onValid = vi.fn();
  const onDireccionValid = vi.fn();

  render(<DireccionForm onValid={onValid} onDireccionValid={onDireccionValid} />);
  fireEvent.change(screen.getByLabelText("Nombre completo"), { target: { value: "Ana Pérez" } });
  fireEvent.change(screen.getByLabelText("Dirección exacta"), { target: { value: "Av. Arequipa 123" } });
  fireEvent.change(screen.getByLabelText("Distrito de entrega"), { target: { value: "Barranco" } });

  await waitFor(() =>
    expect(onDireccionValid).toHaveBeenLastCalledWith(
      expect.objectContaining({
        nombre: "Ana Pérez",
        direccion: "Av. Arequipa 123",
        distrito: "Barranco",
      })
    )
  );
  // El documento sigue pendiente: el pago no se habilita.
  expect(onValid).toHaveBeenLastCalledWith(null);

  fireEvent.change(screen.getByLabelText("Número de documento"), { target: { value: "12345678" } });
  await waitFor(() => expect(onValid).toHaveBeenLastCalledWith(expect.objectContaining({ docNum: "12345678" })));
});

it("no muestra errores de validación al montar vacío ni tras pulsar Cambiar antes de interactuar (#248)", () => {
  render(
    <DireccionForm
      onValid={vi.fn()}
      direccionesGuardadas={[
        {
          id: "dir-1",
          destinatario: "Carlos Ramos",
          direccion: "Av. Larco 1234",
          distrito: "Miraflores",
          referencia: "Frente al parque",
          predeterminada: true,
        },
      ]}
    />
  );

  expect(screen.queryByText("Dirección exacta requerida")).toBeNull();
  expect(screen.queryByText("Elige distrito")).toBeNull();
  expect(screen.queryByText("El DNI tiene 8 dígitos")).toBeNull();
  expect(screen.queryByText("Requerido")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: "Cambiar" }));
  expect((screen.getByLabelText("Dirección exacta") as HTMLInputElement).value).toBe("");
  expect(screen.queryByText("Dirección exacta requerida")).toBeNull();
  expect(screen.queryByText("Elige distrito")).toBeNull();
});

it("permite elegir entre varias direcciones guardadas y mantiene los campos editables (#248)", async () => {
  const direcciones = [
    {
      id: "dir-casa",
      etiqueta: "Casa",
      destinatario: "Ana Pérez",
      direccion: "Calle Los Pinos 456",
      distrito: "San Isidro",
      referencia: "Edificio azul",
      predeterminada: false,
    },
    {
      id: "dir-oficina",
      etiqueta: "Oficina",
      destinatario: "Ana Pérez",
      direccion: "Av. Pardo 789",
      distrito: "Miraflores",
      referencia: "Piso 4",
      predeterminada: true,
    },
  ];
  render(
    <DireccionForm
      onValid={vi.fn()}
      direccionesGuardadas={direcciones}
      documentoPrevio={{ tipo: "DNI", numero: "72458912" }}
    />
  );

  // Predeterminada seleccionada inicialmente
  expect((screen.getByLabelText("Dirección exacta") as HTMLInputElement).value).toBe("Av. Pardo 789");
  expect((screen.getByLabelText("Distrito de entrega") as HTMLSelectElement).value).toBe("Miraflores");
  expect((screen.getByLabelText("Número de documento") as HTMLInputElement).value).toBe("72458912");

  const selector = screen.getByLabelText("Elegir dirección guardada") as HTMLSelectElement;
  expect(selector.value).toBe("dir-oficina");

  fireEvent.change(selector, { target: { value: "dir-casa" } });
  await waitFor(() => {
    expect((screen.getByLabelText("Dirección exacta") as HTMLInputElement).value).toBe("Calle Los Pinos 456");
    expect((screen.getByLabelText("Distrito de entrega") as HTMLSelectElement).value).toBe("San Isidro");
  });

  // Sigue siendo editable
  fireEvent.change(screen.getByLabelText("Dirección exacta"), { target: { value: "Calle Los Pinos 999" } });
  expect((screen.getByLabelText("Dirección exacta") as HTMLInputElement).value).toBe("Calle Los Pinos 999");
});
