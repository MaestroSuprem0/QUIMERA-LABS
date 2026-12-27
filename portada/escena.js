// Escena 3D de la portada: un solo canvas fijo detrás del HTML.
// Las medidas del mundo son píxeles de pantalla: cada objeto se coloca encima de un elemento del HTML,
// así la composición se cambia desde el CSS.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { crearCarbonito } from './carbonito.js';
import { crearEquipo } from './equipos.js';
import { crearHistoria, cuadroFijo, tramo, TIEMPOS } from './historia.js';
import { crearParticulas } from './particulas.js';
import { universos, carrusel, alCambiar } from './universos.js';

const RUTA_GLB = new URL('../assets/carbonito_web.glb', import.meta.url).href;
const RUTA_MOLECULAS = new URL('./moleculas.json', import.meta.url).href;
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
  renderer.setPixelRatio(Math.min(devicePixelRatio, esCelular ? 1.5 : 2));
  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(FOV);

  // Luz suave de ambiente (cielo blanco, suelo lila) y una luz principal arriba, del lado del logo.
  escena.add(new THREE.HemisphereLight(0xffffff, 0xcfc8ee, 1.7));
  const principal = new THREE.DirectionalLight(0xffffff, 1.7);
  principal.position.set(-1.5, 2, 3);
  escena.add(principal);

  const [gltf, moleculas] = await Promise.all([
    new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(RUTA_GLB, mostrarAvance),
    fetch(RUTA_MOLECULAS).then(r => r.json()),
  ]);
  const carbonito = crearCarbonito(gltf.scene, reducido);
  escena.add(carbonito.raiz);

  const historia = crearHistoria(moleculas);
  escena.add(historia.raiz);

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
  let cambioEnCamino = false;   // el visitante cambió de universo mientras el equipo venía de la historia
  alCambiar((nuevo, sentido) => {
    cambioEnCamino = true;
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

  // Laboratorio de la historia: los equipos comparten escala (1 unidad = 1 cm) y piso.
  // En pantallas anchas van en fila; en el celular, el arrastre de vapor arriba y los otros dos abajo.
  function sitiosLaboratorio({ cx, cy, w, h }) {
    const enFila = w > h, s = enFila ? Math.min(w / 150, h / 96) : Math.min(w / 82, h / 156);
    const piso = cy - (enFila ? 48 : 78) * s;
    return enFila
      ? { s, titulacion: [cx - 55 * s, piso], 'arrastre-vapor': [cx + 4 * s, piso], soxhlet: [cx + 58 * s, piso] }
      : { s, 'arrastre-vapor': [cx, piso + 100 * s], titulacion: [cx - 21 * s, piso], soxhlet: [cx + 22 * s, piso] };
  }

  const capitulos = [...document.querySelectorAll('.capitulo')].map(el => ({ el, de: +el.dataset.de, a: +el.dataset.a }));
  const rect = id => $(id).getBoundingClientRect();
  const mezclar = THREE.MathUtils.lerp;
  let centro = { cx: 0, cy: 0 }, presentando = null, aparicion = 1, avance = 0;

  function dibujar(dt) {
    const entrada = rect('entrada'), tira = rect('historia'), escenario = rect('escenario'), lam = rect('lamina'), seccion = rect('universos');
    const cerca = seccion.top < alto && seccion.bottom > 0;
    const llegada = acotar(-entrada.top / entrada.height);         // 0 en la entrada, 1 cuando la historia queda fija
    const salida = acotar(-escenario.top / escenario.height);      // 0 mientras está fija, 1 cuando los universos llenan la pantalla

    // Avance de la historia. Se suaviza un poco para que la rueda del mouse no dé tirones.
    const real = acotar(-tira.top / (tira.height - escenario.height));
    if (reducido) avance = cuadroFijo(real);
    else if (Math.abs(real - avance) > 0.3 || Math.abs(real - avance) < 1e-4) avance = real;
    else avance += (real - avance) * (1 - Math.exp(-9 * dt));
    for (const c of capitulos) c.el.classList.toggle('activo', real >= c.de && real < c.a);
    $('entrada').style.setProperty('--sale', llegada);

    // Carbonito: en la entrada; baja con el visitante a la historia y se encoge hasta ser un átomo;
    // reaparece al costado de los universos para presentar el equipo.
    const presenta = seccion.top < alto * 0.7;
    if (presenta !== presentando) {
      if (presentando !== null) { aparicion = reducido ? 1 : 0; carbonito.saltar(); }
      presentando = presenta;
      carbonito.orientar(presenta ? 0.55 : 0);
    }
    let sitio = rect(presenta ? 'puesto-carbonito' : 'hueco'), tamano = 1;
    if (!presenta && llegada > 0) {
      const k = suave(llegada), fija = lam.top - Math.max(escenario.top, 0);
      sitio = { left: mezclar(sitio.left, lam.left, k), top: mezclar(sitio.top - entrada.top, fija, k), width: mezclar(sitio.width, lam.width, k), height: mezclar(sitio.height, lam.height, k) };
      tamano = 1 - tramo(avance, ...TIEMPOS.encoger);
    }
    aparicion = Math.min(1, aparicion + dt / 0.5);
    if (presenta) tamano = rebote(aparicion);
    carbonito.raiz.visible = tamano > 0.001;
    if (carbonito.raiz.visible) {
      centro = colocar(carbonito.raiz, sitio, MEDIDA_CARBONITO);
      carbonito.raiz.scale.multiplyScalar(tamano);
      carbonito.raiz.rotation.y = presenta ? 0 : (1 - tamano) * Math.PI * 2;
      carbonito.actualizar(dt);
    }

    // Equipos. Se construyen de a uno por cuadro, poco antes de necesitarse.
    if (cerca) pedirEquipo(carrusel.actual);
    if (avance > 0.5) { const falta = universos.findIndex(u => TIEMPOS.armado[u.id] && !vitrina.has(u.id)); if (falta >= 0) pedirEquipo(falta); }
    if (salida === 0 || salida === 1) cambioEnCamino = false;
    const enHistoria = salida < 1 && !cambioEnCamino;
    const lamina = { cx: lam.left + lam.width / 2 - ancho / 2, cy: alto / 2 - (lam.top + lam.height / 2), w: lam.width, h: lam.height };
    const lab = sitiosLaboratorio(lamina), puestoEquipo = rect('puesto-equipo');
    let sitioVaso = null;
    for (const [id, v] of vitrina) {
      const { grupo, medida } = v.equipo, elegido = id === universos[carrusel.actual].id;
      let armado = 1;
      if (enHistoria) {
        armado = TIEMPOS.armado[id] ? tramo(avance, ...TIEMPOS.armado[id]) : 0;
        v.presencia = elegido && armado === 1 ? 1 : 0;
      } else {
        const meta = cerca && elegido ? 1 : 0;
        v.presencia = reducido ? meta : acotar(v.presencia + Math.sign(meta - v.presencia) * dt / 0.8);
      }
      grupo.visible = enHistoria ? armado > 0 : v.presencia > 0;
      if (!grupo.visible) continue;

      const k = enHistoria ? 1 : suave(v.presencia);
      colocar(grupo, puestoEquipo, medida);
      grupo.position.x += v.lado * (1 - k) * puestoEquipo.width * 0.6;
      grupo.scale.multiplyScalar(0.35 + 0.65 * k);
      if (enHistoria) {
        // Del laboratorio a su universo: el elegido viaja con el scroll; los demás se van con la historia.
        const viaje = elegido ? suave(salida) : 0, [x, piso] = lab[id];
        grupo.position.set(mezclar(x, grupo.position.x, viaje), mezclar(piso + v.equipo.alturaCentro * lab.s, grupo.position.y, viaje), 0);
        grupo.scale.setScalar(mezclar(lab.s, grupo.scale.x, viaje));
      }
      v.equipo.armar(armado);
      v.equipo.animar(reducido ? 0 : dt);
      if (enHistoria && v.equipo.receptor) sitioVaso = { posicion: v.equipo.receptor.getWorldPosition(new THREE.Vector3()), escala: grupo.scale.x };
    }
    historia.actualizar(avance, reducido ? 0 : dt, lamina, sitioVaso);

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
    // Próximamente y Créditos tapan la escena: mientras llenan la pantalla no se dibuja nada.
    if (rect('universos').bottom < 0) return;
    if (sucio || carbonito.activo) dibujar(dt);
  });
}

try {
  await iniciar();
  performance.mark('carbonito-visible');   // para medir la carga desde la consola
} catch (error) {
  console.error('No se pudo mostrar a Carbonito:', error);
  raizHtml.classList.replace('con-3d', 'sin-3d');
}
raizHtml.classList.add('lista');
