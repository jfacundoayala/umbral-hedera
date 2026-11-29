// Un agente que le compra una lectura al curador de UMBRAL por x402, como lo haría cualquier otro agente de IA.
// 1) Pide la lectura → recibe 402 con lo que hay que pagar. 2) Firma la transferencia con @x402/hedera.
// 3) Repite el pedido con la cabecera PAYMENT-SIGNATURE → UMBRAL cobra, su agente escribe y lo publica en HCS.
// Uso: npm run agente -- <url de la app> <token de la obra>
import fs from "node:fs";
import { createClientHederaSigner, PrivateKey } from "@x402/hedera";
import { ExactHederaScheme } from "@x402/hedera/exact/client";
import type { PaymentRequired } from "@x402/core/types";

const [url = "http://localhost:3000", token] = process.argv.slice(2);
if (!token) {
  console.error("Uso: npm run agente -- <url de la app> <token de la obra>");
  process.exit(1);
}
// Paga con la cuenta "publico" que creó la prueba completa.
const { id, clave } = JSON.parse(fs.readFileSync(new URL("./salida/publico.json", import.meta.url), "utf8")) as { id: string; clave: string };
const destino = `${url.replace(/\/$/, "")}/api/curaduria`;
const cuerpo = JSON.stringify({ token });

const r1 = await fetch(destino, { method: "POST", headers: { "Content-Type": "application/json" }, body: cuerpo });
if (r1.status !== 402) throw new Error(`Esperaba 402 y llegó ${r1.status}`);
const requerido = (await r1.json()) as PaymentRequired;
const req = requerido.accepts[0];
console.log(`402: hay que pagar ${Number(req.amount) / 1e8} HBAR a ${req.payTo} en ${req.network}`);

const pago = await new ExactHederaScheme(createClientHederaSigner(id, PrivateKey.fromStringDer(clave))).createPaymentPayload(requerido.x402Version, req);
const cabecera = Buffer.from(JSON.stringify({ x402Version: requerido.x402Version, resource: requerido.resource, accepted: req, payload: pago.payload })).toString("base64");

const r2 = await fetch(destino, { method: "POST", headers: { "Content-Type": "application/json", "PAYMENT-SIGNATURE": cabecera }, body: cuerpo });
const respuesta = r2.headers.get("PAYMENT-RESPONSE");
console.log(r2.status, await r2.json());
if (respuesta) console.log("Comprobante x402:", JSON.parse(Buffer.from(respuesta, "base64").toString("utf8")));
