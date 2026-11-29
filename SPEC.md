# UMBRAL en Hedera — SPEC

Versión de UMBRAL para el **track Hedera de VÉRTICE** (entrega: 28/11/2026, 23:59 hs).
Repo propio, sin código de Stellar. La idea es la misma que la versión Stellar; la tecnología es otra.

## Qué es

Un museo vivo: un artista expone una obra, la gente la continúa con palabras y alrededor de la obra crece una constelación de huellas. Cada huella se paga y el 80% va al artista en la misma transacción.

## Qué entra en esta versión

| Acción | Precio (hipótesis) | Reparto | Qué pasa en Hedera |
|---|---|---|---|
| Mirar | Gratis | — | Se lee del Mirror Node |
| Exponer una obra | 2 HBAR | 100% UMBRAL | Pago firmado con HashPack → el servidor crea la colección HTS de la obra, el tema HCS de la obra y el NFT n.º 1 para el artista |
| Continuar una obra o una huella | 1 HBAR | 0,8 artista / 0,2 UMBRAL, en una sola transferencia | El servidor publica la huella en el tema HCS de la obra y manda a quien continuó un NFT de la colección |
| Apoyar | Libre | 80% artista / 20% UMBRAL | Una sola transferencia, sin servidor |

Queda afuera (sí está en la versión Stellar): salas y muestras, favoritos, retirar, USDC, saldo para cobrar después.
Acá el artista cobra en el momento: la transferencia lo paga directamente.

## Tecnologías de Hedera

- **Obligatorias:** Hedera SDK (`@hiero-ledger/sdk`), Testnet y HTS para crear y administrar NFTs.
- **Opcionales que usamos:**
  - **HCS:** un tema "catálogo" con las obras y un tema por obra con sus huellas, en orden y con hora de consenso.
  - **Mirror Node:** la app lee todo de ahí (catálogo, huellas, pagos). El servidor también lo usa para comprobar cada pago antes de publicar.
  - **Regalía nativa de HTS:** la colección de cada obra paga el 10% de cada reventa al artista. La cobra la red.
  - **IPFS** (Pinata): la foto, el audio y la metadata de cada NFT (formato HIP-412).
  - **WalletConnect:** con HashPack, cada persona firma su pago.

## Cómo se arma

1. La app arma el documento, calcula su SHA-256 y pide la firma de un pago cuyo memo es `umbral:<obra|huella>:<sha256>`.
2. Con el id de la transacción, llama a `/api/exponer` o a `/api/continuar`.
3. El servidor busca el pago en el Mirror Node y comprueba que salió bien, que el memo trae el mismo código del contenido, los montos y el reparto, y que ese pago no se usó antes. Recién ahí crea o acuña en HTS y publica en HCS.

No hay base de datos: el contenido va a IPFS y a HCS. El servidor tiene la única clave (la de la cuenta UMBRAL).

## Terminado =

- [ ] App desplegada (Vercel) con: portada, cielo, ficha con constelación, continuar, apoyar y exponer.
- [ ] HashPack conecta por WalletConnect en Testnet.
- [ ] Prueba completa en Testnet con comprobantes en HashScan: exponer, continuar, continuar una huella y apoyar.
- [ ] README con el problema, el modelo de negocio, por qué Hedera y la lista de transacciones.
- [ ] Formulario de VÉRTICE enviado (lo hace el equipo).

## Lo que pone el equipo (no va al repo)

En `.env.local` y en Vercel:
- `HEDERA_OPERATOR_ID` y `HEDERA_OPERATOR_KEY`: cuenta de Testnet de UMBRAL, con la clave DER.
- `PINATA_JWT`: clave gratis de Pinata.
- `VITE_WALLETCONNECT_PROJECT_ID`: Project ID gratis de cloud.reown.com.
