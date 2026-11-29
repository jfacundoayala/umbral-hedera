// Se corre una sola vez: crea el tema "catálogo" (HCS) y despliega el contrato UmbralRegistro.
// Uso: npm run preparar
import fs from "node:fs";
import { ContractCreateFlow, TopicCreateTransaction } from "@hiero-ledger/sdk";
import { operador } from "../lib/servidor.js";
import { faltan, guardar } from "./env.js";

faltan(["HEDERA_OPERATOR_ID", "HEDERA_OPERATOR_KEY"]);
const { cliente, clave, cuenta } = operador();
console.log("Cuenta UMBRAL:", cuenta);

if (!process.env.CATALOGO_TEMA) {
  const r = await (await new TopicCreateTransaction().setTopicMemo("UMBRAL · catálogo de obras").setSubmitKey(clave.publicKey).execute(cliente)).getReceipt(cliente);
  const tema = r.topicId!.toString();
  guardar({ CATALOGO_TEMA: tema, VITE_CATALOGO_TEMA: tema });
  console.log("Tema catálogo (HCS):", tema);
} else console.log("Tema catálogo ya existe:", process.env.CATALOGO_TEMA);

if (!process.env.REGISTRO_CONTRATO) {
  const { bytecode } = JSON.parse(fs.readFileSync(new URL("../contrato/salida.json", import.meta.url), "utf8")) as { bytecode: string };
  const resp = await new ContractCreateFlow().setBytecode(bytecode).setGas(1_000_000).execute(cliente);
  const r = await resp.getReceipt(cliente);
  guardar({ REGISTRO_CONTRATO: r.contractId!.toString() });
  console.log("Contrato UmbralRegistro:", r.contractId!.toString());
} else console.log("Contrato ya existe:", process.env.REGISTRO_CONTRATO);

guardar({ VITE_UMBRAL_CUENTA: cuenta });
cliente.close();
console.log("Listo.");
