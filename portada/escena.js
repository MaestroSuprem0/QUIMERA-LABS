// Escena 3D de la portada: un solo canvas fijo detrás del HTML, con Carbonito en la Entrada.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const RUTA_GLB = new URL('../assets/carbonito_web.glb', import.meta.url).href;
const PESO_GLB = 1569156;   // bytes; se usa solo si el servidor no informa el tamaño
const DISTANCIA = 4;        // de la cámara a Carbonito; fija, para que su perspectiva no cambie con la pantalla
const AIRE = 1.12;          // margen alrededor de Carbonito dentro de su hueco

const raiz = document.documentElement;
const lienzo = document.getElementById('lienzo');
const hueco = document.getElementById('hueco');
const carga = document.getElementById('carga');
const porcentaje = document.getElementById('porcentaje');

function mostrarAvance({ loaded, total }) {
  const avance = Math.min(loaded / (total || PESO_GLB), 1);
  const entero = Math.round(avance * 100);
  carga.style.setProperty('--avance', avance);
  carga.setAttribute('aria-valuenow', entero);
  porcentaje.textContent = `${entero} %`;
}

async function iniciar() {
  const renderer = new THREE.WebGLRenderer({ canvas: lienzo, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(20, 1, 0.1, 20);
  camara.position.z = DISTANCIA;

  // Luz suave de ambiente (cielo blanco, suelo lila) y una luz principal arriba, del lado del logo.
  escena.add(new THREE.HemisphereLight(0xffffff, 0xcfc8ee, 1.7));
  const principal = new THREE.DirectionalLight(0xffffff, 1.7);
  principal.position.set(-1.5, 2, 3);
  escena.add(principal);

  const gltf = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(RUTA_GLB, mostrarAvance);
  const carbonito = gltf.scene;
  carbonito.rotation.y = -Math.PI / 2;   // el modelo mira hacia +X; así mira a la cámara
  escena.add(carbonito);
  const medida = new THREE.Box3().setFromObject(carbonito).getSize(new THREE.Vector3());

  // Encuadra a Carbonito dentro de su hueco del HTML. Como el hueco sube con el scroll, él sube igual.
  function dibujar() {
    const ancho = lienzo.clientWidth, alto = lienzo.clientHeight;
    const r = hueco.getBoundingClientRect();
    const pixelesPorUnidad = Math.min(r.width / medida.x, r.height / medida.y) / AIRE;
    camara.fov = THREE.MathUtils.radToDeg(2 * Math.atan(alto / pixelesPorUnidad / 2 / DISTANCIA));
    // Corre la imagen para que el centro de la escena caiga en el centro del hueco.
    camara.setViewOffset(ancho, alto, ancho / 2 - (r.left + r.width / 2), alto / 2 - (r.top + r.height / 2), ancho, alto);
    renderer.render(escena, camara);
  }

  // Carbonito está quieto: solo se redibuja cuando algo cambia, como máximo una vez por cuadro.
  let pendiente = 0;
  function pedirDibujo() {
    cancelAnimationFrame(pendiente);
    pendiente = requestAnimationFrame(dibujar);
  }
  function ajustar() {
    renderer.setSize(lienzo.clientWidth, lienzo.clientHeight, false);
    dibujar();
  }
  addEventListener('scroll', pedirDibujo, { passive: true });
  lienzo.addEventListener('webglcontextrestored', pedirDibujo);
  const observador = new ResizeObserver(ajustar);   // ventana o textos cambian de tamaño
  observador.observe(lienzo);
  observador.observe(hueco);
  ajustar();
}

try {
  await iniciar();
  performance.mark('carbonito-visible');   // para medir la carga desde la consola
} catch (error) {
  console.error('No se pudo mostrar a Carbonito:', error);
  raiz.classList.add('sin-3d');
}
raiz.classList.add('lista');
