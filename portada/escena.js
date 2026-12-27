// Escena 3D de la portada: un solo canvas fijo detrás del HTML.
// Las medidas del mundo son píxeles de pantalla: cada objeto se coloca encima de un elemento del HTML,
// así la composición se cambia desde el CSS.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { crearCarbonito } from './carbonito.js';
import { crearEquipo } from './equipos.js';
import { crearParticulas } from './particulas.js';
import { universos, carrusel, alCambiar } from './universos.js';

const RUTA_GLB = new URL('../assets/carbonito_web.glb', import.meta.url).href;
const PESO_GLB = 1569156;                       // bytes; se usa solo si el servidor no informa el tamaño
const FOV = 20;
const FONDO = 700;                              // píxeles detrás del plano principal, para las partículas
const MEDIDA_CARBONITO = { x: 0.9, y: 1.1 };    // con aire arriba para flotar y saltar

const $ = id => document.getElementById(id);
const raizHtml = document.documentElement;
const esCelular = matchMedia('(pointer: coarse)').matches;
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;

const acotar = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const suave = x => x * x * (3 - 2 * x);            // arranca y frena despacio
const rebote = x => 1 + 2.7 * (x - 1) ** 3 + 1.7 * (x - 1) ** 2;   // se pasa un poco y vuelve

function mostrarAvance({ loaded, total }) {
  const avance = Math.min(loaded / (total || PESO_GLB), 1);
  const entero = Math.round(avance * 100);
  $('carga').style.setProperty('--avance', avance);
  $('carga').setAttribute('aria-valuenow', entero);
  $('porcentaje').textContent = `${entero} %`;
}

async function iniciar() {
  const lienzo = $('lienzo');
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(FOV);

  // Luz suave de ambiente (cielo blanco, suelo lila) y una luz principal arriba, del lado del logo.
  escena.add(new THREE.HemisphereLight(0xffffff, 0xcfc8ee, 1.7));
  const principal = new THREE.DirectionalLight(0xffffff, 1.7);
  principal.position.set(-1.5, 2, 3);
  escena.add(principal);

  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(RUTA_GLB, mostrarAvance);
  const carbonito = crearCarbonito(gltf.scene, reducido);
  escena.add(carbonito.raiz);

  const particulas = crearParticulas(esCelular ? 45 : 90, renderer.getPixelRatio());
  escena.add(particulas.puntos);

  // Vitrina: cada equipo se construye la primera vez que hace falta y guarda cuánto se ve (0 a 1).
  const vitrina = new Map();
  function pedirEquipo(i) {
    const u = universos[i];
    if (!vitrina.has(u.id)) {
      const equipo = crearEquipo(u.id, u.colores.acento);
      equipo.grupo.visible = false;
      escena.add(equipo.grupo);
      vitrina.set(u.id, { equipo, presencia: 0, lado: 1 });
    }
    return vitrina.get(u.id);
  }
  alCambiar((nuevo, sentido) => {
    for (const v of vitrina.values()) if (v.presencia > 0) v.lado = -sentido;
    const entra = pedirEquipo(nuevo);
    if (entra.presencia === 0) entra.lado = sentido;
    particulas.cambiar(universos[nuevo].particula, universos[nuevo].colores.acento, reducido);
    carbonito.saltar();
    sucio = true;
  });
  particulas.cambiar(universos[carrusel.actual].particula, universos[carrusel.actual].colores.acento, true);

  let ancho = 1, alto = 1, sucio = true;
  function medir() {
    ancho = lienzo.clientWidth; alto = lienzo.clientHeight;
    renderer.setSize(ancho, alto, false);
    camara.aspect = ancho / alto;
    camara.position.z = alto / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));   // 1 unidad = 1 píxel en z = 0
    camara.near = camara.position.z * 0.3; camara.far = camara.position.z * 3;
    camara.updateProjectionMatrix();
    sucio = true;
  }

  // Pone un objeto centrado en un rectángulo de la pantalla, con el tamaño más grande que quepa.
  function colocar(objeto, r, medida) {
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    objeto.position.set(cx - ancho / 2, alto / 2 - cy, 0);
    objeto.scale.setScalar(Math.min(r.width / medida.x, r.height / medida.y));
    return { cx, cy };
  }

  let centro = { cx: 0, cy: 0 }, puesto = null, aparicion = 1;
  function dibujar(dt) {
    const seccion = $('universos').getBoundingClientRect();
    const cerca = seccion.top < alto && seccion.bottom > 0;

    // Carbonito: en la entrada, o al costado de los universos presentando el equipo.
    const nuevoPuesto = seccion.top < alto * 0.7 ? 'puesto-carbonito' : 'hueco';
    if (nuevoPuesto !== puesto) {
      if (puesto) { aparicion = reducido ? 1 : 0; carbonito.saltar(); }
      puesto = nuevoPuesto;
      carbonito.orientar(puesto === 'hueco' ? 0 : 0.55);
    }
    centro = colocar(carbonito.raiz, $(puesto).getBoundingClientRect(), MEDIDA_CARBONITO);
    aparicion = Math.min(1, aparicion + dt / 0.5);
    carbonito.raiz.scale.multiplyScalar(Math.max(rebote(aparicion), 0.001));
    carbonito.actualizar(dt);

    // Equipos: el elegido entra por un lado y el anterior sale por el otro.
    if (cerca) pedirEquipo(carrusel.actual);
    const sitio = $('puesto-equipo').getBoundingClientRect();
    for (const [id, v] of vitrina) {
      const meta = cerca && id === universos[carrusel.actual].id ? 1 : 0;
      v.presencia = reducido ? meta : acotar(v.presencia + Math.sign(meta - v.presencia) * dt / 0.8);
      const { grupo } = v.equipo;
      grupo.visible = v.presencia > 0;
      if (!grupo.visible) continue;
      const k = suave(v.presencia);
      colocar(grupo, sitio, v.equipo.medida);
      grupo.position.x += v.lado * (1 - k) * sitio.width * 0.9;
      grupo.scale.multiplyScalar(0.35 + 0.65 * k);
      v.equipo.animar(reducido ? 0 : dt);
    }

    // Las partículas van al fondo, detrás de todo; se agrandan lo justo para compensar la distancia.
    const lejos = 1 + FONDO / camara.position.z;
    particulas.puntos.position.set(0, (alto / 2 - (seccion.top + seccion.height / 2)) * lejos, -FONDO);
    particulas.actualizar(reducido ? 0 : dt, ancho * lejos, seccion.height * lejos, cerca);
    renderer.render(escena, camara);
    sucio = false;
  }

  // Cursor en computadora; último toque en celular.
  const mirar = e => carbonito.mirar((e.clientX - centro.cx) / (ancho / 2), (e.clientY - centro.cy) / (alto / 2));
  addEventListener('pointermove', mirar, { passive: true });
  addEventListener('pointerdown', mirar, { passive: true });
  addEventListener('pointerover', e => {
    const boton = e.target.closest?.('a,button');
    if (boton && !boton.contains(e.relatedTarget)) carbonito.saltar();
  });
  const rayo = new THREE.Raycaster();
  addEventListener('click', e => {
    if (e.target.closest('a,button')) return;
    rayo.setFromCamera(new THREE.Vector2(e.clientX / ancho * 2 - 1, 1 - e.clientY / alto * 2), camara);
    if (rayo.intersectObject(carbonito.malla).length) carbonito.feliz();
  });

  addEventListener('scroll', () => { sucio = true; }, { passive: true });
  lienzo.addEventListener('webglcontextrestored', () => { sucio = true; });
  new ResizeObserver(medir).observe(lienzo);
  medir();
  dibujar(0);

  // El navegador detiene este bucle solo cuando la pestaña no se ve.
  let antes = performance.now();
  requestAnimationFrame(function cuadro(ahora) {
    requestAnimationFrame(cuadro);
    const dt = Math.min(Math.max(ahora - antes, 0) / 1000, 0.05);
    antes = ahora;
    if (sucio || carbonito.activo) dibujar(dt);
  });
}

try {
  await iniciar();
  performance.mark('carbonito-visible');   // para medir la carga desde la consola
} catch (error) {
  console.error('No se pudo mostrar a Carbonito:', error);
  raizHtml.classList.add('sin-3d');
}
raizHtml.classList.add('lista');
