// Lo que comparten la app y el servidor: precios, red, el documento que se firma y los mensajes de HCS.
// Si se cambia algo acá, cambia para los dos lados a la vez.

/** 1 HBAR = 100.000.000 tinybars. */
export const TINYBARS = 100_000_000n;

/** Precios de prueba (hipótesis, no un modelo validado), en tinybars. */
export const PRECIO = {
  exponer: 2n * TINYBARS,
  continuar: 1n * TINYBARS,
};

/** Del pago por continuar o apoyar, lo que va al artista. El resto va a UMBRAL. */
export const PARTE_ARTISTA = 80n;

/** Regalía de cada reventa de un NFT de la obra, para el artista. La cobra la red (HTS). */
export const REGALIA = { numerador: 10, denominador: 100 };

/** Reparte un monto en artista y UMBRAL. Lo que no se divide exacto queda para el artista. */
export function repartir(total: bigint) {
  const umbral = (total * (100n - PARTE_ARTISTA)) / 100n;
  return { artista: total - umbral, umbral };
}

export const RED = {
  nombre: "Testnet de Hedera",
  mirror: "https://testnet.mirrornode.hedera.com",
  hashscan: "https://hashscan.io/testnet",
};

export type Derechos = "autoria" | "dominio_publico" | "autorizacion";

/** Lo que firma quien expone o continúa. Su SHA-256 va en el memo del pago. */
export type Documento = {
  tipo: "obra" | "huella";
  texto: string;
  nombre: string;
  titulo?: string;
  descripcion?: string;
  /** SHA-256 (hex) del archivo de la foto. */
  foto?: string;
  /** SHA-256 (hex) del archivo de audio. */
  audio?: string;
  derechos?: Derechos;
  /** En una huella: la colección (token) de la obra y el número de la huella que continúa ("1" es la obra). */
  obra?: string;
  padre?: string;
  creado: string;
  /** Texto al azar: sin esto, un texto corto se podría adivinar probando códigos. */
  sal: string;
};

/** El documento tal como se firma: siempre las mismas claves, en orden alfabético. */
export function documentoOrdenado(d: Documento): string {
  const t = (x?: string) => (x ?? "").normalize("NFC");
  return JSON.stringify({
    audio: d.audio ?? "",
    creado: d.creado,
    derechos: d.derechos ?? "",
    descripcion: t(d.descripcion),
    foto: d.foto ?? "",
    nombre: t(d.nombre),
    obra: d.obra ?? "",
    padre: d.padre ?? "",
    sal: d.sal,
    texto: t(d.texto),
    tipo: d.tipo,
    titulo: t(d.titulo),
  });
}

const hex = (b: ArrayBuffer) => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");

export async function sha256(datos: Uint8Array | string): Promise<string> {
  const bytes = typeof datos === "string" ? new TextEncoder().encode(datos) : datos;
  return hex(await crypto.subtle.digest("SHA-256", bytes as BufferSource));
}

export const codigoDe = (d: Documento) => sha256(documentoOrdenado(d));

/** El memo del pago une el pago con el contenido: `umbral:obra:<sha256>` o `umbral:huella:<sha256>`. */
export const memoDe = (tipo: Documento["tipo"], digest: string) => `umbral:${tipo}:${digest}`;

// ---------- Mensajes en HCS ----------

/** Mensaje del tema "catálogo": una obra expuesta. */
export type MensajeObra = {
  t: "obra";
  token: string;
  tema: string;
  artista: string;
  titulo: string;
  nombre: string;
  foto: string | null;
  audio: string | null;
  meta: string;
  digest: string;
  tx: string;
  creado: string;
};

/** Mensaje del tema de una obra: una huella que la continúa. */
export type MensajeHuella = {
  t: "huella";
  serial: string;
  padre: string;
  texto: string;
  nombre: string;
  autor: string;
  meta: string;
  digest: string;
  tx: string;
  creado: string;
};

/** HCS acepta hasta 1024 bytes por mensaje sin partirlo. Dejamos margen. */
export const MAX_MENSAJE = 1000;

/** El id que da el SDK ("0.0.5@1700000000.123456789") en el formato del Mirror Node ("0.0.5-1700000000-123456789"). */
export function txParaMirror(txId: string): string {
  const [cuenta, tiempo] = txId.split("@");
  if (!cuenta || !tiempo) return txId;
  return `${cuenta}-${tiempo.replace(".", "-")}`;
}

export const esCuenta = (s: unknown): s is string => typeof s === "string" && /^0\.0\.\d+$/.test(s);
