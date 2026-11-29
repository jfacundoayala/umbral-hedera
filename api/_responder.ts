import type { VercelRequest, VercelResponse } from "@vercel/node";
import { ErrorPedido, unaVez } from "../lib/servidor.js";

/** Envuelve una acción: solo POST, errores en palabras y nunca detalles internos al navegador. */
export function responder(accion: (cuerpo: Record<string, unknown>) => Promise<object>) {
  return async (req: VercelRequest, res: VercelResponse) => {
    if (req.method !== "POST") return res.status(405).json({ ok: false, error: "Solo POST." });
    const cuerpo = (typeof req.body === "string" ? JSON.parse(req.body) : req.body) ?? {};
    try {
      const r = await unaVez(String(cuerpo.tx ?? ""), () => accion(cuerpo));
      return res.status(200).json({ ok: true, ...r });
    } catch (e) {
      if (e instanceof ErrorPedido) return res.status(e.estado).json({ ok: false, error: e.message });
      console.error(e);
      return res.status(500).json({ ok: false, error: "Algo falló al publicar en Hedera. El pago quedó hecho: volvé a intentar con el mismo comprobante." });
    }
  };
}
