// Lee y actualiza .env.local sin mostrar nunca su contenido.
import fs from "node:fs";
const RUTA = new URL("../.env.local", import.meta.url);

export function guardar(valores: Record<string, string>) {
  let texto = fs.readFileSync(RUTA, "utf8");
  for (const [k, v] of Object.entries(valores)) {
    const linea = new RegExp(`^${k}=.*$`, "m");
    texto = linea.test(texto) ? texto.replace(linea, `${k}=${v}`) : `${texto.trimEnd()}\n${k}=${v}\n`;
    process.env[k] = v;
  }
  fs.writeFileSync(RUTA, texto);
}

export function faltan(nombres: string[]) {
  const f = nombres.filter((n) => !process.env[n]);
  if (f.length) {
    console.error(`Faltan en .env.local: ${f.join(", ")}`);
    process.exit(1);
  }
}
