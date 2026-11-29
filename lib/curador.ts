// El curador de UMBRAL: un agente de IA hecho con Hedera Agent Kit.
// Lee en la red la colección de la obra (HTS) y sus huellas (HCS) con las herramientas del kit
// y escribe una lectura curatorial corta. UMBRAL la publica en el tema de la obra.
// Se cobra por x402: quien la pide (una persona o, sobre todo, otro agente) paga en HBAR por cada lectura.
import { Client as ClienteKit, PrivateKey as ClaveKit } from "@hashgraph/sdk";
import { ChatOpenAI } from "@langchain/openai";
import { AgentMode, coreConsensusQueryPlugin, coreTokenQueryPlugin, HederaLangchainToolkit } from "hedera-agent-kit";
import { createAgent } from "langchain";
import { ErrorPedido, mensajesDe, publicarEnTema, temaCatalogo } from "./servidor.js";
import type { MensajeObra } from "../src/compartido.js";

function modelo() {
  if (process.env.GROQ_API_KEY) {
    return { llm: new ChatOpenAI({ model: "llama-3.3-70b-versatile", apiKey: process.env.GROQ_API_KEY, configuration: { baseURL: "https://api.groq.com/openai/v1" }, temperature: 0.6 }), nombre: "llama-3.3-70b (Groq)" };
  }
  if (process.env.OPENAI_API_KEY) return { llm: new ChatOpenAI({ model: "gpt-4o-mini", apiKey: process.env.OPENAI_API_KEY, temperature: 0.6 }), nombre: "gpt-4o-mini" };
  throw new ErrorPedido(503, "El curador no está configurado (falta la clave del modelo de IA).");
}

function clienteKit() {
  const id = process.env.HEDERA_OPERATOR_ID!;
  const texto = process.env.HEDERA_OPERATOR_KEY!.trim();
  const clave = texto.startsWith("30") && texto.length > 64 ? ClaveKit.fromStringDer(texto) : ClaveKit.fromStringED25519(texto);
  return ClienteKit.forTestnet().setOperator(id, clave);
}

export type Curaduria = { t: "curaduria"; texto: string; modelo: string; pago: string; creado: string };

/** Escribe y publica la lectura curatorial de una obra. `pago` es el comprobante x402. */
export async function curar(token: string, pago: string): Promise<Curaduria> {
  const obra = (await mensajesDe<MensajeObra>(temaCatalogo())).find((o) => o.token === token);
  if (!obra) throw new ErrorPedido(404, "Esa obra no existe.");

  const kit = new HederaLangchainToolkit({
    client: clienteKit(),
    configuration: { plugins: [coreConsensusQueryPlugin, coreTokenQueryPlugin], context: { mode: AgentMode.AUTONOMOUS } },
  });
  const { llm, nombre } = modelo();
  const agente = createAgent({
    model: llm,
    // El kit trae su propia versión de los tipos de LangChain: en ejecución son las mismas herramientas.
    tools: kit.getTools() as unknown as Parameters<typeof createAgent>[0]["tools"],
    systemPrompt: [
      "Sos el curador de UMBRAL, un museo vivo en Hedera. Una obra es una colección de NFTs (HTS) y sus huellas son mensajes JSON en un tema de HCS.",
      "Primero usá tus herramientas: leé los datos del token de la colección y los mensajes del tema de la obra (cada mensaje tiene 'texto', 'nombre' y 'padre').",
      "Después escribí una lectura curatorial en español rioplatense, de 60 a 110 palabras: qué despertó la obra en la gente, qué temas se repiten y cómo se continúan unas huellas a otras.",
      "No inventes huellas que no leíste. Si no hay huellas, decilo y escribí sobre la obra. Respondé solo con la lectura, sin títulos ni listas.",
    ].join(" "),
  });
  const r = await agente.invoke({
    messages: [{ role: "user", content: `Obra: "${obra.titulo}" de ${obra.nombre}. Colección (token): ${obra.token}. Tema de las huellas: ${obra.tema}.` }],
  });
  const ultimo = r.messages[r.messages.length - 1];
  const texto = (typeof ultimo.content === "string" ? ultimo.content : JSON.stringify(ultimo.content)).trim().slice(0, 700);
  if (texto.length < 40) throw new Error("El curador no devolvió una lectura.");

  const curaduria: Curaduria = { t: "curaduria", texto, modelo: nombre, pago, creado: new Date().toISOString() };
  await publicarEnTema(obra.tema, curaduria);
  return curaduria;
}
