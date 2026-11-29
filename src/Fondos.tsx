// Ayuda para quien prueba por primera vez: cuánto HBAR de prueba tiene y dónde pedir más.
import { useEffect, useState } from "react";
import { PRECIO, TINYBARS } from "./compartido";
import { CANILLA } from "./config";
import { saldo } from "./datos";

export default function Fondos({ cuenta }: { cuenta: string }) {
  const [hbar, setHbar] = useState<number | null>(null);
  useEffect(() => {
    let vivo = true;
    const leer = () => saldo(cuenta).then((s) => vivo && setHbar(Number(s) / Number(TINYBARS))).catch(() => undefined);
    leer();
    window.addEventListener("focus", leer);
    return () => {
      vivo = false;
      window.removeEventListener("focus", leer);
    };
  }, [cuenta]);
  if (hbar === null) return null;
  const poco = hbar < Number(PRECIO.exponer) / Number(TINYBARS) + 1;
  return (
    <p className={poco ? "aviso-error" : "aviso-fondos"} role="status">
      Tu cuenta {cuenta} tiene {hbar.toLocaleString("es-AR", { maximumFractionDigits: 2 })} HBAR de prueba.{" "}
      {poco && (
        <a href={CANILLA} target="_blank" rel="noopener noreferrer">
          Pedí HBAR de prueba gratis ↗
        </a>
      )}
    </p>
  );
}
