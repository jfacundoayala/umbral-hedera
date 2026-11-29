// Cobro por x402 en Hedera, con la librería oficial (@x402/hedera, esquema "exact").
// UMBRAL hace de servidor del recurso y de facilitador: recibe la transferencia firmada por quien paga,
// la verifica, la firma como pagador de la comisión de red y la manda a Hedera.
import { createHederaClient, createHederaSignAndSubmitTransaction, createHederaVerifyPayerSignature, PrivateKey, toFacilitatorHederaSigner } from "@x402/hedera";
import { ExactHederaScheme } from "@x402/hedera/exact/facilitator";
import type { PaymentPayload, PaymentRequired, PaymentRequirements } from "@x402/core/types";
import { operador } from "./servidor.js";

/** Precio de una lectura del curador: 0,5 HBAR (en tinybars, el "asset" 0.0.0 es HBAR). */
export const PRECIO_CURADURIA = "50000000";

export function requisitos(): PaymentRequirements {
  const { cuenta } = operador();
  return {
    scheme: "exact",
    network: "hedera:testnet",
    asset: "0.0.0",
    amount: PRECIO_CURADURIA,
    payTo: cuenta,
    maxTimeoutSeconds: 120,
    extra: { feePayer: cuenta },
  };
}

export function pagoRequerido(url: string): PaymentRequired {
  return {
    x402Version: 2,
    error: "Hace falta pagar para pedir una lectura del curador.",
    resource: { url, description: "Lectura curatorial de una obra de UMBRAL, escrita por un agente con Hedera Agent Kit", mimeType: "application/json", serviceName: "UMBRAL · curador" },
    accepts: [requisitos()],
  };
}

let facilitador: ExactHederaScheme | null = null;
function elFacilitador() {
  if (!facilitador) {
    const { cuenta } = operador();
    const texto = process.env.HEDERA_OPERATOR_KEY!.trim();
    const clave = texto.startsWith("30") && texto.length > 64 ? PrivateKey.fromStringDer(texto) : PrivateKey.fromStringED25519(texto);
    const firmante = toFacilitatorHederaSigner({
      getAddresses: () => [cuenta],
      signAndSubmitTransaction: createHederaSignAndSubmitTransaction((red) => createHederaClient(red), clave),
      verifyPayerSignature: createHederaVerifyPayerSignature(),
      preflightTransfer: async () => ({ ok: true }),
    });
    facilitador = new ExactHederaScheme(firmante);
  }
  return facilitador;
}

const decodificar = (h: string): PaymentPayload => JSON.parse(Buffer.from(h, "base64").toString("utf8")) as PaymentPayload;
export const codificar = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64");

/** Verifica y cobra un pago x402. Devuelve el id de la transacción en Hedera o el motivo del rechazo. */
export async function cobrar(cabecera: string): Promise<{ ok: true; tx: string; pagador?: string } | { ok: false; motivo: string }> {
  let pago: PaymentPayload;
  try {
    pago = decodificar(cabecera);
  } catch {
    return { ok: false, motivo: "La cabecera de pago no se pudo leer." };
  }
  const req = requisitos();
  const f = elFacilitador();
  const v = await f.verify(pago, req);
  if (!v.isValid) return { ok: false, motivo: v.invalidMessage ?? v.invalidReason ?? "Pago inválido." };
  const s = await f.settle(pago, req);
  if (!s.success) return { ok: false, motivo: s.errorMessage ?? s.errorReason ?? "No se pudo cobrar." };
  return { ok: true, tx: s.transaction, pagador: s.payer };
}
