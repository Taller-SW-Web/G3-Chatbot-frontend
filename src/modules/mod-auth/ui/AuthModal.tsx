"use client";

import { useEffect, useState } from "react";
import { useDialogoModal } from "@/shared/ui/useDialogoModal";
import { useRouter } from "next/navigation";
import type { AxiosError } from "axios";
import { XIcon } from "@/shared/ui/icons";
import { BrandLogo } from "@/shared/ui/BrandLogo";
import { LoginForm } from "@/modules/mod-auth/ui/forms/LoginForm";
import { OtpMfaForm } from "@/modules/mod-auth/ui/forms/OtpMfaForm";
import { RegistroForm } from "@/modules/mod-auth/ui/forms/RegistroForm";
import { ReenviarVerificacionForm } from "@/modules/mod-auth/ui/forms/ReenviarVerificacionForm";
import { useChatStore } from "@/shared/auth/chatStore";
import { container } from "@/shared/di/container";
import {
  clienteDesdePerfil,
  clienteDesdeUsuario,
  describeLoginFailure,
  type ErrorFila,
  describeMfaResendFailure,
  describeOtpFailure,
  describeRegistroFailure,
  describeReenvioFailure,
  REENVIO_NEUTRO,
} from "@/shared/auth/sesion";
import type { LoginInput } from "@/modules/mod-auth/domain/schemas/login.schema";
import type { RegistroInput } from "@/modules/mod-auth/domain/schemas/registro.schema";
import type { PoliticaContrasena } from "@/shared/auth/passwordPolicy";
import { safeInternalPath } from "@/shared/security/safeInternalPath";

type Paso = "login" | "mfa" | "verificar-correo" | "reenviar";
type Canal = "EMAIL" | "SMS";
type ErroresCampo = Partial<Record<keyof RegistroInput, string>>;

type ProblemShape = {
  code?: string;
  intentosRestantes?: number;
  errores?: ErrorFila[];
};

function problemDe(error: unknown): {
  status?: number;
  code?: string;
  intentosRestantes?: number;
  errores?: ProblemShape["errores"];
} {
  const e = error as AxiosError<ProblemShape>;
  return {
    status: e?.response?.status,
    code: e?.response?.data?.code,
    intentosRestantes: e?.response?.data?.intentosRestantes,
    errores: e?.response?.data?.errores,
  };
}

type AvisoCarrito = {
  avisoCarrito?: string | null;
  ajustesCarrito?: Array<{
    sku: string;
    solicitado: number;
    ajustado: number;
    motivo: string;
  }>;
};

/** Enmascara igual que `mask_email` del backend para que 201 y 409 sean indistinguibles (RN-IDE-07). */
function enmascararCorreoRegistro(correo: string): string {
  const limpio = correo.trim();
  const at = limpio.indexOf("@");
  if (at <= 0 || at === limpio.length - 1) return "***";
  const local = limpio.slice(0, at);
  const domain = limpio.slice(at + 1);
  const masked =
    local.length <= 2
      ? "*".repeat(local.length)
      : `${local[0]}${"*".repeat(local.length - 2)}${local[local.length - 1]}`;
  return `${masked}@${domain}`;
}

/** SPEC-03 Req. 4: aviso de fusión + ajustes por línea, listo para el banner. */
function mensajeAvisoCarrito(answer: AvisoCarrito): string | null {
  if (!answer.avisoCarrito) return null;
  const ajustes = (answer.ajustesCarrito ?? []).map(
    (a) => `${a.sku}: ${a.solicitado} → ${a.ajustado} (${a.motivo})`
  );
  return ajustes.length > 0
    ? `${answer.avisoCarrito} Ajustes: ${ajustes.join("; ")}.`
    : answer.avisoCarrito;
}

/**
 * Global auth modal (AppShell). SPEC-01/02/03: registration, email
 * verification, login, MFA challenge and resume of the pending action. The
 * refresh token stays in its httpOnly cookie; only the short-lived access
 * token reaches the store.
 */
export function AuthModal() {
  const router = useRouter();
  const setAuthOpen = useChatStore((s) => s.setAuthOpen);
  const applySession = useChatStore((s) => s.applySession);
  const setCliente = useChatStore((s) => s.setCliente);
  const accionPendiente = useChatStore((s) => s.accionPendiente);
  const setAccionPendiente = useChatStore((s) => s.setAccionPendiente);
  const setAvisoCarrito = useChatStore((s) => s.setAvisoCarrito);
  const vistaInicial = useChatStore((s) => s.authVista);
  const [tab, setTab] = useState<"login" | "registro">(vistaInicial);
  const [paso, setPaso] = useState<Paso>("login");
  const [canal, setCanal] = useState<Canal>("EMAIL");
  const [contacto, setContacto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  const [ofrecerLogin, setOfrecerLogin] = useState(false);
  const [erroresCampo, setErroresCampo] = useState<ErroresCampo | undefined>();
  const [politica, setPolitica] = useState<PoliticaContrasena | undefined>();
  const [correoIngresado, setCorreoIngresado] = useState("");
  const [correoRegistrado, setCorreoRegistrado] = useState("");
  const [reenviando, setReenviando] = useState(false);
  const [reenvioEstado, setReenvioEstado] = useState<{ mensaje?: string; error?: string }>({});

  // Política de contraseña (SPEC-01 Req. 2): se pide una vez al abrir el registro.
  useEffect(() => {
    if (tab !== "registro" || politica) return;
    let activo = true;
    container.auth
      .obtenerPoliticaContrasena()
      .then((p) => {
        if (activo) setPolitica(p);
      })
      .catch(() => undefined);
    return () => {
      activo = false;
    };
  }, [tab, politica]);

  function cerrar() {
    setAuthOpen(false);
    setPaso("login");
    setError(null);
  }
  const dialogoRef = useDialogoModal<HTMLDivElement>(cerrar);

  function continuar() {
    const pendiente = accionPendiente;
    setAccionPendiente(null);
    cerrar();
    // SPEC-05 · delta M5: el login solicitado desde `IR_A_CHECKOUT` retoma la navegación.
    if (pendiente === "INICIAR_CHECKOUT") {
      router.push("/checkout#direccion");
      return;
    }
    const destino = safeInternalPath(pendiente);
    if (destino) router.push(destino);
  }

  async function hidratarPerfil(correoFallback: string) {
    try {
      const perfil = await container.auth.fetchProfile();
      setCliente(clienteDesdePerfil(perfil, correoFallback));
    } catch {
      return;
    }
  }

  async function ingresar(d: LoginInput) {
    setCargando(true);
    setError(null);
    setCorreoIngresado(d.correo);
    try {
      const answer = await container.auth.login(d.correo, d.password);
      if ("mfaRequerido" in answer) {
        setCanal(answer.canal);
        setContacto(d.correo);
        setPaso("mfa");
        return;
      }
      applySession(answer.accessToken, answer.expiresIn);
      setCliente(clienteDesdeUsuario(answer.usuario, d.correo));
      setAvisoCarrito(mensajeAvisoCarrito(answer));
      await hidratarPerfil(d.correo);
      continuar();
    } catch (error) {
      const { status, code } = problemDe(error);
      setError(describeLoginFailure(status, code).message);
    } finally {
      setCargando(false);
    }
  }

  async function registrar(d: RegistroInput) {
    setCargando(true);
    setError(null);
    setErroresCampo(undefined);
    setOfrecerLogin(false);
    setCorreoIngresado(d.correo);
    try {
      const resultado = await container.auth.registrar(d);
      setCorreoRegistrado(resultado.correoEnmascarado);
      setCorreoIngresado(d.correo);
      setReenvioEstado({});
      setPaso("verificar-correo");
    } catch (error) {
      const { status, code, errores } = problemDe(error);
      // RN-IDE-07 / #255: ante correo ya registrado (409 CORREO_NO_DISPONIBLE),
      // mostrar la misma pantalla de confirmación que en un registro nuevo, sin estilo de error.
      if (code === "CORREO_NO_DISPONIBLE" || status === 409) {
        setCorreoRegistrado(enmascararCorreoRegistro(d.correo));
        setCorreoIngresado(d.correo);
        setReenvioEstado({});
        setPaso("verificar-correo");
        return;
      }
      const fallo = describeRegistroFailure(status, code, errores);
      setError(fallo.message);
      setErroresCampo(fallo.erroresCampo);
      setOfrecerLogin(fallo.ofrecerLogin);
    } finally {
      setCargando(false);
    }
  }

  async function reenviar(correo: string) {
    setReenviando(true);
    setReenvioEstado({});
    try {
      await container.auth.reenviarVerificacion(correo);
      setReenvioEstado({ mensaje: REENVIO_NEUTRO });
    } catch (error) {
      const { status, code } = problemDe(error);
      setReenvioEstado({ error: describeReenvioFailure(status, code) });
    } finally {
      setReenviando(false);
    }
  }

  async function verificar(codigo: string) {
    setCargando(true);
    setError(null);
    try {
      const opened = await container.auth.verifyMfaCode(codigo);
      applySession(opened.accessToken, opened.expiresIn);
      setCliente(clienteDesdeUsuario(opened.usuario, contacto));
      setAvisoCarrito(mensajeAvisoCarrito(opened));
      await hidratarPerfil(contacto);
      continuar();
    } catch (error) {
      const { status, code, intentosRestantes } = problemDe(error);
      const fallo = describeOtpFailure(status, code, intentosRestantes);
      setError(fallo.message);
      if (fallo.volverALogin) setPaso("login");
    } finally {
      setCargando(false);
    }
  }

  async function solicitarCodigo(next: Canal) {
    setError(null);
    try {
      await container.auth.requestMfaCode(next);
    } catch (error) {
      const { status, code } = problemDe(error);
      const fallo = describeMfaResendFailure(status, code);
      setError(fallo.message);
      if (fallo.volverALogin) setPaso("login");
    }
  }

  function irAIniciarSesion() {
    setTab("login");
    setError(null);
    setErroresCampo(undefined);
    setOfrecerLogin(false);
  }

  function abrirReenvio() {
    setReenvioEstado({});
    setPaso("reenviar");
  }

  return (
    <div data-capa-modal className="absolute inset-0 z-40 flex items-center justify-center bg-surface-ink/60 fade-in p-5">
      <button type="button" tabIndex={-1} aria-hidden="true" className="absolute inset-0 cursor-default" onClick={cerrar} />
      <div ref={dialogoRef} tabIndex={-1} className="relative pop-in w-full max-w-[320px] bg-white rounded-lg shadow-xl max-h-[85%] overflow-y-auto no-scrollbar p-4 flex flex-col gap-3 outline-none" role="dialog" aria-modal="true" aria-labelledby="auth-modal-titulo">
        {paso === "verificar-correo" ? (
          <div className="flex flex-col items-center gap-3 text-center p-2">
            <h2 id="auth-modal-titulo" className="font-heading text-[20px]">¡REVISA TU CORREO!</h2>
            <p className="text-[14px] text-text-secondary">
              Te enviamos un enlace a {correoRegistrado} para activar tu cuenta. Vence en 24 horas.
            </p>
            {reenvioEstado.mensaje && (
              <p role="status" className="text-[12px] text-success-strong">{reenvioEstado.mensaje}</p>
            )}
            {reenvioEstado.error && (
              <p role="alert" className="text-[12px] text-error-default">{reenvioEstado.error}</p>
            )}
            <button onClick={() => { setPaso("login"); setTab("login"); }}
              className="wf-btn w-full py-3 text-[12px] font-bold tracking-wide bg-surface-ink text-text-inverse">
              YA VERIFIQUÉ, INICIAR SESIÓN
            </button>
            <button onClick={() => void reenviar(correoIngresado)} disabled={reenviando}
              className="text-[12px] font-semibold underline text-text-secondary disabled:opacity-60">
              {reenviando ? "Enviando…" : "Reenviar correo"}
            </button>
          </div>
        ) : (
          <>
            <div className="flex justify-center pt-1">
              <BrandLogo variant="negro" className="h-16 w-auto" />
            </div>
            <div className="flex items-center justify-between">
              <h2 id="auth-modal-titulo" className="font-heading text-[15px] tracking-[0.06em] uppercase text-text-primary">
                {paso === "mfa" ? "Verifica tu identidad"
                  : paso === "reenviar" ? "Reenviar verificación"
                  : tab === "login" ? "Inicia sesión" : "Crea tu cuenta"}
              </h2>
              <button aria-label="Cerrar" onClick={cerrar}
                className="w-10 h-10 wf-btn flex items-center justify-center bg-surface-ink-soft text-text-inverse border border-border-inverse">
                <XIcon size={20} />
              </button>
            </div>
            {paso === "mfa" ? (
              <OtpMfaForm
                canal={canal}
                contacto={contacto}
                onOk={verificar}
                onReenviar={() => void solicitarCodigo(canal)}
                onCambiarCanal={() => {
                  const next: Canal = canal === "EMAIL" ? "SMS" : "EMAIL";
                  setCanal(next);
                  void solicitarCodigo(next);
                }}
                error={error}
                cargando={cargando}
              />
            ) : paso === "reenviar" ? (
              <>
                <p className="text-[12px] text-text-secondary">
                  Si tu cuenta sigue sin verificar, te enviamos un enlace nuevo.
                </p>
                <ReenviarVerificacionForm
                  correoInicial={correoIngresado}
                  onEnviar={(correo) => void reenviar(correo)}
                  mensaje={reenvioEstado.mensaje}
                  error={reenvioEstado.error}
                  cargando={reenviando}
                />
                <button type="button" onClick={() => setPaso("login")}
                  className="text-[12px] font-semibold underline text-text-secondary">
                  Volver a iniciar sesión
                </button>
              </>
            ) : (
              <>
                <p className="text-[12px] text-text-secondary">Necesitas una cuenta para pagar y ver tu historial. Como invitado puedes chatear y ver ofertas.</p>
                <div className="grid grid-cols-2 gap-2 rounded-md bg-surface-cloud-subtle p-1">
                  <button onClick={irAIniciarSesion} className={`wf-btn py-2.5 text-[12px] font-bold transition-all duration-200 ${tab === "login" ? "bg-surface-ink text-text-inverse shadow-sm" : "text-text-secondary hover:text-text-primary"}`}>INICIAR SESIÓN</button>
                  <button onClick={() => { setTab("registro"); setError(null); setOfrecerLogin(false); }} className={`wf-btn py-2.5 text-[12px] font-bold transition-all duration-200 ${tab === "registro" ? "bg-surface-ink text-text-inverse shadow-sm" : "text-text-secondary hover:text-text-primary"}`}>CREAR CUENTA</button>
                </div>
                {tab === "login" ? (
                  <LoginForm onOk={ingresar} correoInicial={correoIngresado} onReenviar={abrirReenvio} error={error} cargando={cargando} />
                ) : (
                  <RegistroForm
                    onOk={registrar}
                    politica={politica}
                    error={error}
                    erroresCampo={erroresCampo}
                    cargando={cargando}
                    onIniciarSesion={ofrecerLogin ? irAIniciarSesion : undefined}
                  />
                )}
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
