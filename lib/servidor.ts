// El servidor de UMBRAL: es el único que tiene la clave de la cuenta UMBRAL.
// Nunca publica sin antes ver el pago en el Mirror Node: que salió bien, que el memo trae
// el mismo código del contenido, que los montos y el reparto son los correctos y que ese pago no se usó.
import {
  AccountId,
  Client,
  ContractExecuteTransaction,
  ContractFunctionParameters,
  ContractId,
  CustomRoyaltyFee,
  Hbar,
  NftId,
  PrivateKey,
  TokenAirdropTransaction,
  TokenCreateTransaction,
  TokenId,
  TokenMintTransaction,
  TokenSupplyType,
  TokenType,
  TopicCreateTransaction,
  TopicId,
  TopicMessageSubmitTransaction,
  type TransactionReceipt,
} from "@hiero-ledger/sdk";
import {
  codigoDe,
  esCuenta,
  MAX_MENSAJE,
  memoDe,
  PRECIO,
  RED,
  REGALIA,
  repartir,
  sha256,
  txParaMirror,
  type Documento,
  type MensajeHuella,
  type MensajeObra,
} from "../src/compartido.js";

export class ErrorPedido extends Error {
  estado: number;
  constructor(estado: number, mensaje: string) {
    super(mensaje);
    this.estado = estado;
  }
}

function env(nombre: string): string {
  const v = process.env[nombre];
  if (!v) throw new Error(`Falta la variable de entorno ${nombre}`);
  return v;
}

let _cliente: Client | null = null;
let _clave: PrivateKey | null = null;

export function operador() {
  if (!_cliente) {
    const id = AccountId.fromString(env("HEDERA_OPERATOR_ID"));
    const texto = env("HEDERA_OPERATOR_KEY").trim();
    // La clave DER de HashPack (seed-to-der.js) es ED25519. Si viene en hexadecimal, también la aceptamos.
    _clave = texto.startsWith("30") && texto.length > 64 ? PrivateKey.fromStringDer(texto) : PrivateKey.fromStringED25519(texto);
    _cliente = Client.forTestnet().setOperator(id, _clave);
    _cliente.setDefaultMaxTransactionFee(new Hbar(30));
  }
  return { cliente: _cliente, clave: _clave!, cuenta: _cliente.operatorAccountId!.toString() };
}

export const temaCatalogo = () => env("CATALOGO_TEMA");

// ---------------------------------------------------------------- Mirror Node

async function mirror<T>(ruta: string): Promise<T | null> {
  const r = await fetch(`${RED.mirror}${ruta}`);
  if (r.status === 404) return null;
  if (!r.ok) throw new Error(`Mirror Node respondió ${r.status}`);
  return (await r.json()) as T;
}

type TxMirror = {
  result: string;
  name: string;
  memo_base64: string;
  transaction_id: string;
  transfers: { account: string; amount: number }[];
};

/** Busca el pago en el Mirror Node. Tarda unos segundos en aparecer, por eso reintenta. */
async function pagoEnLaRed(txId: string): Promise<TxMirror> {
  for (let i = 0; i < 8; i++) {
    if (i) await new Promise((r) => setTimeout(r, 1500));
    const d = await mirror<{ transactions: TxMirror[] }>(`/api/v1/transactions/${encodeURIComponent(txParaMirror(txId))}`);
    const tx = d?.transactions?.find((t) => t.result === "SUCCESS") ?? d?.transactions?.[0];
    if (tx) return tx;
  }
  throw new ErrorPedido(409, "El pago todavía no aparece en la red. Esperá unos segundos y volvé a intentar.");
}

/** Todos los mensajes de un tema, decodificados. */
export async function mensajesDe<T>(tema: string): Promise<(T & { consenso: string; secuencia: number })[]> {
  const salida: (T & { consenso: string; secuencia: number })[] = [];
  let ruta: string | null = `/api/v1/topics/${tema}/messages?limit=100&order=asc`;
  while (ruta) {
    const d: { messages: { message: string; consensus_timestamp: string; sequence_number: number }[]; links?: { next?: string | null } } | null = await mirror(ruta);
    if (!d) break;
    for (const m of d.messages) {
      try {
        salida.push({ ...(JSON.parse(Buffer.from(m.message, "base64").toString("utf8")) as T), consenso: m.consensus_timestamp, secuencia: m.sequence_number });
      } catch {
        /* un mensaje que no es nuestro: se ignora */
      }
    }
    ruta = d.links?.next ?? null;
  }
  return salida;
}

const neto = (tx: TxMirror, cuenta: string) => tx.transfers.filter((t) => t.account === cuenta).reduce((s, t) => s + BigInt(t.amount), 0n);

/** Comprueba el pago: bien hecho, con el memo del contenido y con lo que tiene que recibir cada cuenta. */
async function verificarPago(txId: string, memo: string, recibe: Record<string, bigint>) {
  if (!/^0\.0\.\d+@\d+\.\d+$/.test(txId)) throw new ErrorPedido(400, "Ese comprobante no tiene el formato de Hedera.");
  const tx = await pagoEnLaRed(txId);
  if (tx.result !== "SUCCESS") throw new ErrorPedido(400, "Ese pago no salió bien en la red.");
  if (tx.name !== "CRYPTOTRANSFER") throw new ErrorPedido(400, "Ese comprobante no es un pago.");
  if (Buffer.from(tx.memo_base64 ?? "", "base64").toString("utf8") !== memo) {
    throw new ErrorPedido(400, "El pago no corresponde a este contenido (el código del memo no coincide).");
  }
  for (const [cuenta, monto] of Object.entries(recibe)) {
    if (neto(tx, cuenta) < monto) throw new ErrorPedido(400, `El pago no le dio a ${cuenta} lo que le corresponde.`);
  }
  return { pagador: txId.split("@")[0] };
}

// ---------------------------------------------------------------- IPFS (Pinata)

async function subirIPFS(nombre: string, datos: Uint8Array | string, tipo: string): Promise<string> {
  const form = new FormData();
  form.append("network", "public");
  form.append("file", new Blob([datos as BlobPart], { type: tipo }), nombre);
  const r = await fetch("https://uploads.pinata.cloud/v3/files", {
    method: "POST",
    headers: { Authorization: `Bearer ${env("PINATA_JWT")}` },
    body: form,
  });
  if (!r.ok) throw new Error(`IPFS (Pinata) respondió ${r.status}: ${(await r.text()).slice(0, 200)}`);
  const j = (await r.json()) as { data?: { cid?: string } };
  if (!j.data?.cid) throw new Error("IPFS no devolvió el código del archivo.");
  return j.data.cid;
}

// ---------------------------------------------------------------- Validaciones del contenido

const TIPOS_FOTO = ["image/jpeg", "image/png", "image/webp"];
const TIPOS_AUDIO = ["audio/mpeg", "audio/mp4", "audio/x-m4a", "audio/webm", "audio/ogg"];
export const MAX_ARCHIVO = { foto: 2 * 1024 * 1024, audio: 1024 * 1024 };

type Archivo = { tipo: string; base64: string };

function texto(v: unknown, max: number, campo: string, obligatorio = true): string {
  if (typeof v !== "string") {
    if (!obligatorio && (v === undefined || v === null)) return "";
    throw new ErrorPedido(400, `Falta ${campo}.`);
  }
  const t = v.trim();
  if (obligatorio && !t) throw new ErrorPedido(400, `Falta ${campo}.`);
  if (t.length > max) throw new ErrorPedido(400, `${campo} es demasiado largo.`);
  return v;
}

function documentoDe(d: unknown, tipo: Documento["tipo"]): Documento {
  if (!d || typeof d !== "object") throw new ErrorPedido(400, "Falta el documento.");
  const x = d as Record<string, unknown>;
  if (x.tipo !== tipo) throw new ErrorPedido(400, "El documento no es del tipo correcto.");
  if (typeof x.sal !== "string" || !/^[0-9a-f]{32}$/.test(x.sal)) throw new ErrorPedido(400, "Documento inválido.");
  if (typeof x.creado !== "string" || Number.isNaN(Date.parse(x.creado))) throw new ErrorPedido(400, "Fecha inválida.");
  const hex = (v: unknown) => (v === undefined ? undefined : typeof v === "string" && /^[0-9a-f]{64}$/.test(v) ? v : (() => { throw new ErrorPedido(400, "Código de archivo inválido."); })());
  return {
    tipo,
    texto: texto(x.texto ?? "", 300, "El texto", tipo === "huella"),
    nombre: texto(x.nombre, 80, "El nombre"),
    titulo: tipo === "obra" ? texto(x.titulo, 120, "El título") : undefined,
    descripcion: tipo === "obra" ? texto(x.descripcion, 400, "La descripción", false) || undefined : undefined,
    foto: hex(x.foto),
    audio: hex(x.audio),
    derechos: tipo === "obra" ? (["autoria", "dominio_publico", "autorizacion"].includes(x.derechos as string) ? (x.derechos as Documento["derechos"]) : (() => { throw new ErrorPedido(400, "Falta declarar los derechos."); })()) : undefined,
    obra: tipo === "huella" ? (typeof x.obra === "string" && esCuenta(x.obra) ? x.obra : (() => { throw new ErrorPedido(400, "Obra inválida."); })()) : undefined,
    padre: tipo === "huella" ? (typeof x.padre === "string" && /^\d{1,6}$/.test(x.padre) ? x.padre : (() => { throw new ErrorPedido(400, "Huella inválida."); })()) : undefined,
    creado: x.creado,
    sal: x.sal,
  };
}

async function archivoDe(a: unknown, codigo: string | undefined, tipos: string[], max: number, campo: string) {
  if (!codigo) return null;
  if (!a || typeof a !== "object") throw new ErrorPedido(400, `Falta ${campo}.`);
  const { tipo, base64 } = a as Archivo;
  if (!tipos.includes(tipo)) throw new ErrorPedido(400, `${campo}: formato no admitido.`);
  const bytes = Buffer.from(base64 ?? "", "base64");
  if (!bytes.length || bytes.length > max) throw new ErrorPedido(400, `${campo}: demasiado grande.`);
  if ((await sha256(bytes)) !== codigo) throw new ErrorPedido(400, `${campo} no es el que se firmó.`);
  return { tipo, bytes };
}

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "audio/mpeg": "mp3", "audio/mp4": "m4a", "audio/x-m4a": "m4a", "audio/webm": "webm", "audio/ogg": "ogg" };

// ---------------------------------------------------------------- Hedera

async function ejecutar(tx: { execute: (c: Client) => Promise<{ getReceipt: (c: Client) => Promise<TransactionReceipt> }> }): Promise<TransactionReceipt> {
  const { cliente } = operador();
  const resp = await tx.execute(cliente);
  return resp.getReceipt(cliente);
}

/** Antes de crear nada en la red: el mensaje tiene que entrar en HCS. */
function cabe(mensaje: object) {
  if (Buffer.byteLength(JSON.stringify(mensaje)) > MAX_MENSAJE) throw new ErrorPedido(400, "El texto es demasiado largo para publicarlo. Acortalo un poco.");
}

/** Un mismo pago no se procesa dos veces a la vez. */
const enCurso = new Set<string>();
export async function unaVez<T>(txId: string, f: () => Promise<T>): Promise<T> {
  if (enCurso.has(txId)) throw new ErrorPedido(409, "Ese pago ya se está procesando. Esperá unos segundos.");
  enCurso.add(txId);
  try {
    return await f();
  } finally {
    enCurso.delete(txId);
  }
}

export async function publicarEnTema(tema: string, mensaje: object) {
  cabe(mensaje);
  const json = JSON.stringify(mensaje);
  const r = await ejecutar(new TopicMessageSubmitTransaction().setTopicId(TopicId.fromString(tema)).setMessage(json));
  return r.topicSequenceNumber?.toString() ?? "";
}

/** Manda el NFT a su dueño. Si su cuenta acepta tokens nuevos, llega directo; si no, queda para reclamarlo en HashPack. */
async function entregarNft(token: string, serial: number, a: string) {
  const { cuenta } = operador();
  await ejecutar(new TokenAirdropTransaction().addNftTransfer(new NftId(TokenId.fromString(token), serial), AccountId.fromString(cuenta), AccountId.fromString(a)));
}

/** Anota la obra en el contrato UmbralRegistro. Si no hay contrato configurado, sigue sin él. */
async function registrarEnContrato(token: string, artista: string, tema: string, digest: string) {
  const id = process.env.REGISTRO_CONTRATO;
  if (!id) return null;
  const r = await ejecutar(
    new ContractExecuteTransaction()
      .setContractId(ContractId.fromString(id))
      .setGas(200_000)
      .setFunction(
        "registrar",
        new ContractFunctionParameters()
          .addAddress(TokenId.fromString(token).toSolidityAddress())
          .addAddress(AccountId.fromString(artista).toSolidityAddress())
          .addUint64(Number(TopicId.fromString(tema).num))
          .addBytes32(Buffer.from(digest, "hex")),
      ),
  );
  return r.status.toString() === "SUCCESS" ? id : null;
}

// ---------------------------------------------------------------- Acciones

/** Exponer una obra: pago de 2 HBAR a UMBRAL → colección HTS + tema HCS + NFT n.º 1 para el artista. */
export async function exponer(cuerpo: { tx?: unknown; doc?: unknown; foto?: unknown; audio?: unknown }) {
  const txId = String(cuerpo.tx ?? "");
  const doc = documentoDe(cuerpo.doc, "obra");
  const digest = await codigoDe(doc);
  const { cuenta: umbral, clave } = operador();
  const { pagador: artista } = await verificarPago(txId, memoDe("obra", digest), { [umbral]: PRECIO.exponer });

  const catalogo = await mensajesDe<MensajeObra>(temaCatalogo());
  const ya = catalogo.find((o) => o.tx === txId || o.digest === digest);
  if (ya) return { token: ya.token, tema: ya.tema, repetida: true };

  cabe({ t: "obra", token: "0.0.9999999", tema: "0.0.9999999", artista, titulo: doc.titulo, nombre: doc.nombre, foto: "x".repeat(59), audio: doc.audio ? "x".repeat(59) : null, meta: "x".repeat(59), digest, tx: txId, creado: doc.creado });
  const foto = await archivoDe(cuerpo.foto, doc.foto, TIPOS_FOTO, MAX_ARCHIVO.foto, "La foto");
  const audio = await archivoDe(cuerpo.audio, doc.audio, TIPOS_AUDIO, MAX_ARCHIVO.audio, "El audio");

  // 1. Archivos y metadata a IPFS (formato HIP-412).
  const cidFoto = foto ? await subirIPFS(`foto.${EXT[foto.tipo]}`, foto.bytes, foto.tipo) : null;
  const cidAudio = audio ? await subirIPFS(`audio.${EXT[audio.tipo]}`, audio.bytes, audio.tipo) : null;
  const metadata = {
    name: doc.titulo,
    creator: doc.nombre,
    description: doc.descripcion ?? "",
    ...(cidFoto ? { image: `ipfs://${cidFoto}`, type: foto!.tipo } : {}),
    ...(cidAudio ? { files: [{ uri: `ipfs://${cidAudio}`, type: audio!.tipo }] } : {}),
    format: "HIP412@2.0.0",
    properties: { umbral: "obra", artista, derechos: doc.derechos, digest, pago: txId, creado: doc.creado },
  };
  const cidMeta = await subirIPFS("obra.json", JSON.stringify(metadata), "application/json");

  // 2. El tema HCS donde van a vivir las huellas de la obra. Solo UMBRAL publica, después de ver cada pago.
  const titulo = doc.titulo!.slice(0, 60);
  const rTema = await ejecutar(new TopicCreateTransaction().setTopicMemo(`UMBRAL · huellas de ${titulo}`.slice(0, 100)).setSubmitKey(clave.publicKey));
  const tema = rTema.topicId!.toString();

  // 3. La colección de la obra. Sin clave de administración ni de comisiones: nadie puede cambiar la regalía.
  const regalia = new CustomRoyaltyFee().setNumerator(REGALIA.numerador).setDenominator(REGALIA.denominador).setFeeCollectorAccountId(AccountId.fromString(artista));
  const rToken = await ejecutar(
    new TokenCreateTransaction()
      .setTokenName(`UMBRAL · ${titulo}`.slice(0, 100))
      .setTokenSymbol("UMBRAL")
      .setTokenType(TokenType.NonFungibleUnique)
      .setSupplyType(TokenSupplyType.Finite)
      .setMaxSupply(10_000)
      .setTreasuryAccountId(AccountId.fromString(umbral))
      .setSupplyKey(clave.publicKey)
      .setCustomFees([regalia])
      .setTokenMemo(`umbral obra · huellas en ${tema}`)
      .setMaxTransactionFee(new Hbar(50)),
  );
  const token = rToken.tokenId!.toString();

  // 4. El NFT n.º 1 es la obra, para el artista.
  const rMint = await ejecutar(new TokenMintTransaction().setTokenId(TokenId.fromString(token)).setMetadata([Buffer.from(`ipfs://${cidMeta}`)]));
  const serial = Number(rMint.serials[0]);
  await entregarNft(token, serial, artista);

  // 5. Registro público en el contrato (Hedera Smart Contract Service).
  const contrato = await registrarEnContrato(token, artista, tema, digest);

  // 6. La obra entra al catálogo.
  const mensaje: MensajeObra = { t: "obra", token, tema, artista, titulo: doc.titulo!, nombre: doc.nombre, foto: cidFoto, audio: cidAudio, meta: cidMeta, digest, tx: txId, creado: doc.creado };
  await publicarEnTema(temaCatalogo(), mensaje);
  return { token, tema, serial, meta: cidMeta, contrato };
}

/** Continuar una obra o una huella: pago de 1 HBAR (0,8 artista, 0,2 UMBRAL) → mensaje en el tema de la obra + NFT de la huella. */
export async function continuar(cuerpo: { tx?: unknown; doc?: unknown }) {
  const txId = String(cuerpo.tx ?? "");
  const doc = documentoDe(cuerpo.doc, "huella");
  const digest = await codigoDe(doc);
  const { cuenta: umbral } = operador();

  const obra = (await mensajesDe<MensajeObra>(temaCatalogo())).find((o) => o.token === doc.obra);
  if (!obra) throw new ErrorPedido(404, "Esa obra no existe.");
  const parte = repartir(PRECIO.continuar);
  const { pagador } = await verificarPago(txId, memoDe("huella", digest), { [obra.artista]: parte.artista, [umbral]: parte.umbral });
  if (pagador === obra.artista) throw new ErrorPedido(400, "No podés continuar tu propia obra.");

  const huellas = await mensajesDe<MensajeHuella>(obra.tema);
  const ya = huellas.find((h) => h.tx === txId || h.digest === digest);
  if (ya) return { serial: ya.serial, repetida: true };
  if (doc.padre !== "1" && !huellas.some((h) => h.serial === doc.padre)) throw new ErrorPedido(404, "Esa huella no existe.");

  cabe({ t: "huella", serial: "99999", padre: doc.padre, texto: doc.texto, nombre: doc.nombre, autor: pagador, meta: "x".repeat(59), digest, tx: txId, creado: doc.creado });
  const metadata = {
    name: `Huella de ${doc.nombre}`.slice(0, 100),
    creator: doc.nombre,
    description: doc.texto,
    ...(obra.foto ? { image: `ipfs://${obra.foto}`, type: "image/jpeg" } : {}),
    format: "HIP412@2.0.0",
    properties: { umbral: "huella", obra: obra.token, titulo: obra.titulo, padre: doc.padre, autor: pagador, digest, pago: txId, creado: doc.creado },
  };
  const cidMeta = await subirIPFS("huella.json", JSON.stringify(metadata), "application/json");
  const rMint = await ejecutar(new TokenMintTransaction().setTokenId(TokenId.fromString(obra.token)).setMetadata([Buffer.from(`ipfs://${cidMeta}`)]));
  const serial = Number(rMint.serials[0]);

  const mensaje: MensajeHuella = { t: "huella", serial: String(serial), padre: doc.padre!, texto: doc.texto, nombre: doc.nombre, autor: pagador, meta: cidMeta, digest, tx: txId, creado: doc.creado };
  await publicarEnTema(obra.tema, mensaje);
  await entregarNft(obra.token, serial, pagador);
  return { serial: String(serial), meta: cidMeta };
}
