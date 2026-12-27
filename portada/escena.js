// Escena 3D de la portada: un solo canvas fijo detrás del HTML.
// Las medidas del mundo son píxeles de pantalla: cada objeto se coloca encima de un elemento del HTML,
// así la composición se cambia desde el CSS.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { crearCarbonito } from './carbonito.js';

const RUTA_GLB = new URL('../assets/carbonito_web.glb', import.meta.url).href;
const PESO_GLB = 1569156;                       // bytes; se usa solo si el servidor no informa el tamaño
const FOV = 20;
const MEDIDA_CARBONITO = { x: 0.9, y: 1.1 };    // con aire arriba para flotar y saltar

const $ = id => document.getElementById(id);
const raizHtml = document.documentElement;
const reducido = matchMedia('(prefers-reduced-motion: reduce)').matches;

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

  let centro = { cx: 0, cy: 0 };
  function dibujar(dt) {
    centro = colocar(carbonito.raiz, $('hueco').getBoundingClientRect(), MEDIDA_CARBONITO);
    carbonito.actualizar(dt);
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
