// Las pantallas, en el orden de la demo: portada → cielo → ficha (continuar, apoyar) → exponer.
import { useEffect, useMemo, useState } from "react";
import { apoyar, audioValido, continuarHuella, exponerObra, fotoValida, pedirCuraduria } from "./acciones";
import { hbar, ir, mensajeError, palabras } from "./comun";
import { PRECIO, REGALIA, type Derechos } from "./compartido";
import Constelacion from "./Constelacion";
import { constelacion, hashscan, obras, urlIPFS, type Curaduria, type Huella, type Obra } from "./datos";
import Reproductor from "./Reproductor";

export type Sesion = { cuenta: string | null; entrar: () => Promise<string | null> };

/** Estado de una acción con pago: lo que pasa ahora, el error o el comprobante final. */
function useAccion() {
  const [paso, setPaso] = useState("");
  const [error, setError] = useState("");
  const [hecho, setHecho] = useState<{ enlace: string } | null>(null);
  const ocupado = paso !== "";
  async function correr(f: (avance: (t: string) => void) => Promise<{ enlace: string } | void>) {
    setError("");
    setHecho(null);
    setPaso("Preparando…");
    try {
      const r = await f(setPaso);
      if (r) setHecho(r);
    } catch (e) {
      setError(mensajeError(e));
    } finally {
      setPaso("");
    }
  }
  return { paso, error, hecho, ocupado, correr };
}

function Estado({ a, listo }: { a: ReturnType<typeof useAccion>; listo: string }) {
  return (
    <div className="estado" role="status" aria-live="polite">
      {a.paso && <p>{a.paso}</p>}
      {a.error && <p className="error">{a.error}</p>}
      {a.hecho && (
        <p>
          {listo}{" "}
          <a href={a.hecho.enlace} target="_blank" rel="noopener noreferrer">
            Ver el pago en HashScan ↗
          </a>
        </p>
      )}
    </div>
  );
}

function BotonEntrar({ sesion, texto }: { sesion: Sesion; texto: string }) {
  return (
    <div className="pedir-cuenta">
      <p>{texto}</p>
      <button type="button" className="btn lleno" onClick={() => sesion.entrar()}>
        Entrar con HashPack
      </button>
    </div>
  );
}

// ---------------------------------------------------------------- Cielo

export function Cielo() {
  const [orden, setOrden] = useState<"huellas" | "nuevas">("huellas");
  const [lista, setLista] = useState<Obra[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let vivo = true;
    obras()
      .then((l) => vivo && (setLista(l), setError("")))
      .catch((e) => vivo && setError(mensajeError(e)));
    return () => {
      vivo = false;
    };
  }, []);
  const ordenada = useMemo(
    () => (lista ? [...lista].sort((a, b) => (orden === "huellas" ? b.huellas - a.huellas || b.consenso.localeCompare(a.consenso) : b.consenso.localeCompare(a.consenso))) : null),
    [lista, orden],
  );

  return (
    <section className="hoja">
      <p className="rotulo">El cielo</p>
      <h2>Obras expuestas</h2>
      <p className="sub">Cada obra es una estrella y una colección de NFTs en Hedera. Las que más huellas tienen brillan primero.</p>
      <div className="orden" role="group" aria-label="Ordenar">
        <button aria-pressed={orden === "huellas"} onClick={() => setOrden("huellas")}>
          Más huellas
        </button>
        <button aria-pressed={orden === "nuevas"} onClick={() => setOrden("nuevas")}>
          Más nuevas
        </button>
      </div>
      {error && <p className="error">{error}</p>}
      {!ordenada && !error && <p>Mirando el cielo…</p>}
      {ordenada?.length === 0 && (
        <div className="vacio">
          <p>Todavía no hay obras. La primera puede ser la tuya.</p>
          <button className="btn lleno" onClick={() => ir("/abrir")}>
            Exponer una obra
          </button>
        </div>
      )}
      <ul className="obras">
        {ordenada?.map((o) => (
          <li key={o.token}>
            <a href={`#/obra/${o.token}`} className="tarjeta">
              {o.foto ? (
                <img src={urlIPFS(o.foto)} alt="" loading="lazy" />
              ) : (
                <span className="sin-foto" aria-hidden="true">
                  <svg viewBox="-20 -20 40 40">
                    <circle r="7" />
                  </svg>
                </span>
              )}
              <span className="titulo">{o.titulo}</span>
              <span className="autor">{o.nombre}</span>
              <span className="huellas">
                {o.huellas} {o.huellas === 1 ? "huella" : "huellas"}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

// ---------------------------------------------------------------- Ficha de una obra

export function Ficha({ id, sesion }: { id: string; sesion: Sesion }) {
  const [datos, setDatos] = useState<Awaited<ReturnType<typeof constelacion>> | undefined>(undefined);
  const [error, setError] = useState("");
  const [elegida, setElegida] = useState("1");
  const [vuelta, setVuelta] = useState(0);
  const [publicada, setPublicada] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    constelacion(id)
      .then((d) => vivo && (setDatos(d), setError("")))
      .catch((e) => vivo && setError(mensajeError(e)));
    return () => {
      vivo = false;
    };
  }, [id, vuelta]);

  if (error) return <section className="hoja"><p className="error">{error}</p></section>;
  if (datos === undefined) return <section className="hoja"><p>Buscando la obra en Hedera…</p></section>;
  if (datos === null) {
    return (
      <section className="hoja">
        <p>Esa obra no está (o todavía no se publicó).</p>
        <button className="btn" onClick={() => ir("/cielo")}>Volver al cielo</button>
      </section>
    );
  }
  const { obra, raiz, huellas, curadurias } = datos;
  const actual = [raiz, ...huellas].find((h) => h.id === elegida) ?? raiz;

  return (
    <section className="ficha-obra">
      <div className="cielo-obra">
        <button className="volver" onClick={() => ir("/cielo")}>← El cielo</button>
        <h2>{obra.titulo}</h2>
        <p className="sub">
          {huellas.length} {huellas.length === 1 ? "huella" : "huellas"}. La obra está en el centro y cada huella sale de la que continúa. Tocá cualquiera para leerla y continuarla.
        </p>
        <Constelacion obra={raiz} huellas={huellas} elegida={actual.id} elegir={setElegida} />
        <p className="meta red-hedera">
          Colección <a href={hashscan.token(obra.token)} target="_blank" rel="noopener noreferrer">{obra.token}</a> (HTS) · huellas en el tema{" "}
          <a href={hashscan.tema(obra.tema)} target="_blank" rel="noopener noreferrer">{obra.tema}</a> (HCS) · regalía del {(REGALIA.numerador * 100) / REGALIA.denominador}% para el artista en cada reventa
        </p>
      </div>
      <aside>
        {publicada && (
          <p className="estado publicada" role="status">
            Listo: tu huella ya está en la constelación y su NFT va a tu billetera.{" "}
            <a href={publicada} target="_blank" rel="noopener noreferrer">Ver el pago ↗</a>
          </p>
        )}
        <Lectura key={`l${actual.id}`} h={actual} esObra={actual.id === "1"} token={obra.token} />
        <Continuar key={actual.id} obra={obra} padre={actual} sesion={sesion} alPublicar={(nueva, enlace) => { setElegida(nueva); setVuelta((v) => v + 1); setPublicada(enlace); }} />
        <Apoyar obra={obra} sesion={sesion} />
        <Curador obra={obra} sesion={sesion} curadurias={curadurias} alTerminar={() => setVuelta((v) => v + 1)} />
      </aside>
    </section>
  );
}

function Lectura({ h, esObra, token }: { h: Huella; esObra: boolean; token: string }) {
  const fecha = new Date(h.creado).toLocaleDateString("es-AR", { day: "numeric", month: "long", year: "numeric" });
  return (
    <div className="lectura">
      <div className="fila-arriba">
        <p className="rotulo">{esObra ? "La obra" : `Huella n.º ${Number(h.id) - 1}`}</p>
      </div>
      {esObra ? (
        <>
          {h.foto_ruta && <img className="foto" src={urlIPFS(h.foto_ruta)} alt={`Foto de la obra ${h.titulo ?? ""}`} />}
          <h3>{h.titulo}</h3>
          {h.descripcion && <p>{h.descripcion}</p>}
          {h.audio_ruta && <Reproductor src={urlIPFS(h.audio_ruta)} />}
        </>
      ) : (
        <blockquote>{h.texto}</blockquote>
      )}
      <p className="meta">
        {h.nombre ? `${esObra ? "Obra de" : "Por"} ${h.nombre} · ` : ""}
        {fecha} · cuenta{" "}
        <a href={hashscan.cuenta(h.autor)} target="_blank" rel="noopener noreferrer">{h.autor}</a>
      </p>
      <div className="fila">
        <a className="btn" href={hashscan.tx(h.tx)} target="_blank" rel="noopener noreferrer">Ver el pago ↗</a>
        <a className="btn" href={hashscan.nft(token, h.id)} target="_blank" rel="noopener noreferrer">Ver el NFT n.º {h.id} ↗</a>
      </div>
    </div>
  );
}

function Continuar({ obra, padre, sesion, alPublicar }: { obra: Obra; padre: Huella; sesion: Sesion; alPublicar: (id: string, enlace: string) => void }) {
  const [texto, setTexto] = useState("");
  const [nombre, setNombre] = useState("");
  const [permiso, setPermiso] = useState(false);
  const a = useAccion();
  const limpio = texto.trim();
  const esArtista = sesion.cuenta === obra.artista;
  const listo = limpio.length >= 3 && limpio.length <= 300 && nombre.trim().length > 0 && permiso && !a.ocupado && !esArtista;

  return (
    <form
      className="caja"
      onSubmit={(e) => {
        e.preventDefault();
        if (!sesion.cuenta) return;
        const cuenta = sesion.cuenta;
        a.correr(async (avance) => {
          const r = await continuarHuella(cuenta, obra, padre.id, { texto: limpio, nombre: nombre.trim() }, avance);
          setTexto("");
          setPermiso(false);
          alPublicar(r.id, r.enlace);
          return r;
        });
      }}
    >
      <p className="rotulo">Continuar esta huella</p>
      <label className="campo">
        <span>Lo que te despertó</span>
        <textarea value={texto} maxLength={300} onChange={(e) => setTexto(e.target.value)} placeholder="Solo texto, hasta 300 caracteres" />
        <small>{texto.length}/300</small>
      </label>
      <label className="campo">
        <span>Tu nombre o seudónimo</span>
        <input value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} />
      </label>
      <label className="check">
        <input type="checkbox" checked={permiso} onChange={(e) => setPermiso(e.target.checked)} />
        <span>Doy permiso para publicar este texto. Sé que cualquiera lo puede leer, que queda en la red de Hedera y que no incluye datos sensibles míos ni de otras personas.</span>
      </label>
      <p className="precio">
        Cuesta <b>{hbar(PRECIO.continuar)}</b>. En la misma transferencia, el 80% va a la artista o el artista de la obra y el 20% a UMBRAL. A cambio te llega el NFT de tu huella.
      </p>
      {esArtista && <p className="sub">Es tu obra: la continúan los demás.</p>}
      {sesion.cuenta ? (
        <button className="btn lleno" disabled={!listo}>
          Firmar y pagar {hbar(PRECIO.continuar)}
        </button>
      ) : (
        <BotonEntrar sesion={sesion} texto="Para continuar, entrá con tu billetera." />
      )}
      <Estado a={a} listo="Listo: tu huella ya está en la constelación." />
    </form>
  );
}

function Apoyar({ obra, sesion }: { obra: Obra; sesion: Sesion }) {
  const [monto, setMonto] = useState("1");
  const a = useAccion();
  const n = Number(monto.replace(",", "."));
  const valido = Number.isFinite(n) && n >= 0.1 && n <= 10_000 && sesion.cuenta !== obra.artista;
  return (
    <form
      className="caja"
      onSubmit={(e) => {
        e.preventDefault();
        if (!sesion.cuenta || !valido) return;
        const cuenta = sesion.cuenta;
        a.correr(async (avance) => {
          avance("Firmá en tu billetera…");
          return apoyar(cuenta, obra.artista, obra.token, n);
        });
      }}
    >
      <p className="rotulo">Apoyar la obra</p>
      <p className="sub">Monto libre, sin escribir nada. El 80% le llega a quien la hizo en el mismo segundo.</p>
      <div className="fila">
        <label className="monto">
          <input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} aria-label="Monto en HBAR" />
          <span>HBAR</span>
        </label>
        {sesion.cuenta ? (
          <button className="btn lleno" disabled={!valido || a.ocupado}>
            Firmar y apoyar
          </button>
        ) : (
          <button type="button" className="btn" onClick={() => sesion.entrar()}>
            Entrar con HashPack
          </button>
        )}
      </div>
      <Estado a={a} listo="Gracias: tu apoyo llegó." />
    </form>
  );
}

/** El curador: un agente de IA (Hedera Agent Kit) que lee las huellas en la red. Se paga por x402. */
function Curador({ obra, sesion, curadurias, alTerminar }: { obra: Obra; sesion: Sesion; curadurias: Curaduria[]; alTerminar: () => void }) {
  const a = useAccion();
  const ultima = curadurias[curadurias.length - 1];
  return (
    <div className="caja">
      <p className="rotulo">El curador</p>
      <p className="sub">Un agente de IA hecho con Hedera Agent Kit lee la colección y las huellas en la red y escribe qué despertó la obra. Cuesta 0,5 HBAR y se paga por x402, el mismo protocolo con el que le pagan otros agentes.</p>
      {ultima && (
        <>
          <blockquote>{ultima.texto}</blockquote>
          <p className="meta">
            Escrita por {ultima.modelo} con Hedera Agent Kit · <a href={hashscan.tx(ultima.pago)} target="_blank" rel="noopener noreferrer">pago x402 ↗</a>
          </p>
        </>
      )}
      {sesion.cuenta ? (
        <button
          className="btn lleno"
          disabled={a.ocupado}
          onClick={() =>
            a.correr(async (avance) => {
              const r = await pedirCuraduria(sesion.cuenta!, obra.token, avance);
              alTerminar();
              return r;
            })
          }
        >
          {ultima ? "Pedir una lectura nueva" : "Pedir una lectura"} (0,5 HBAR)
        </button>
      ) : (
        <button type="button" className="btn" onClick={() => sesion.entrar()}>
          Entrar con HashPack
        </button>
      )}
      <Estado a={a} listo="Listo: la lectura quedó publicada en el tema de la obra." />
    </div>
  );
}

// ---------------------------------------------------------------- Exponer una obra

const OPCIONES_DERECHOS: [Derechos, string][] = [
  ["autoria", "Soy autora o autor de esta obra."],
  ["dominio_publico", "Es de dominio público: su autor murió hace más de 70 años."],
  ["autorizacion", "Tengo autorización de su autor o de quien tiene sus derechos."],
];

export function Abrir({ sesion }: { sesion: Sesion }) {
  const [titulo, setTitulo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [nombre, setNombre] = useState("");
  const [foto, setFoto] = useState<File | null>(null);
  const [audio, setAudio] = useState<File | null>(null);
  const [aviso, setAviso] = useState("");
  const [avisoAudio, setAvisoAudio] = useState("");
  const [permiso, setPermiso] = useState(false);
  const [derechos, setDerechos] = useState<Derechos | null>(null);
  const a = useAccion();
  const [nueva, setNueva] = useState<string | null>(null);
  const vista = useMemo(() => (foto ? URL.createObjectURL(foto) : null), [foto]);
  useEffect(() => () => {
    if (vista) URL.revokeObjectURL(vista);
  }, [vista]);
  const nPalabras = palabras(titulo);
  const listo = nPalabras >= 1 && nPalabras <= 20 && titulo.trim().length <= 120 && descripcion.length <= 400 && nombre.trim().length > 0 && derechos !== null && permiso && !a.ocupado;

  return (
    <section className="hoja angosta">
      <p className="rotulo">Exponer una obra</p>
      <h2>Tu obra, en el cielo</h2>
      <p className="sub">
        Tu obra se vuelve una colección de NFTs en Hedera: el n.º 1 es tuyo y cada huella es un NFT más. Cada vez que alguien la continúe o la apoye, te llega el 80% en el momento. Si alguien revende un NFT de tu obra, la red te paga el {(REGALIA.numerador * 100) / REGALIA.denominador}%.
      </p>
      <form
        className="caja"
        onSubmit={(e) => {
          e.preventDefault();
          if (!sesion.cuenta || !derechos) return;
          const cuenta = sesion.cuenta;
          a.correr(async (avance) => {
            const r = await exponerObra(cuenta, { titulo: titulo.trim(), descripcion: descripcion.trim(), nombre: nombre.trim(), derechos }, { foto, audio }, avance);
            setNueva(r.token);
            return r;
          });
        }}
      >
        <label className="campo">
          <span>Título</span>
          <input value={titulo} maxLength={120} onChange={(e) => setTitulo(e.target.value)} />
          <small className={nPalabras > 20 ? "error" : ""}>{nPalabras}/20 palabras</small>
        </label>
        <label className="campo">
          <span>Descripción (opcional)</span>
          <textarea value={descripcion} maxLength={400} onChange={(e) => setDescripcion(e.target.value)} />
          <small>{descripcion.length}/400</small>
        </label>
        <label className="campo">
          <span>Autor o autora</span>
          <input value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} />
        </label>
        <label className="campo">
          <span>Foto (opcional, JPG, PNG o WEBP, hasta 2 MB). Va a IPFS.</span>
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              if (f && !fotoValida(f)) {
                setAviso("Esa foto no sirve: tiene que ser JPG, PNG o WEBP y pesar hasta 2 MB.");
                setFoto(null);
                e.target.value = "";
                return;
              }
              setAviso("");
              setFoto(f);
            }}
          />
          {aviso && <small className="error">{aviso}</small>}
        </label>
        {vista && <img className="foto" src={vista} alt="Vista previa de la foto" />}
        <label className="campo">
          <span>Audio (opcional, MP3, M4A, WEBM u OGG, hasta 1 MB). Va a IPFS.</span>
          <input
            type="file"
            accept="audio/mpeg,audio/mp4,audio/x-m4a,audio/webm,audio/ogg"
            onChange={(e) => {
              const f = e.target.files?.[0] ?? null;
              if (f && !audioValido(f)) {
                setAvisoAudio("Ese audio no sirve: tiene que ser MP3, M4A, WEBM u OGG y pesar hasta 1 MB.");
                setAudio(null);
                e.target.value = "";
                return;
              }
              setAvisoAudio("");
              setAudio(f);
            }}
          />
          {avisoAudio && <small className="error">{avisoAudio}</small>}
        </label>
        <fieldset className="derechos">
          <legend>Derechos de la obra (elegí una)</legend>
          {OPCIONES_DERECHOS.map(([valor, t]) => (
            <label key={valor} className="check">
              <input type="radio" name="derechos" value={valor} checked={derechos === valor} onChange={() => setDerechos(valor)} required />
              <span>{t}</span>
            </label>
          ))}
          <small>
            Una foto tomada en la calle no alcanza: una escultura o un mural en la vía pública sigue teniendo autor. Si aparecen personas que se reconocen, tienen que haber dado su consentimiento.{" "}
            <a href="#/terminos" target="_blank" rel="noopener noreferrer">Leer los términos</a>
          </small>
        </fieldset>
        <label className="check">
          <input type="checkbox" checked={permiso} onChange={(e) => setPermiso(e.target.checked)} />
          <span>Acepto que cualquiera vea la obra y la continúe. Sé que lo que subo queda en IPFS y en Hedera, y que no se puede borrar.</span>
        </label>
        <p className="precio">
          Exponer una obra cuesta <b>{hbar(PRECIO.exponer)}</b>, que van a UMBRAL y pagan la creación de la colección en la red.
        </p>
        {sesion.cuenta ? (
          <button className="btn lleno" disabled={!listo}>
            Firmar y pagar {hbar(PRECIO.exponer)}
          </button>
        ) : (
          <BotonEntrar sesion={sesion} texto="Para exponer una obra, entrá con tu billetera." />
        )}
        <Estado a={a} listo="Listo: tu obra ya está en el cielo y su NFT n.º 1 va a tu billetera." />
        {nueva && (
          <button type="button" className="btn" onClick={() => ir(`/obra/${nueva}`)}>
            Ver mi obra
          </button>
        )}
      </form>
    </section>
  );
}
