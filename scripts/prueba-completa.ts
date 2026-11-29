// Prueba de punta a punta en Testnet, sin navegador: hace todo lo que hace la app y deja los comprobantes.
// Crea dos cuentas de prueba (una artista y una persona del público) con HBAR de la cuenta UMBRAL.
// Uso: npm run prueba   →   escribe docs/txs.md
import fs from "node:fs";
import { AccountCreateTransaction, AccountId, Client, Hbar, PrivateKey, TransferTransaction } from "@hiero-ledger/sdk";
import { ExactHederaScheme } from "@x402/hedera/exact/client";
import { createClientHederaSigner, PrivateKey as ClaveX402 } from "@x402/hedera";
import { curar } from "../lib/curador.js";
import { continuar, exponer, operador } from "../lib/servidor.js";
import { cobrar, codificar, requisitos } from "../lib/x402.js";
import { codigoDe, memoDe, PRECIO, RED, repartir, sha256, type Documento } from "../src/compartido.js";
import { faltan } from "./env.js";

faltan(["HEDERA_OPERATOR_ID", "HEDERA_OPERATOR_KEY", "PINATA_JWT", "CATALOGO_TEMA"]);
const { cliente, cuenta: umbral } = operador();
const filas: string[] = [];
const enlace = (tx: string) => `${RED.hashscan}/transaction/${encodeURIComponent(tx)}`;
const anotar = (que: string, tx: string) => {
  filas.push(`| ${que} | [${tx}](${enlace(tx)}) |`);
  console.log(`✔ ${que}\n  ${enlace(tx)}`);
};
const sal = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("");

async function cuentaNueva(nombre: string) {
  const clave = PrivateKey.generateED25519();
  const r = await (
    await new AccountCreateTransaction().setKeyWithoutAlias(clave.publicKey).setInitialBalance(new Hbar(12)).setMaxAutomaticTokenAssociations(-1).setAccountMemo(`umbral prueba · ${nombre}`).execute(cliente)
  ).getReceipt(cliente);
  const id = r.accountId!.toString();
  fs.mkdirSync(new URL("./salida/", import.meta.url), { recursive: true });
  fs.writeFileSync(new URL(`./salida/${nombre}.json`, import.meta.url), JSON.stringify({ id, clave: clave.toStringDer() }));
  console.log(`Cuenta de prueba (${nombre}): ${id}`);
  return { id, clave, cliente: Client.forTestnet().setOperator(id, clave) };
}

async function pagar(de: Awaited<ReturnType<typeof cuentaNueva>>, a: Record<string, bigint>, memo: string) {
  const total = Object.values(a).reduce((x, y) => x + y, 0n);
  const tx = new TransferTransaction().setTransactionMemo(memo).addHbarTransfer(AccountId.fromString(de.id), Hbar.fromTinybars((-total).toString()));
  for (const [c, m] of Object.entries(a)) tx.addHbarTransfer(AccountId.fromString(c), Hbar.fromTinybars(m.toString()));
  const resp = await tx.execute(de.cliente);
  await resp.getReceipt(de.cliente);
  return resp.transactionId.toString();
}

// Foto de prueba: un PNG de 1×1.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");

const artista = await cuentaNueva("artista");
const publico = await cuentaNueva("publico");

// 1. Exponer
const obra: Documento = {
  tipo: "obra",
  texto: "",
  titulo: "Vendimia de piedra",
  descripcion: "Obra de prueba para mostrar UMBRAL en la Testnet de Hedera.",
  nombre: "Artista de prueba",
  derechos: "autoria",
  foto: await sha256(PNG),
  creado: new Date().toISOString(),
  sal: sal(),
};
const txObra = await pagar(artista, { [umbral]: PRECIO.exponer }, memoDe("obra", await codigoDe(obra)));
anotar("Exponer una obra: 2 HBAR a UMBRAL", txObra);
const expuesta = await exponer({ tx: txObra, doc: obra, foto: { tipo: "image/png", base64: PNG.toString("base64") } });
console.log("  Colección (HTS):", expuesta.token, "· tema (HCS):", expuesta.tema, "· contrato:", expuesta.contrato ?? "(sin contrato)");
filas.push(`| Colección de la obra (HTS, regalía 10%) | [${expuesta.token}](${RED.hashscan}/token/${expuesta.token}) |`);
filas.push(`| Tema de las huellas (HCS) | [${expuesta.tema}](${RED.hashscan}/topic/${expuesta.tema}) |`);
filas.push(`| NFT n.º 1 de la obra, para la artista | [${expuesta.token} #1](${RED.hashscan}/token/${expuesta.token}/1) |`);
filas.push(`| Metadata de la obra en IPFS (HIP-412) | \`ipfs://${expuesta.meta}\` |`);

// 2. Continuar la obra
const parte = repartir(PRECIO.continuar);
const h1: Documento = { tipo: "huella", texto: "Me hizo pensar en las manos que cosechan antes de que salga el sol.", nombre: "Visitante", obra: expuesta.token, padre: "1", creado: new Date().toISOString(), sal: sal() };
const txH1 = await pagar(publico, { [artista.id]: parte.artista, [umbral]: parte.umbral }, memoDe("huella", await codigoDe(h1)));
anotar("Continuar la obra: 0,80 HBAR a la artista y 0,20 a UMBRAL", txH1);
const r1 = await continuar({ tx: txH1, doc: h1 });
console.log("  NFT de la huella:", `${expuesta.token} #${r1.serial}`);

// 3. Continuar una huella
const h2: Documento = { tipo: "huella", texto: "Y en el silencio del pie de la montaña cuando termina el día.", nombre: "Visitante", obra: expuesta.token, padre: r1.serial, creado: new Date().toISOString(), sal: sal() };
const txH2 = await pagar(publico, { [artista.id]: parte.artista, [umbral]: parte.umbral }, memoDe("huella", await codigoDe(h2)));
anotar("Continuar una huella", txH2);
const r2 = await continuar({ tx: txH2, doc: h2 });
filas.push(`| NFT de una huella, para quien la dejó | [${expuesta.token} #${r2.serial}](${RED.hashscan}/token/${expuesta.token}/${r2.serial}) |`);

// 4. Repetir un pago: tiene que devolver lo mismo, sin crear nada nuevo
const otra = await continuar({ tx: txH2, doc: h2 });
console.log(otra.repetida ? "✔ Un pago repetido no crea otra huella" : "✘ El pago repetido creó otra huella");

// 5. Apoyar
const apoyo = repartir(2n * 100_000_000n);
const txApoyo = await pagar(publico, { [artista.id]: apoyo.artista, [umbral]: apoyo.umbral }, `umbral:apoyo:${expuesta.token}`);
anotar("Apoyar: 2 HBAR (1,40 a la artista, 0,60 a UMBRAL)", txApoyo);

// 6. El curador (Agent Kit), cobrado por x402
if (process.env.GROQ_API_KEY || process.env.OPENAI_API_KEY) {
  const req = requisitos();
  const pagoX402 = await new ExactHederaScheme(createClientHederaSigner(publico.id, ClaveX402.fromStringDer(publico.clave.toStringDer()))).createPaymentPayload(2, req);
  const cobro = await cobrar(codificar({ x402Version: 2, accepted: req, payload: pagoX402.payload }));
  if (!cobro.ok) throw new Error(`x402 rechazado: ${cobro.motivo}`);
  anotar("Pago x402 de 0,5 HBAR por una lectura del curador (UMBRAL paga la comisión de red)", cobro.tx);
  const lectura = await curar(expuesta.token, cobro.tx);
  console.log("  Lectura del curador:", lectura.texto);
} else console.log("(Sin clave de IA: se salta el curador)");

const md = `# Transacciones verificadas en la Testnet de Hedera

Generado por \`npm run prueba\` el ${new Date().toLocaleString("es-AR")}. Cuentas de prueba: artista [${artista.id}](${RED.hashscan}/account/${artista.id}), público [${publico.id}](${RED.hashscan}/account/${publico.id}). UMBRAL: [${umbral}](${RED.hashscan}/account/${umbral}).

| Qué | Comprobante |
|---|---|
${filas.join("\n")}
`;
fs.mkdirSync(new URL("../docs/", import.meta.url), { recursive: true });
fs.writeFileSync(new URL("../docs/txs.md", import.meta.url), md);
console.log("\nListo: docs/txs.md");
for (const c of [cliente, artista.cliente, publico.cliente]) c.close();
