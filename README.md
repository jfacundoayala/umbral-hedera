# UMBRAL · Hedera

**Más allá de lo tangible.**

Un museo vivo en internet. Un artista expone una obra, la gente deja lo que esa obra le despertó y otros lo continúan. Alrededor de cada obra crece una constelación de huellas. En Hedera, **cada obra es una colección de NFTs**: el n.º 1 es del artista, cada huella es un NFT más y el 80% de lo que paga cada huella le llega al artista en la misma transferencia.

Proyecto para el **track Hedera de VÉRTICE** (Mendoza, 2026). Industria: arte.

> **Prototipo en la Testnet de Hedera.** Los pagos, los NFTs y los mensajes son reales en la red; los HBAR son de prueba y las obras de la demo son de ejemplo.

| | |
|---|---|
| Demo en vivo | *(se completa al desplegar)* |
| Transacciones verificadas | [docs/txs.md](docs/txs.md) |
| Fuente de la verdad | [SPEC.md](SPEC.md) |

---

## El problema

Un artista sube su obra a una red social. Recibe algunos corazones y al otro día nadie la ve. No sabe qué provocó ni en quién, y casi nunca recibe dinero de quien la disfrutó. A un museo chico le pasa lo mismo: cuando la visita se va, no queda rastro de lo que sintió.

- En una encuesta mundial a 5.039 músicos independientes (Ditto Music, 2026), solo el 22% vive de la música y el 86% tiene que producir contenido para redes para promocionarse.
- El arte en la calle es el caso extremo. Resistencia (Chaco) tiene más de 650 esculturas en la vereda ([Bienal del Chaco, 2026](https://bienaldelchaco.org/2026/en-el-dia-del-escultor-chaqueno-presentaron-museo-a-cielo-abierto-la-nueva-plataforma-digital-del-patrimonio-escultorico-de-resistencia/)): el escultor cobra una vez, cuando hace la obra, y la obra vive décadas sin que él vuelva a recibir nada ni se entere de qué provoca.

## Qué hace UMBRAL

1. Cualquiera entra y mira todo, gratis y sin cuenta.
2. Un artista conecta **HashPack** y **expone una obra**: título, descripción, foto y audio. Nace la colección de la obra y el NFT n.º 1 le llega a su billetera.
3. Otra persona la **continúa** con un texto corto. Su huella queda unida a la que continúa y recibe el NFT de su huella.
4. Quien quiera **apoya** la obra con el monto que elija.
5. Un **curador** (un agente de IA) lee las huellas en la red y escribe qué despertó la obra. Se le paga por **x402**, igual que le pagaría otro agente.

## Modelo de negocio

UMBRAL no cobra suscripción ni vende publicidad. Vive de una parte de cada participación.

| Acción | Precio (hipótesis) | Artista | UMBRAL |
|---|---|---|---|
| Mirar | Gratis | — | — |
| Exponer una obra | 2 HBAR | — | 100% (paga la creación de la colección y el tema en la red) |
| Continuar una obra o una huella | 1 HBAR | 80%, en el momento | 20% |
| Apoyar | Libre | 80%, en el momento | 20% |
| Revender un NFT de la obra | Lo que fije el mercado | 10% de regalía, la cobra la red | — |
| Lectura del curador (x402) | 0,5 HBAR | — | 100% |

- **El público paga por ser parte** y a cambio se lleva un NFT de su huella: una prueba de que estuvo ahí.
- **La regalía es de la red, no nuestra.** La colección se crea sin clave de administración ni de comisiones: ni UMBRAL puede cambiar el 10% del artista.
- **El curador abre un mercado de agentes:** cualquier agente de IA (de un museo, de un medio, de un coleccionista) puede pagar por x402 y pedir lecturas sin crear una cuenta en UMBRAL.
- Los precios son una hipótesis de prueba, no un modelo validado.

## Por qué Hedera

1. **El reparto es una sola transferencia.** El pago de una huella es una `CryptoTransfer` con tres partes: el que paga, el artista (80%) y UMBRAL (20%). El artista no espera a que le liquiden: le llega en el mismo segundo.
2. **Comisiones fijas y bajas.** Una transferencia cuesta una fracción de centavo de dólar y un mensaje de HCS todavía menos. Con comisiones altas, una huella de 1 dólar no tendría sentido.
3. **Orden y hora certificados.** Cada huella es un mensaje en el tema HCS de la obra, con hora de consenso: quién continuó a quién y cuándo queda en un registro que no podemos reescribir.
4. **NFTs nativos con regalías.** HTS da colecciones, NFTs y regalías sin escribir un contrato propio.

## Qué usamos de Hedera

| Servicio | Para qué | Dónde |
|---|---|---|
| **Hedera SDK** (`@hiero-ledger/sdk`) | Todo lo que firma el servidor y las transferencias de la app | [lib/servidor.ts](lib/servidor.ts), [src/billetera.ts](src/billetera.ts) |
| **Testnet** | Toda la demo | |
| **HTS · NFTs** | Una colección por obra, el NFT n.º 1 para el artista y un NFT por huella, entregados con `TokenAirdropTransaction` | [lib/servidor.ts](lib/servidor.ts) |
| **HTS · regalías** | `CustomRoyaltyFee` del 10% para el artista en cada reventa | [lib/servidor.ts](lib/servidor.ts) |
| **HCS** | Un tema "catálogo" con las obras y un tema por obra con sus huellas y lecturas del curador | [lib/servidor.ts](lib/servidor.ts) |
| **Mirror Node** | La app lee todo de ahí, sin base de datos propia. El servidor comprueba cada pago antes de publicar | [src/datos.ts](src/datos.ts), [lib/servidor.ts](lib/servidor.ts) |
| **Smart Contracts** | `UmbralRegistro`: registro público de cada obra (colección, artista, tema y código del contenido) | [contrato/UmbralRegistro.sol](contrato/UmbralRegistro.sol) |
| **Hedera Agent Kit** | El curador: un agente con LangChain que usa las herramientas del kit para leer el token y el tema de la obra | [lib/curador.ts](lib/curador.ts) |
| **Agent Payment x402** | El curador se cobra con `@x402/hedera` (esquema `exact`); UMBRAL hace de facilitador y paga la comisión de red | [lib/x402.ts](lib/x402.ts), [api/curaduria.ts](api/curaduria.ts), [scripts/agente-comprador.ts](scripts/agente-comprador.ts) |
| **IPFS** (Pinata) | Foto, audio y metadata de cada NFT en formato HIP-412 | [lib/servidor.ts](lib/servidor.ts) |
| **WalletConnect** | HashPack (o cualquier billetera de Hedera) firma cada pago | [src/billetera.ts](src/billetera.ts) |

## Arquitectura

```mermaid
flowchart LR
    U[Persona con HashPack] -->|firma el pago<br/>memo = SHA-256 del contenido| H[(Hedera)]
    U -->|comprobante + contenido| S[Servidor UMBRAL]
    S -->|¿el pago existe, coincide el código,<br/>los montos y no se usó?| M[Mirror Node]
    S -->|archivos y metadata| I[(IPFS)]
    S -->|colección y NFTs: HTS<br/>huellas: HCS<br/>registro: contrato| H
    V[Visitante sin cuenta] -->|mira gratis| M
    A[Agente de IA] -->|x402| C[Curador · Agent Kit]
    C -->|lee token y tema| H
```

1. La app arma el documento de la huella y calcula su código (SHA-256 del contenido, fotos y audios incluidos).
2. La persona firma en HashPack un pago cuyo memo es `umbral:huella:<código>`.
3. El servidor busca ese pago en el Mirror Node y comprueba que salió bien, que el memo trae el mismo código, que el artista y UMBRAL recibieron lo que les toca y que ese pago no se usó antes. Recién ahí crea o acuña el NFT y publica en HCS.

El navegador no puede publicar nada sin pagar. La única clave está en el servidor.

## Cómo correrlo

```bash
npm install
cp .env.example .env.local   # completar las claves (ver SPEC.md)
node contrato/compilar.mjs   # compila UmbralRegistro.sol
npm run preparar             # crea el tema catálogo y despliega el contrato
npm run prueba               # prueba completa en Testnet → docs/txs.md
npx vercel dev               # app + funciones del servidor en local
npm run agente -- http://localhost:3000 <token de una obra>   # un agente le compra una lectura al curador por x402
```

## Estructura

```
SPEC.md       Qué es y qué entra en esta versión
src/          App web (React + Vite + TypeScript) y lo que comparte con el servidor
api/          Funciones del servidor (Vercel): exponer, continuar, curaduria (x402)
lib/          Lógica del servidor: verificación de pagos, HTS, HCS, IPFS, contrato, curador, x402
contrato/     UmbralRegistro.sol y su compilación
scripts/      Preparar la red, prueba completa y agente comprador
docs/         Transacciones verificadas
```

## Cuidado de las personas

- Aviso de no contar datos sensibles antes de publicar: lo que va a HCS e IPFS no se puede borrar, y lo decimos antes de firmar.
- Quien expone una obra declara que es suya, que es de dominio público o que tiene autorización de su autor.
- Solo mayores de 18 en esta versión. [Términos](src/legal/terminos.md) y [privacidad](src/legal/privacidad.md).

## Límites de esta versión

- Funciona en Testnet: el dinero no es real.
- Precios en HBAR; el paso siguiente es USDC en Hedera.
- Lo publicado en HCS e IPFS no se puede retirar.
- El modelo con museos y salas todavía no está validado con un museo real.
