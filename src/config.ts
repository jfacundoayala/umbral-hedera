// Datos públicos de la app. Nada de esto es secreto: la única clave la tiene el servidor.
export const CUENTA_UMBRAL: string = import.meta.env.VITE_UMBRAL_CUENTA ?? "";
export const TEMA_CATALOGO: string = import.meta.env.VITE_CATALOGO_TEMA ?? "";
/** Project ID gratis de cloud.reown.com (WalletConnect). Es público. */
export const WALLETCONNECT_ID: string = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ?? "";
export const IPFS: string = import.meta.env.VITE_IPFS_GATEWAY ?? "https://gateway.pinata.cloud/ipfs/";
/** Para pedir HBAR de prueba gratis. */
export const CANILLA = "https://portal.hedera.com/faucet";
