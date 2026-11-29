// Piezas que usan varias pantallas: rutas y formato.
import { useEffect, useState } from "react";
import { TINYBARS } from "./compartido";

export const hbar = (tinybars: bigint) => `${(Number(tinybars) / Number(TINYBARS)).toLocaleString("es-AR", { maximumFractionDigits: 2 })} HBAR`;
export const corta = (cuenta: string) => cuenta;
export const mensajeError = (e: unknown) => (e instanceof Error ? e.message : "Algo salió mal. Probá de nuevo.");

/** Rutas con "#", así anda en cualquier hosting estático sin configurar nada. */
export type Ruta =
  | { pantalla: "portada" }
  | { pantalla: "cielo" }
  | { pantalla: "obra"; id: string }
  | { pantalla: "exposiciones" }
  | { pantalla: "abrir" }
  | { pantalla: "terminos" }
  | { pantalla: "privacidad" };

function leerRuta(): Ruta {
  const partes = location.hash.replace(/^#\/?/, "").split("?")[0].split("/");
  if (partes[0] === "cielo") return { pantalla: "cielo" };
  if (partes[0] === "obra" && partes[1]) return { pantalla: "obra", id: partes[1] };
  if (partes[0] === "exposiciones") return { pantalla: "exposiciones" };
  if (partes[0] === "abrir") return { pantalla: "abrir" };
  if (partes[0] === "terminos") return { pantalla: "terminos" };
  if (partes[0] === "privacidad") return { pantalla: "privacidad" };
  return { pantalla: "portada" };
}

export function useRuta(): Ruta {
  const [ruta, setRuta] = useState(leerRuta);
  useEffect(() => {
    const cambio = () => {
      setRuta(leerRuta());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", cambio);
    return () => window.removeEventListener("hashchange", cambio);
  }, []);
  return ruta;
}

export const ir = (destino: string) => {
  location.hash = destino;
};

export const palabras = (t: string) => (t.trim() ? t.trim().split(/\s+/).length : 0);
