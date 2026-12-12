"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useChatStore } from "@/shared/auth/chatStore";
import type { TipoDocumento } from "@/shared/auth/Cliente";
import {
  direccionEnvioSchema,
  direccionSchema,
  type DireccionEnvioInput,
  type DireccionInput,
} from "@/modules/mod-checkout/domain/schemas/direccion.schema";
import { DISTRITOS, resolverUbicacion } from "@/modules/mod-checkout/domain/ubicaciones";
import type { DireccionGuardadaDTO } from "@/modules/mod-checkout/ports/checkoutPort";
import type { UltimoDocumentoCheckout } from "@/modules/mod-checkout/application/lastCheckoutDocument";

const tiposDocumento: TipoDocumento[] = ["DNI", "RUC", "CE", "PASAPORTE"];

function tipoValido(value: unknown): value is TipoDocumento {
  return typeof value === "string" && tiposDocumento.includes(value as TipoDocumento);
}

/** SPEC-12,14 documento A14 */
export type DireccionGuardadaInput = {
  nombre?: string;
  direccion?: string;
  distrito?: string;
  referencia?: string;
  docTipo?: TipoDocumento;
  docNum?: string;
};

export function DireccionForm({
  onValid,
  onDireccionValid,
  guardarDireccion = false,
  onGuardarChange,
  summary,
  direccionGuardada,
  direccionesGuardadas = [],
  documentoPrevio = null,
  avisoDireccion,
}: {
  onValid: (d: DireccionInput | null) => void;
  /** SPEC-12 Req. 4: destinatario, dirección y distrito apenas son válidos (cotización). */
  onDireccionValid?: (d: DireccionEnvioInput | null) => void;
  /** SPEC-12: el cliente decide si la dirección queda guardada en su perfil. */
  guardarDireccion?: boolean;
  onGuardarChange?: (guardar: boolean) => void;
  /** SPEC-12: snapshot del checkout con contacto y dirección previa. */
  summary?: Record<string, unknown> | null;
  /** SPEC-12: dirección predeterminada o guardada para prellenar. */
  direccionGuardada?: DireccionGuardadaInput | null;
  /** SPEC-12: direcciones guardadas del cliente devueltas por GET /direcciones. */
  direccionesGuardadas?: DireccionGuardadaDTO[];
  /** SPEC-12 (RN-CHK-02): último documento usado en checkout durante la sesión. */
  documentoPrevio?: UltimoDocumentoCheckout | null;
  /** SPEC-12: aviso cuando Seguridad falla al guardar la dirección. */
  avisoDireccion?: string | null;
}) {
  const cliente = useChatStore((s) => s.cliente);
  const tipoPerfil = tipoValido(cliente?.ultimoDocumento?.tipo)
    ? cliente.ultimoDocumento.tipo
    : tipoValido(cliente?.tipoDocumento) ? cliente.tipoDocumento : undefined;

  // SPEC-12 :89-91: El documento del cliente se prellena desde checkout.summary.contacto
  // del pedido anterior, nunca del perfil de Seguridad.
  const summaryContacto = (summary?.contacto ?? {}) as Record<string, unknown>;
  const docTipoSummary = tipoValido(summaryContacto.tipoDocumento)
    ? (summaryContacto.tipoDocumento as TipoDocumento)
    : tipoValido(summaryContacto.docTipo)
      ? (summaryContacto.docTipo as TipoDocumento)
      : undefined;
  const docNumSummary =
    typeof summaryContacto.numeroDocumento === "string"
      ? summaryContacto.numeroDocumento
      : typeof summaryContacto.docNum === "string"
        ? summaryContacto.docNum
        : undefined;

  const defaultSaved =
    direccionesGuardadas.find((d) => d.predeterminada) ?? direccionesGuardadas[0] ?? null;
  const [selectedAddressId, setSelectedAddressId] = useState<string | null>(
    () => defaultSaved?.id ?? null
  );
  const selectedSaved =
    direccionesGuardadas.find((d) => d.id === selectedAddressId) ?? defaultSaved;

  const savedAsInput: DireccionGuardadaInput | null = useMemo(
    () =>
      selectedSaved
        ? {
            nombre: selectedSaved.destinatario || undefined,
            direccion: selectedSaved.direccion,
            distrito: selectedSaved.distrito,
            referencia: selectedSaved.referencia ?? "",
          }
        : null,
    [selectedSaved]
  );

  // Dirección guardada / predeterminada (SPEC-12 :104-107):
  const summaryDireccion = (summary?.direccion ?? {}) as Record<string, unknown>;
  const fuenteGuardada = direccionGuardada ?? savedAsInput ?? (
    summaryDireccion.direccion && summaryDireccion.distrito
      ? {
          nombre: typeof summaryDireccion.destinatario === "string" ? summaryDireccion.destinatario : (typeof summaryDireccion.nombre === "string" ? summaryDireccion.nombre : undefined),
          direccion: typeof summaryDireccion.direccion === "string" ? summaryDireccion.direccion : undefined,
          distrito: typeof summaryDireccion.distrito === "string" ? summaryDireccion.distrito : undefined,
          referencia: typeof summaryDireccion.referencia === "string" ? summaryDireccion.referencia : undefined,
        }
      : null
  );

  const [cambiado, setCambiado] = useState(false);
  const usandoGuardada = !cambiado && Boolean(fuenteGuardada?.direccion && fuenteGuardada?.distrito);

  const docTipoInicial: TipoDocumento =
    docTipoSummary
    ?? (documentoPrevio?.tipo && tipoValido(documentoPrevio.tipo) ? documentoPrevio.tipo : undefined)
    ?? (fuenteGuardada?.docTipo && tipoValido(fuenteGuardada.docTipo) ? fuenteGuardada.docTipo : undefined)
    ?? (tipoValido(tipoPerfil) ? tipoPerfil : "DNI");
  const docNumInicial = docNumSummary ?? documentoPrevio?.numero ?? fuenteGuardada?.docNum ?? "";

  const { register, control, setValue, trigger, clearErrors, formState: { errors, touchedFields, dirtyFields } } = useForm<DireccionInput>({
    resolver: zodResolver(direccionSchema),
    mode: "onTouched",
    defaultValues: {
      nombre: fuenteGuardada?.nombre ?? cliente?.nombreCompleto ?? "",
      direccion: fuenteGuardada?.direccion ?? "",
      distrito: fuenteGuardada?.distrito ?? "",
      referencia: fuenteGuardada?.referencia ?? "",
      docTipo: docTipoInicial,
      docNum: docNumInicial,
    },
  });
  const values = useWatch({ control });
  const docTipo = useWatch({ control, name: "docTipo" });
  const distrito = useWatch({ control, name: "distrito" });
  const ubicacion = resolverUbicacion(distrito ?? "");
  const appliedKeyRef = useRef<string | null>(
    fuenteGuardada?.direccion && fuenteGuardada?.distrito
      ? (selectedSaved ? `saved:${selectedSaved.id}` : "initial")
      : null
  );

  useEffect(() => {
    if (cambiado) return;
    const src = direccionGuardada ?? savedAsInput;
    if (!src?.direccion || !src?.distrito) return;

    const key = selectedSaved
      ? `saved:${selectedSaved.id}`
      : `prop:${src.direccion}|${src.distrito}|${src.referencia ?? ""}|${src.nombre ?? ""}|${src.docNum ?? ""}`;
    if (appliedKeyRef.current === key) return;
    if (appliedKeyRef.current === null && (dirtyFields.direccion || dirtyFields.distrito)) return;

    appliedKeyRef.current = key;
    if (src.nombre) setValue("nombre", src.nombre, { shouldValidate: false, shouldTouch: false });
    setValue("direccion", src.direccion, { shouldValidate: false, shouldTouch: false });
    setValue("distrito", src.distrito, { shouldValidate: false, shouldTouch: false });
    setValue("referencia", src.referencia ?? "", { shouldValidate: false, shouldTouch: false });
    if (src.docTipo && tipoValido(src.docTipo)) {
      setValue("docTipo", src.docTipo, { shouldValidate: false, shouldTouch: false });
    }
    if (src.docNum) {
      setValue("docNum", src.docNum, { shouldValidate: false, shouldTouch: false });
    }
  }, [direccionGuardada, savedAsInput, selectedSaved, cambiado, dirtyFields.direccion, dirtyFields.distrito, setValue]);

  // RN-CHK-02: el documento del backend puede llegar después del montaje
  // (consulta al titular). Solo rellena los campos que el cliente no tocó.
  useEffect(() => {
    if (!documentoPrevio) return;
    if (dirtyFields.docTipo || dirtyFields.docNum) return;
    setValue("docTipo", documentoPrevio.tipo, { shouldValidate: false, shouldTouch: false });
    setValue("docNum", documentoPrevio.numero, { shouldValidate: false, shouldTouch: false });
  }, [documentoPrevio, dirtyFields.docTipo, dirtyFields.docNum, setValue]);

  useEffect(() => {
    if (!documentoPrevio?.numero || dirtyFields.docNum) return;
    if (tipoValido(documentoPrevio.tipo) && !dirtyFields.docTipo) {
      setValue("docTipo", documentoPrevio.tipo, { shouldValidate: false, shouldTouch: false });
    }
    setValue("docNum", documentoPrevio.numero, { shouldValidate: false, shouldTouch: false });
  }, [documentoPrevio, dirtyFields.docNum, dirtyFields.docTipo, setValue]);

  useEffect(() => {
    if (!usandoGuardada && cliente?.nombreCompleto && !dirtyFields.nombre) setValue("nombre", cliente.nombreCompleto);
    if (!usandoGuardada && !documentoPrevio && tipoValido(tipoPerfil) && !dirtyFields.docTipo) setValue("docTipo", tipoPerfil);
  }, [usandoGuardada, cliente?.nombreCompleto, documentoPrevio, tipoPerfil, dirtyFields.nombre, dirtyFields.docTipo, setValue]);

  useEffect(() => {
    // La cotización solo necesita la dirección (SPEC-12 Req. 4); el documento
    // se valida aparte y solo condiciona el pago (RN-CHK-17).
    if (onDireccionValid) {
      const envio = direccionEnvioSchema.safeParse(values);
      onDireccionValid(envio.success ? envio.data : null);
    }
    const parsed = direccionSchema.safeParse(values);
    onValid(parsed.success ? parsed.data : null);
  }, [values, onValid, onDireccionValid]);

  useEffect(() => {
    if (touchedFields.docNum) void trigger("docNum");
  }, [docTipo, touchedFields.docNum, trigger]);

  const nombreError = touchedFields.nombre ? errors.nombre?.message : undefined;
  const direccionError = touchedFields.direccion ? errors.direccion?.message : undefined;
  const distritoError = touchedFields.distrito ? errors.distrito?.message : undefined;
  const docNumError = touchedFields.docNum ? errors.docNum?.message : undefined;

  const distritosOpciones: readonly string[] =
    fuenteGuardada?.distrito && !(DISTRITOS as readonly string[]).includes(fuenteGuardada.distrito)
      ? [fuenteGuardada.distrito, ...DISTRITOS]
      : DISTRITOS;

  return (
    <form id="direccion" onSubmit={(event) => event.preventDefault()}
      className="scroll-mt-20 rounded-md bg-white border border-border-default p-3 flex flex-col gap-3">
      <p className="font-heading text-[15px] uppercase">Dirección de envío</p>
      {usandoGuardada && (
        <div
          data-testid="aviso-direccion-guardada"
          className="rounded bg-surface-soft p-2.5 text-[12px] text-text-secondary flex flex-col gap-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span>Usando tu dirección guardada</span>
            <button
              type="button"
              onClick={() => {
                setCambiado(true);
                setValue("direccion", "", { shouldValidate: false, shouldDirty: true, shouldTouch: false });
                setValue("distrito", "", { shouldValidate: false, shouldDirty: true, shouldTouch: false });
                setValue("referencia", "", { shouldValidate: false, shouldDirty: true, shouldTouch: false });
                clearErrors(["direccion", "distrito", "referencia"]);
              }}
              className="underline font-semibold text-text-primary"
            >
              Cambiar
            </button>
          </div>
          {direccionesGuardadas.length > 1 && selectedSaved && (
            <div className="flex flex-col gap-1">
              <label htmlFor="direccion-guardada-selector" className="text-[11px] font-semibold text-text-primary">
                Elegir dirección guardada
              </label>
              <select
                id="direccion-guardada-selector"
                value={selectedSaved.id}
                onChange={(e) => setSelectedAddressId(e.target.value)}
                className="wf-input px-2 py-1.5 text-[12px] bg-white text-text-primary"
              >
                {direccionesGuardadas.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.etiqueta ? `${item.etiqueta} — ` : ""}
                    {item.direccion}, {item.distrito}
                    {item.predeterminada ? " (predeterminada)" : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}
      {avisoDireccion && (
        <p
          role="status"
          data-testid="aviso-direccion-seguridad"
          className="rounded bg-warning-background text-warning-default p-2 text-[12px] font-medium"
        >
          {avisoDireccion}
        </p>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor="direccion-nombre" className="text-[13px] font-semibold">Nombre completo</label>
        <input id="direccion-nombre" {...register("nombre")} placeholder="Nombre y apellidos" autoComplete="name" enterKeyHint="next"
          aria-invalid={Boolean(nombreError)} aria-describedby={nombreError ? "direccion-nombre-error" : undefined}
          className="wf-input px-3 py-2.5 text-sm outline-none" />
        {nombreError && <span id="direccion-nombre-error" className="text-[12px] text-error-default">{nombreError}</span>}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="direccion-calle" className="text-[13px] font-semibold">Dirección exacta</label>
        <input id="direccion-calle" {...register("direccion")} placeholder="Av. Arequipa 123, dpto. 401" autoComplete="street-address" enterKeyHint="next"
          aria-invalid={Boolean(direccionError)} aria-describedby={direccionError ? "direccion-calle-error" : undefined}
          className="wf-input px-3 py-2.5 text-sm outline-none" />
        {direccionError && <span id="direccion-calle-error" className="text-[12px] text-error-default">{direccionError}</span>}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="direccion-distrito" className="text-[13px] font-semibold">Distrito de entrega</label>
        <select id="direccion-distrito" {...register("distrito")}
          aria-invalid={Boolean(distritoError)} aria-describedby={distritoError ? "direccion-distrito-error" : undefined}
          className="wf-input px-2 py-2.5 text-sm">
          <option value="">Elige un distrito</option>
          {distritosOpciones.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        {ubicacion && (
          <span data-testid="direccion-ubicacion" className="text-[11px] text-text-secondary">
            {ubicacion.departamento} · {ubicacion.provincia}
          </span>
        )}
        {distritoError && <span id="direccion-distrito-error" className="text-[12px] text-error-default">{distritoError}</span>}
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor="direccion-referencia" className="text-[13px] font-semibold">Referencia <span className="font-normal text-text-secondary">(opcional)</span></label>
        <input id="direccion-referencia" {...register("referencia")} placeholder="Cerca del parque" enterKeyHint="next"
          className="wf-input px-3 py-2.5 text-sm outline-none" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor="direccion-doc-tipo" className="text-[13px] font-semibold">Tipo de documento</label>
          <select id="direccion-doc-tipo" {...register("docTipo")} className="wf-input px-2 py-2.5 text-sm">
            {tiposDocumento.map((tipo) => <option key={tipo} value={tipo}>{tipo}</option>)}
          </select>
        </div>
        <div className="flex min-w-0 flex-col gap-1">
          <label htmlFor="direccion-doc-num" className="text-[13px] font-semibold">Número de documento</label>
          <input id="direccion-doc-num" {...register("docNum")} placeholder={docTipo === "DNI" ? "8 dígitos" : docTipo === "RUC" ? "11 dígitos" : "6 a 20 caracteres"}
            inputMode={docTipo === "DNI" || docTipo === "RUC" ? "numeric" : "text"}
            maxLength={docTipo === "DNI" ? 8 : docTipo === "RUC" ? 11 : 20} enterKeyHint="done"
            aria-invalid={Boolean(docNumError)} aria-describedby={docNumError ? "direccion-doc-num-error" : undefined}
            className="wf-input px-3 py-2.5 text-sm outline-none" />
          {docNumError && <span id="direccion-doc-num-error" className="text-[12px] text-error-default">{docNumError}</span>}
        </div>
      </div>
      {onGuardarChange && (
        <label htmlFor="direccion-guardar" className="flex items-start gap-2 text-[12px] text-text-secondary">
          <input
            id="direccion-guardar"
            type="checkbox"
            checked={guardarDireccion}
            onChange={(e) => onGuardarChange(e.target.checked)}
            className="mt-0.5"
          />
          <span>Guardar esta dirección para próximas compras</span>
        </label>
      )}
    </form>
  );
}
