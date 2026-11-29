// Ingreso con HashPack (u otra billetera de Hedera) por WalletConnect.
// La persona firma cada pago en su billetera; la app nunca ve su clave.
import { DAppConnector, HederaChainId, HederaJsonRpcMethod, HederaSessionEvent, type DAppSigner } from "@hashgraph/hedera-wallet-connect";
import { AccountId, Client, Hbar, LedgerId, TransactionId, TransferTransaction } from "@hiero-ledger/sdk";
import { Buffer } from "buffer";
import { WALLETCONNECT_ID } from "./config";

let conector: DAppConnector | null = null;
let preparando: Promise<DAppConnector> | null = null;

function preparar(): Promise<DAppConnector> {
  if (conector) return Promise.resolve(conector);
  if (!preparando) {
    if (!WALLETCONNECT_ID) return Promise.reject(new Error("Falta configurar WalletConnect (VITE_WALLETCONNECT_PROJECT_ID)."));
    const c = new DAppConnector(
      { name: "UMBRAL", description: "Un museo vivo en Hedera", url: location.origin, icons: [`${location.origin}/favicon.svg`] },
      LedgerId.TESTNET,
      WALLETCONNECT_ID,
      Object.values(HederaJsonRpcMethod),
      [HederaSessionEvent.ChainChanged, HederaSessionEvent.AccountsChanged],
      [HederaChainId.Testnet],
    );
    preparando = c.init({ logger: "error" }).then(() => (conector = c));
  }
  return preparando;
}

const firmante = (c: DAppConnector): DAppSigner | null => c.signers[0] ?? null;

/** Si la persona ya había entrado antes, devuelve su cuenta sin preguntar. */
export async function cuentaGuardada(): Promise<string | null> {
  try {
    const s = firmante(await preparar());
    return s ? s.getAccountId().toString() : null;
  } catch {
    return null;
  }
}

/** Conecta la billetera: si está la extensión de HashPack la usa; si no, muestra el código QR. */
export async function entrar(): Promise<string> {
  const c = await preparar();
  const extension = c.extensions?.find((e) => e.available && /hashpack/i.test(e.name ?? ""));
  if (extension) await c.connectExtension(extension.id);
  else await c.openModal();
  const s = firmante(c);
  if (!s) throw new Error("La billetera no devolvió una cuenta.");
  return s.getAccountId().toString();
}

export async function salir(): Promise<void> {
  const c = await preparar();
  await c.disconnectAll().catch(() => undefined);
}

/** Un pago en HBAR, repartido en una sola transferencia. Devuelve el id de la transacción. */
export async function pagar(desde: string, a: Record<string, bigint>, memo: string): Promise<string> {
  const c = await preparar();
  const s = firmante(c);
  if (!s || s.getAccountId().toString() !== desde) throw new Error("Volvé a entrar con tu billetera.");
  const total = Object.values(a).reduce((x, y) => x + y, 0n);
  const tx = new TransferTransaction().setTransactionMemo(memo).addHbarTransfer(AccountId.fromString(desde), Hbar.fromTinybars((-total).toString()));
  for (const [cuenta, monto] of Object.entries(a)) tx.addHbarTransfer(AccountId.fromString(cuenta), Hbar.fromTinybars(monto.toString()));
  try {
    await tx.freezeWithSigner(s);
    const r = await tx.executeWithSigner(s);
    return r.transactionId.toString();
  } catch (e) {
    throw enPalabras(e);
  }
}

/** Para x402: firma (sin mandar) una transferencia cuya comisión de red paga UMBRAL. El servidor la completa y la manda. */
export async function firmarParaX402(desde: string, req: { amount: string; payTo: string; extra: Record<string, unknown> }): Promise<string> {
  const c = await preparar();
  const s = firmante(c);
  if (!s || s.getAccountId().toString() !== desde) throw new Error("Volvé a entrar con tu billetera.");
  const monto = BigInt(req.amount);
  const tx = new TransferTransaction()
    .addHbarTransfer(AccountId.fromString(desde), Hbar.fromTinybars((-monto).toString()))
    .addHbarTransfer(AccountId.fromString(req.payTo), Hbar.fromTinybars(monto.toString()))
    .setTransactionId(TransactionId.generate(AccountId.fromString(String(req.extra.feePayer))));
  const red = Client.forTestnet();
  try {
    tx.freezeWith(red);
    const firmada = await s.signTransaction(tx);
    return Buffer.from(firmada.toBytes()).toString("base64");
  } catch (e) {
    throw enPalabras(e);
  } finally {
    red.close();
  }
}

function enPalabras(e: unknown): Error {
  const t = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
  if (/INSUFFICIENT_PAYER_BALANCE|INSUFFICIENT_ACCOUNT_BALANCE/i.test(t)) return new Error("No te alcanza el saldo. Pedí HBAR de prueba en el portal de Hedera (arriba) y volvé a intentar.");
  if (/reject|declin|cancel|denied|USER_REJECT/i.test(t)) return new Error("Cancelaste la firma en tu billetera. No se cobró nada.");
  if (/timeout|timed out|failed to fetch|network/i.test(t)) return new Error("No pudimos hablar con la billetera o con la red. Probá de nuevo.");
  console.error(e);
  return new Error("La billetera o la red rechazaron el pago. Fijate que estés en Testnet y probá de nuevo.");
}
