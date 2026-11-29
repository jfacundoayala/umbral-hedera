// Lectura de todo lo publicado, directo del Mirror Node de Hedera (sin base de datos propia).
import { Buffer } from "buffer";
import { RED, type MensajeHuella, type MensajeObra } from "./compartido";
import { IPFS, TEMA_CATALOGO } from "./config";

/** Una obra o una huella, lista para mostrar. En una obra, `id` es "1" (el NFT n.º 1 de su colección). */
export type Huella = {
  id: string;
  padre: string | null;
  estado: "publicada" | "retirada";
  autor: string;
  nombre: string;
  titulo?: string;
  descripcion?: string;
  texto?: string;
  foto_ruta: string | null;
  audio_ruta: string | null;
  tx: string;
  creado: string;
  consenso: string;
};

export type Obra = MensajeObra & { consenso: string; huellas: number };

async function mirror<T>(ruta: string): Promise<T> {
  const r = await fetch(`${RED.mirror}${ruta}`);
  if (!r.ok) throw new Error("No pudimos leer la red de Hedera. Probá de nuevo en un rato.");
  return r.json() as Promise<T>;
}

type Pagina = { messages: { message: string; consensus_timestamp: string }[]; links?: { next?: string | null } };

async function mensajes<T>(tema: string): Promise<(T & { consenso: string })[]> {
  const salida: (T & { consenso: string })[] = [];
  let ruta: string | null = `/api/v1/topics/${tema}/messages?limit=100&order=asc`;
  while (ruta) {
    const d: Pagina = await mirror<Pagina>(ruta);
    for (const m of d.messages) {
      try {
        salida.push({ ...(JSON.parse(Buffer.from(m.message, "base64").toString("utf8")) as T), consenso: m.consensus_timestamp });
      } catch {
        /* mensaje ajeno */
      }
    }
    ruta = d.links?.next ?? null;
  }
  return salida;
}

/** El catálogo, sin repetidos. Cada obra trae cuántas huellas tiene (NFTs de su colección menos la obra). */
export async function obras(): Promise<Obra[]> {
  if (!TEMA_CATALOGO) return [];
  const vistos = new Set<string>();
  const lista = (await mensajes<MensajeObra>(TEMA_CATALOGO)).filter((o) => o.t === "obra" && !vistos.has(o.token) && vistos.add(o.token));
  return Promise.all(
    lista.map(async (o) => {
      const t = await mirror<{ total_supply: string }>(`/api/v1/tokens/${o.token}`).catch(() => ({ total_supply: "1" }));
      return { ...o, huellas: Math.max(0, Number(t.total_supply) - 1) };
    }),
  );
}

export async function obraPorToken(token: string): Promise<Obra | null> {
  if (!/^0\.0\.\d+$/.test(token)) return null;
  return (await obras()).find((o) => o.token === token) ?? null;
}

type Metadata = { description?: string };

/** La descripción vive en la metadata del NFT, en IPFS. */
async function descripcionDe(cid: string): Promise<string> {
  try {
    const r = await fetch(`${IPFS}${cid}`);
    return ((await r.json()) as Metadata).description ?? "";
  } catch {
    return "";
  }
}

/** Una obra y todas sus huellas (del tema HCS de la obra), en orden de consenso. */
export type Curaduria = { texto: string; modelo: string; pago: string; consenso: string };

export async function constelacion(token: string): Promise<{ obra: Obra; raiz: Huella; huellas: Huella[]; curadurias: Curaduria[] } | null> {
  const obra = await obraPorToken(token);
  if (!obra) return null;
  const [msgs, descripcion] = await Promise.all([mensajes<MensajeHuella | { t: "curaduria"; texto: string; modelo: string; pago: string }>(obra.tema), descripcionDe(obra.meta)]);
  const raiz: Huella = {
    id: "1",
    padre: null,
    estado: "publicada",
    autor: obra.artista,
    nombre: obra.nombre,
    titulo: obra.titulo,
    descripcion,
    foto_ruta: obra.foto,
    audio_ruta: obra.audio,
    tx: obra.tx,
    creado: obra.creado,
    consenso: obra.consenso,
  };
  const ids = new Set(["1"]);
  const huellas: Huella[] = [];
  const curadurias: Curaduria[] = [];
  for (const m of msgs) {
    if (m.t === "curaduria") {
      curadurias.push({ texto: m.texto, modelo: m.modelo, pago: m.pago, consenso: m.consenso });
      continue;
    }
    if (m.t !== "huella" || ids.has(m.serial) || !ids.has(m.padre)) continue;
    ids.add(m.serial);
    huellas.push({ id: m.serial, padre: m.padre, estado: "publicada", autor: m.autor, nombre: m.nombre, texto: m.texto, foto_ruta: null, audio_ruta: null, tx: m.tx, creado: m.creado, consenso: m.consenso });
  }
  return { obra, raiz, huellas, curadurias };
}

export const urlIPFS = (cid: string) => `${IPFS}${cid}`;

/** Saldo de HBAR de una cuenta, en tinybars. */
export async function saldo(cuenta: string): Promise<bigint> {
  const d = await mirror<{ balances: { balance: number }[] }>(`/api/v1/balances?account.id=${cuenta}`);
  return BigInt(d.balances[0]?.balance ?? 0);
}

// Enlaces a HashScan (el explorador público de Hedera).
export const hashscan = {
  tx: (txId: string) => `${RED.hashscan}/transaction/${encodeURIComponent(txId)}`,
  cuenta: (c: string) => `${RED.hashscan}/account/${c}`,
  nft: (token: string, serial: string) => `${RED.hashscan}/token/${token}/${serial}`,
  token: (token: string) => `${RED.hashscan}/token/${token}`,
  tema: (tema: string) => `${RED.hashscan}/topic/${tema}`,
};
