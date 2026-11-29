// Compila el contrato con solc y deja el bytecode y el ABI en contrato/salida.json.
import fs from "node:fs";
import solc from "solc";
const fuente = fs.readFileSync(new URL("./UmbralRegistro.sol", import.meta.url), "utf8");
const entrada = { language: "Solidity", sources: { "UmbralRegistro.sol": { content: fuente } }, settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "paris", outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } } } };
const salida = JSON.parse(solc.compile(JSON.stringify(entrada)));
const errores = (salida.errors ?? []).filter((e) => e.severity === "error");
if (errores.length) { console.error(errores.map((e) => e.formattedMessage).join("\n")); process.exit(1); }
const c = salida.contracts["UmbralRegistro.sol"].UmbralRegistro;
fs.writeFileSync(new URL("./salida.json", import.meta.url), JSON.stringify({ abi: c.abi, bytecode: c.evm.bytecode.object }, null, 2));
console.log("Compilado:", c.evm.bytecode.object.length / 2, "bytes");
