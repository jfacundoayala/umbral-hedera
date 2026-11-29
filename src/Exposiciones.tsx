// Exposiciones: cómo se vería UMBRAL en un museo. Son ejemplos; todavía no hay exposiciones reales.
import { ir } from "./comun";

const EJEMPLOS = [
  { lugar: "MUBA, Museo de Bellas Artes", tema: "Escultura", titulo: "La madera que quedó", texto: "Tallas de la Bienal vistas de cerca. Cada visitante deja una huella junto a la obra que más lo detuvo." },
  { lugar: "Museo de Ciencias Naturales", tema: "Fósil", titulo: "Lo que el río guardó", texto: "Piezas del Chaco antiguo. Las huellas del público cuentan qué recuerdan del monte y del río." },
  { lugar: "Museo de Medios", tema: "Radio", titulo: "Voces de la casa", texto: "Radios, cámaras y grabaciones. Quien estuvo suma la voz o el sonido que se escuchaba en su casa." },
  { lugar: "MUSEUM", tema: "Pintura", titulo: "Colores de siesta", texto: "Pintura joven de Resistencia. El 80% de cada huella le llega a quien pintó la obra." },
];

export default function Exposiciones() {
  return (
    <section className="hoja">
      <p className="rotulo">Exposiciones</p>
      <h2>El museo es el anfitrión</h2>
      <p className="sub">
        Un museo, la Bienal o una galería arma la exposición. Sus obras quedan como colecciones de NFTs en Hedera y el público las continúa, en la sala o desde el celular.
      </p>
      <p className="nota-ejemplo">Estas cuatro son ejemplos para mostrar la idea. Todavía no hay exposiciones reales con museos.</p>
      <ul className="expos">
        {EJEMPLOS.map((e) => (
          <li key={e.titulo}>
            <span className="expo-tema">{e.tema}</span>
            <h3>{e.titulo}</h3>
            <p className="expo-lugar">{e.lugar}</p>
            <p>{e.texto}</p>
          </li>
        ))}
      </ul>
      <h3>Estuve ahí</h3>
      <p className="sub">
        Lo que sigue: quien va en persona se lleva un NFT único de esa exposición, emitido con el Token Service de Hedera, y su nombre queda junto a la obra. Todavía no está hecho en esta versión.
      </p>
      <button className="btn lleno" onClick={() => ir("/cielo")}>Ver las obras expuestas</button>
    </section>
  );
}
