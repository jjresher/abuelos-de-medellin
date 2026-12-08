"use client";

import { PaperPlaneRight } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";

import { CABECERA_RESTANTES, ERROR_GENERICO, MAX_CARACTERES, MAX_MENSAJES, MAX_TURNOS } from "@/lib/chat";
import type { Mensaje, Personaje } from "@/lib/tipos";

export interface Hilo {
  mensajes: Mensaje[];
  /** Turnos que quedan con este personaje; null mientras el servidor no lo haya dicho. */
  restantes: number | null;
  cerrado: boolean;
  enviando: boolean;
  error: string | null;
}
export const HILO_VACIO: Hilo = { mensajes: [], restantes: null, cerrado: false, enviando: false, error: null };

interface Props {
  codigo: string;
  decada: number;
  personaje: Personaje;
  hilo: Hilo;
  actualizar: (cambio: (h: Hilo) => Hilo) => void;
}

/** Error cuyo mensaje ya está escrito para la persona (viene del campo `error` de la API). */
class ErrorAmable extends Error {}

const SUGERENCIAS = ["¿Cómo es un día suyo?", "¿Qué ha cambiado en el barrio?", "¿Qué le hace falta cerca de la casa?"];
const primerNombre = (p: Personaje) => p.nombre.split(" ")[0];

/** Envío de un turno a /api/chat con lectura en streaming. */
function useEnvio({ codigo, decada, hilo, actualizar }: Props) {
  const [borrador, setBorrador] = useState("");

  async function enviar(texto: string) {
    const limpio = texto.trim().slice(0, MAX_CARACTERES);
    if (!limpio || hilo.enviando || hilo.cerrado) return;
    const previos = hilo.mensajes;
    const conPregunta: Mensaje[] = [...previos, { role: "user", content: limpio }];
    setBorrador("");
    actualizar((h) => ({ ...h, mensajes: [...conPregunta, { role: "assistant", content: "" }], enviando: true, error: null }));

    let limite = false;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ codigo, decada, mensajes: conPregunta.slice(-MAX_MENSAJES) }),
      });
      if (!res.ok || !res.body) {
        limite = res.status === 429;
        let amable = ERROR_GENERICO;
        try {
          const cuerpo: unknown = await res.json();
          const e = (cuerpo as { error?: unknown } | null)?.error;
          if (typeof e === "string" && e.length < 240) amable = e;
        } catch {
          /* se queda el mensaje genérico */
        }
        throw new ErrorAmable(amable);
      }
      const cabecera = res.headers.get(CABECERA_RESTANTES);
      const restantes = cabecera !== null && Number.isFinite(Number(cabecera)) ? Number(cabecera) : null;

      const lector = res.body.getReader();
      const decodificador = new TextDecoder();
      for (;;) {
        const { done, value } = await lector.read();
        if (done) break;
        const trozo = decodificador.decode(value, { stream: true });
        if (!trozo) continue;
        actualizar((h) => {
          const mensajes = h.mensajes.slice();
          const i = mensajes.length - 1;
          mensajes[i] = { role: "assistant", content: mensajes[i].content + trozo };
          return { ...h, mensajes };
        });
      }
      actualizar((h) => ({ ...h, enviando: false, restantes, cerrado: restantes === 0 }));
    } catch (e) {
      // Nunca se muestra la traza: solo mensajes escritos para la persona.
      const amable = e instanceof ErrorAmable ? e.message : ERROR_GENERICO;
      actualizar((h) => ({ ...h, mensajes: previos, enviando: false, error: amable, cerrado: limite || h.cerrado }));
      if (!limite) setBorrador(limpio);
    }
  }

  return { borrador, setBorrador, enviar };
}

/** Devuelve las dos piezas del chat: el hilo (va dentro del área con scroll) y el redactor (queda fijo abajo). */
export function useChat(props: Props) {
  const { personaje, hilo } = props;
  const { borrador, setBorrador, enviar } = useEnvio(props);
  const fin = useRef<HTMLDivElement>(null);
  const nombre = primerNombre(personaje);
  const vacio = hilo.mensajes.length === 0;
  const largoUltimo = hilo.mensajes[hilo.mensajes.length - 1]?.content.length ?? 0;
  const restantes = hilo.restantes ?? MAX_TURNOS;

  useEffect(() => {
    if (hilo.mensajes.length > 0 || hilo.error) fin.current?.scrollIntoView({ block: "end" });
  }, [hilo.mensajes.length, largoUltimo, hilo.error]);

  const hiloUI = (
    <section className="chat" aria-label={`Conversación con ${personaje.nombre}`}>
      {!vacio && (
        <ol className="chat__hilo" aria-live="polite">
          {hilo.mensajes.map((m, i) => (
            <li key={i} className="burbuja" data-rol={m.role}>
              {m.role === "assistant" && <span className="burbuja__quien">{nombre}</span>}
              {m.content ? (
                <p>{m.content}</p>
              ) : (
                <p className="burbuja__espera" aria-label={`${nombre} está escribiendo`}>
                  <i />
                  <i />
                  <i />
                </p>
              )}
            </li>
          ))}
        </ol>
      )}
      {hilo.error && (
        <p className="chat__aviso" role="alert">
          {hilo.error}
        </p>
      )}
      <div ref={fin} />
    </section>
  );

  const redactorUI = hilo.cerrado ? (
    <div className="redactor">
      <p className="redactor__cierre">{nombre} ya se despidió. Mueve el año o elige otra comuna para conocer a otra persona.</p>
    </div>
  ) : (
    <form
      className="redactor"
      onSubmit={(e) => {
        e.preventDefault();
        enviar(borrador);
      }}
    >
      {vacio && (
        <div className="redactor__sugerencias" role="group" aria-label="Preguntas sugeridas">
          {SUGERENCIAS.map((s) => (
            <button key={s} type="button" className="sugerencia" onClick={() => enviar(s)} disabled={hilo.enviando}>
              {s}
            </button>
          ))}
        </div>
      )}
      <label className="oculto" htmlFor="chat-mensaje">
        Tu mensaje para {personaje.nombre}
      </label>
      <input
        id="chat-mensaje"
        className="redactor__campo"
        type="text"
        autoComplete="off"
        maxLength={MAX_CARACTERES}
        placeholder={`Pregúntale algo a ${nombre}`}
        value={borrador}
        onChange={(e) => setBorrador(e.target.value)}
      />
      <button type="submit" className="redactor__enviar" disabled={!borrador.trim() || hilo.enviando} aria-label="Enviar mensaje">
        <PaperPlaneRight weight="fill" aria-hidden="true" />
      </button>
      <p className="redactor__nota">
        Chat de texto con un personaje ficticio. {restantes === 1 ? "Queda 1 pregunta" : `Quedan ${restantes} preguntas`} de {MAX_TURNOS}.
      </p>
    </form>
  );

  return { hiloUI, redactorUI };
}
