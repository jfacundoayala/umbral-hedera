import { lazy, Suspense, useEffect, useState } from "react";
import { useRuta } from "./comun";
import type { Sesion } from "./Pantallas";
import Fondos from "./Fondos";
import Portada from "./Portada";
import "./App.css";

// La portada se dibuja sin esperar a la billetera ni a Hedera: esas partes se bajan recién cuando hacen falta.
const billetera = () => import("./billetera");
const pantalla = <K extends "Cielo" | "Ficha" | "Abrir">(k: K) => lazy(() => import("./Pantallas").then((m) => ({ default: m[k] })));
const Cielo = pantalla("Cielo");
const Ficha = pantalla("Ficha");
const Abrir = pantalla("Abrir");
const Exposiciones = lazy(() => import("./Exposiciones"));
const Legal = lazy(() => import("./Legal").then((m) => ({ default: m.Legal })));

export default function App() {
  const ruta = useRuta();
  const [cuenta, setCuenta] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    billetera()
      .then((b) => b.cuentaGuardada())
      .then(setCuenta)
      .catch(() => setCuenta(null));
  }, []);

  async function alEntrar() {
    setAviso("");
    try {
      const c = await (await billetera()).entrar();
      setCuenta(c);
      return c;
    } catch (e) {
      const texto = e instanceof Error ? e.message : String((e as { message?: string })?.message ?? e);
      if (!/clos|cancel|reject|denied|dismiss/i.test(texto)) {
        setAviso("No se pudo conectar con la billetera. Fijate que HashPack esté en Testnet y probá de nuevo.");
        console.error(e);
      }
      return null;
    }
  }

  const sesion: Sesion = { cuenta, entrar: alEntrar };
  const activa = (p: string) => (ruta.pantalla === p ? "page" : undefined);

  return (
    <>
      <div className="aviso">Testnet de Hedera: los HBAR son de prueba y no tienen valor real.</div>
      <header>
        <a className="marca" href="#/">UMBRAL</a>
        <nav>
          <a href="#/cielo" aria-current={activa("cielo")}>El cielo</a>
          <a href="#/exposiciones" aria-current={activa("exposiciones")}>Exposiciones</a>
          <a href="#/abrir" aria-current={activa("abrir")}>Exponer una obra</a>
        </nav>
        <span className="hueco" />
        {cuenta ? (
          <span className="cuenta">
            <code title={cuenta}>{cuenta}</code>
            <button className="btn" onClick={() => billetera().then((b) => b.salir()).then(() => setCuenta(null))}>Salir</button>
          </span>
        ) : (
          <button className="btn lleno" onClick={alEntrar}>Entrar con HashPack</button>
        )}
      </header>
      {aviso && <p className="aviso-error" role="alert">{aviso}</p>}
      {cuenta && <Fondos key={cuenta} cuenta={cuenta} />}
      <main>
        <Suspense fallback={<section className="hoja"><p>Cargando…</p></section>}>
          {ruta.pantalla === "portada" && <Portada />}
          {ruta.pantalla === "cielo" && <Cielo />}
          {ruta.pantalla === "obra" && <Ficha key={ruta.id} id={ruta.id} sesion={sesion} />}
          {ruta.pantalla === "exposiciones" && <Exposiciones />}
          {ruta.pantalla === "abrir" && <Abrir sesion={sesion} />}
          {(ruta.pantalla === "terminos" || ruta.pantalla === "privacidad") && <Legal cual={ruta.pantalla} />}
        </Suspense>
      </main>
      <footer className="pie">
        <span>UMBRAL · Testnet de Hedera</span>
        <a href="#/terminos">Términos</a>
        <a href="#/privacidad">Privacidad</a>
      </footer>
    </>
  );
}
