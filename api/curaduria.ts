// Lectura del curador (Agent Kit), cobrada por x402.
// Sin pago: responde 402 con lo que hay que pagar. Con la cabecera PAYMENT-SIGNATURE: cobra, el agente escribe y se publica en HCS.
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { curar } from "../lib/curador.js";
import { ErrorPedido } from "../lib/servidor.js";
import { cobrar, codificar, pagoRequerido } from "../lib/x402.js";

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Solo POST." });
  const cuerpo = (typeof req.body === "string" ? JSON.parse(req.body) : req.body) ?? {};
  const token = String(cuerpo.token ?? "");
  if (!/^0\.0\.\d+$/.test(token)) return res.status(400).json({ ok: false, error: "Falta la obra." });

  const cabecera = (req.headers["payment-signature"] ?? req.headers["x-payment"]) as string | undefined;
  const url = `https://${req.headers.host}/api/curaduria`;
  if (!cabecera) {
    const requerido = pagoRequerido(url);
    res.setHeader("PAYMENT-REQUIRED", codificar(requerido));
    return res.status(402).json(requerido);
  }
  try {
    const pago = await cobrar(cabecera);
    if (!pago.ok) {
      const requerido = { ...pagoRequerido(url), error: pago.motivo };
      res.setHeader("PAYMENT-REQUIRED", codificar(requerido));
      return res.status(402).json(requerido);
    }
    res.setHeader("PAYMENT-RESPONSE", codificar({ success: true, transaction: pago.tx, network: "hedera:testnet", payer: pago.pagador }));
    const curaduria = await curar(token, pago.tx);
    return res.status(200).json({ ok: true, ...curaduria });
  } catch (e) {
    if (e instanceof ErrorPedido) return res.status(e.estado).json({ ok: false, error: e.message });
    console.error(e);
    return res.status(500).json({ ok: false, error: "El curador no pudo escribir ahora. Si ya pagaste, el comprobante quedó en HashScan." });
  }
}
