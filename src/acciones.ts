// Los pasos completos de cada acción con pago: documento → firma y pago en HashPack → el servidor publica en Hedera.
import { Buffer } from "buffer";
import { firmarParaX402, pagar } from "./billetera";
import { codigoDe, memoDe, PRECIO, repartir, sha256, type Derechos, type Documento } from "./compartido";
import { CUENTA_UMBRAL } from "./config";
import { hashscan } from "./datos";

export type Avance = (texto: string) => void;
export const nuevaSal = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

/** Le pide al servidor que publique. La red puede tardar unos segundos en mostrar el pago, por eso reintenta. */
async function publicar<T>(ruta: string, cuerpo: object): Promise<T> {
  let ultimo = "No pudimos publicar.";
  for (let intento = 0; intento < 4; intento++) {
    if (intento) await new Promise((r) => setTimeout(r, 2500 * intento));
    const r = await fetch(`/api/${ruta}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
    const c = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string } & T;
    if (r.ok && c.ok) return c;
    ultimo = c.error ?? ultimo;
    if (r.status === 400 || r.status === 404) break; // no se arregla esperando
  }
  throw new Error(`El pago quedó hecho, pero no se pudo publicar: ${ultimo}`);
}

const base64 = async (f: File) => Buffer.from(await f.arrayBuffer()).toString("base64");
export const tipoAudio = (f: File) => f.type.split(";")[0];

/** Exponer una obra: 2 HBAR a UMBRAL. El servidor crea la colección, el tema y el NFT n.º 1. */
export async function exponerObra(
  cuenta: string,
  datos: { titulo: string; descripcion: string; nombre: string; derechos: Derechos },
  archivos: { foto: File | null; audio: File | null },
  avance: Avance,
) {
  const { foto, audio } = archivos;
  const doc: Documento = {
    tipo: "obra",
    texto: "",
    ...datos,
    ...(foto ? { foto: await sha256(new Uint8Array(await foto.arrayBuffer())) } : {}),
    ...(audio ? { audio: await sha256(new Uint8Array(await audio.arrayBuffer())) } : {}),
    creado: new Date().toISOString(),
    sal: nuevaSal(),
  };
  const digest = await codigoDe(doc);
  avance("Firmá el pago en tu billetera…");
  const tx = await pagar(cuenta, { [CUENTA_UMBRAL]: PRECIO.exponer }, memoDe("obra", digest));
  avance("Pago hecho. Creando la colección de tu obra en Hedera (puede tardar unos 20 segundos)…");
  const r = await publicar<{ token: string; tema: string }>("exponer", {
    tx,
    doc,
    foto: foto ? { tipo: foto.type, base64: await base64(foto) } : undefined,
    audio: audio ? { tipo: tipoAudio(audio), base64: await base64(audio) } : undefined,
  });
  return { ...r, enlace: hashscan.tx(tx) };
}

/** Continuar: 1 HBAR, 0,8 al artista y 0,2 a UMBRAL en la misma transferencia. */
export async function continuarHuella(cuenta: string, obra: { token: string; artista: string }, padre: string, datos: { texto: string; nombre: string }, avance: Avance) {
  const doc: Documento = { tipo: "huella", ...datos, obra: obra.token, padre, creado: new Date().toISOString(), sal: nuevaSal() };
  const digest = await codigoDe(doc);
  const parte = repartir(PRECIO.continuar);
  avance("Firmá el pago en tu billetera…");
  const tx = await pagar(cuenta, { [obra.artista]: parte.artista, [CUENTA_UMBRAL]: parte.umbral }, memoDe("huella", digest));
  avance("Pago hecho. Publicando tu huella en Hedera…");
  const r = await publicar<{ serial: string }>("continuar", { tx, doc });
  return { id: r.serial, enlace: hashscan.tx(tx) };
}

/** Apoyo libre: 80% al artista y 20% a UMBRAL, en una sola transferencia. No pasa por el servidor. */
export async function apoyar(cuenta: string, artista: string, token: string, hbar: number) {
  const total = BigInt(Math.round(hbar * 100)) * 1_000_000n;
  const parte = repartir(total);
  const tx = await pagar(cuenta, { [artista]: parte.artista, [CUENTA_UMBRAL]: parte.umbral }, `umbral:apoyo:${token}`);
  return { enlace: hashscan.tx(tx) };
}

const EXT_FOTO = ["image/jpeg", "image/png", "image/webp"];
const EXT_AUDIO = ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/webm", "audio/ogg"];
export const fotoValida = (f: File) => f.size <= 2 * 1024 * 1024 && EXT_FOTO.includes(f.type);
export const audioValido = (f: File) => f.size <= 1024 * 1024 && EXT_AUDIO.includes(tipoAudio(f));

type Requisito = { scheme: string; network: string; asset: string; amount: string; payTo: string; maxTimeoutSeconds: number; extra: Record<string, unknown> };

/** Pide una lectura al curador (un agente con Hedera Agent Kit). Se paga por x402: primero llega un 402 con el precio. */
export async function pedirCuraduria(cuenta: string, token: string, avance: Avance) {
  const pedir = (cabecera?: string) =>
    fetch("/api/curaduria", { method: "POST", headers: { "Content-Type": "application/json", ...(cabecera ? { "PAYMENT-SIGNATURE": cabecera } : {}) }, body: JSON.stringify({ token }) });
  const r1 = await pedir();
  if (r1.status !== 402) throw new Error(((await r1.json().catch(() => ({}))) as { error?: string }).error ?? "El curador no está disponible.");
  const requerido = (await r1.json()) as { x402Version: number; resource: object; accepts: Requisito[] };
  const req = requerido.accepts[0];
  avance(`Firmá el pago de ${Number(req.amount) / 1e8} HBAR (x402) en tu billetera…`);
  const transaccion = await firmarParaX402(cuenta, req);
  const cabecera = Buffer.from(JSON.stringify({ x402Version: requerido.x402Version, resource: requerido.resource, accepted: req, payload: { transaction: transaccion } })).toString("base64");
  avance("Pago firmado. El curador está leyendo las huellas en Hedera…");
  const r2 = await pedir(cabecera);
  const c = (await r2.json().catch(() => ({}))) as { ok?: boolean; error?: string; texto?: string; pago?: string };
  if (!r2.ok || !c.ok) throw new Error(c.error ?? "El curador no pudo escribir.");
  return { texto: c.texto!, enlace: hashscan.tx(c.pago!) };
}
