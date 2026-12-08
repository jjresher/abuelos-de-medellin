// Constantes del chat compartidas por la interfaz y por /api/chat.
export const MAX_TURNOS = 12; // por personaje y sesión
export const MAX_MENSAJES = 6; // solo se envían los últimos 6
export const MAX_CARACTERES = 600; // por mensaje del usuario
export const CABECERA_RESTANTES = "X-Turnos-Restantes";
export const ERROR_GENERICO = "No pude responder ahora. Intenta de nuevo en un momento.";
