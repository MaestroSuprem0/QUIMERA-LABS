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
const PIES = 0.482;                             // del centro de Carbonito a sus pies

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

  // Luz suave de ambiente (cielo blanco, suelo celeste) y una luz principal arriba, del lado del logo.
  escena.add(new THREE.HemisphereLight(0xffffff, 0xc6d2f2, 1.7));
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

  // Centro y escala de un objeto para que quepa lo más grande posible en un rectángulo de la pantalla.
  const encajar = (r, medida) => ({
    x: r.left + r.width / 2 - ancho / 2, y: alto / 2 - (r.top + r.height / 2), s: Math.min(r.width / medida.x, r.height / medida.y),
  });
  function colocar(objeto, { x, y, s }) { objeto.position.set(x, y, 0); objeto.scale.setScalar(s); }

  // Laboratorio de la historia: posición [x, piso, escala] de cada equipo, con 1 unidad = 1 cm.
  // En pantallas anchas van en fila; en el celular, el arrastre de vapor arriba y los otros dos abajo.
  // guia: de dónde a dónde camina Carbonito, en cuántos saltitos y su alto en cm.
  function sitiosLaboratorio({ cx, cy, w, h }) {
    if (w > h) {
      const s = Math.min(w / 166, h / 96), piso = cy - 46 * s;
      return {
        equipos: { titulacion: [cx - 41 * s, piso, s], 'arrastre-vapor': [cx + 10 * s, piso, s], soxhlet: [cx + 61 * s, piso, s] },
        guia: { desde: cx + w / 2 + 40 * s, hasta: cx - 66 * s, piso: piso - 4 * s, s: 40 * s, saltos: 8, alFinal: 0.5 },
      };
    }
    const arriba = Math.min(w / 80, h * 0.44 / 56), abajo = Math.min(w / 96, h * 0.5 / 93), piso = cy - h * 0.47;
    return {
      equipos: { 'arrastre-vapor': [cx, cy + h * 0.5 - 56 * arriba, arriba], titulacion: [cx - 0.33 * w, piso, abajo], soxhlet: [cx + 0.32 * w, piso, abajo] },
      guia: { desde: cx + w * 0.75, hasta: cx - 0.02 * w, piso, s: 38 * abajo, saltos: 4, alFinal: 0 },
    };
  }

  const capitulos = [...document.querySelectorAll('.capitulo')].map(el => ({ el, de: +el.dataset.de, a: +el.dataset.a }));
  const rect = id => $(id).getBoundingClientRect();
  const mezclar = THREE.MathUtils.lerp;
  let centro = { cx: 0, cy: 0 }, lugar = null, aparicion = 1, avance = 0, pasos = 0;

  function dibujar(dt) {
    const entrada = rect('entrada'), tira = rect('historia'), escenario = rect('escenario'), lam = rect('lamina'), seccion = rect('universos');
    const cerca = seccion.top < alto && seccion.bottom > 0, llego = seccion.top < alto * 0.7;
    const llegada = acotar(-entrada.top / entrada.height);         // 0 en la entrada, 1 cuando la historia queda fija
    const enHistoria = lam.bottom > 0;                             // después, los equipos y Carbonito son de los universos

    // Avance de la historia. Se suaviza un poco para que la rueda del mouse no dé tirones.
    const real = acotar(-tira.top / (tira.height - escenario.height));
    if (reducido) avance = cuadroFijo(real);
    else if (Math.abs(real - avance) > 0.3 || Math.abs(real - avance) < 1e-4) avance = real;
    else avance += (real - avance) * (1 - Math.exp(-9 * dt));
    for (const c of capitulos) c.el.classList.toggle('activo', real >= c.de && real < c.a);
    $('entrada').style.setProperty('--sale', llegada);

    const lamina = { cx: lam.left + lam.width / 2 - ancho / 2, cy: alto / 2 - (lam.top + lam.height / 2), w: lam.width, h: lam.height };
    const lab = sitiosLaboratorio(lamina);

    // Carbonito recibe en la entrada, baja con el visitante a la historia y se encoge hasta ser un átomo.
    // Vuelve como guía: entra al laboratorio a saltitos y, después del video, presenta los universos.
    const nuevo = !enHistoria ? 'universos' : avance >= TIEMPOS.visita[0] ? 'laboratorio' : 'entrada';
    if (nuevo !== lugar) { lugar = nuevo; pasos = 0; aparicion = lugar === 'universos' && !reducido ? 0 : 1; }
    let tamano = 1;
    if (lugar === 'universos') {
      if (llego && aparicion === 0) carbonito.saltar();
      if (llego) aparicion = Math.min(1, aparicion + dt / 0.5);
      tamano = aparicion > 0 ? rebote(aparicion) : 0;
      colocar(carbonito.raiz, encajar(rect('puesto-carbonito'), MEDIDA_CARBONITO));
      carbonito.caminar(0, 0); carbonito.orientar(0.55);
    } else if (lugar === 'laboratorio') {
      const { desde, hasta, piso, s, saltos, alFinal } = lab.guia, [ini, fin] = TIEMPOS.visita;
      // El scroll dice hasta qué saltito llegar; él los da a su ritmo y siempre termina en el piso.
      const falta = Math.round(acotar((avance - ini) / (fin - ini)) * saltos) - pasos;
      pasos += reducido ? falta : Math.sign(falta) * Math.min(Math.abs(falta), dt * Math.max(3.4, Math.abs(falta) * 2.6));
      const camina = !reducido && Math.abs(falta) > 0.01, sentido = camina ? -Math.sign(falta) : 0;
      carbonito.caminar(camina ? 0.2 * Math.abs(Math.sin(pasos * Math.PI)) : 0, sentido);
      carbonito.orientar(camina ? sentido * 0.95 : pasos >= saltos ? alFinal : -0.3);
      colocar(carbonito.raiz, { x: mezclar(desde, hasta, pasos / saltos), y: piso + PIES * s, s });
      carbonito.raiz.position.z = s * 0.6;                         // camina por delante de los equipos
    } else {
      let sitio = rect('hueco');
      if (llegada > 0) {
        const k = suave(llegada), fija = lam.top - Math.max(escenario.top, 0), aire = lam.width * 0.06;
        sitio = { left: mezclar(sitio.left, lam.left + aire, k), top: mezclar(sitio.top - entrada.top, fija, k), width: mezclar(sitio.width, lam.width - 2 * aire, k), height: mezclar(sitio.height, lam.height, k) };
        tamano = 1 - tramo(avance, ...TIEMPOS.encoger);
      }
      colocar(carbonito.raiz, encajar(sitio, MEDIDA_CARBONITO));
      carbonito.caminar(0, 0); carbonito.orientar(0);
    }
    carbonito.raiz.visible = tamano > 0.001;
    if (carbonito.raiz.visible) {
      const { x, y } = carbonito.raiz.position;
      centro = { cx: x + ancho / 2, cy: alto / 2 - y };
      carbonito.raiz.scale.multiplyScalar(tamano);
      carbonito.raiz.rotation.y = lugar === 'entrada' ? (1 - tamano) * Math.PI * 2 : 0;
      carbonito.actualizar(dt);
    }

    // Equipos. Se construyen de a uno por cuadro, poco antes de necesitarse.
    if (cerca) pedirEquipo(carrusel.actual);
    const pendiente = avance > 0.5 ? universos.findIndex(u => TIEMPOS.armado[u.id] && !vitrina.has(u.id)) : -1;
    if (pendiente >= 0) pedirEquipo(pendiente);
    const puestoEquipo = rect('puesto-equipo');
    let sitioVaso = null;
    for (const [id, v] of vitrina) {
      const { grupo, medida } = v.equipo, elegido = id === universos[carrusel.actual].id;
      let armado = 1;
      if (enHistoria) {
        armado = TIEMPOS.armado[id] ? tramo(avance, ...TIEMPOS.armado[id]) : 0;
        v.presencia = 0; v.lado = 1;                               // en los universos entrará por la derecha
      } else {
        const meta = llego && seccion.bottom > 0 && elegido ? 1 : 0;
        v.presencia = reducido ? meta : acotar(v.presencia + Math.sign(meta - v.presencia) * dt / 0.8);
      }
      grupo.visible = enHistoria ? armado > 0 : v.presencia > 0;
      if (!grupo.visible) continue;

      if (enHistoria) {
        const [x, piso, s] = lab.equipos[id];
        colocar(grupo, { x, y: piso + v.equipo.alturaCentro * s, s });
      } else {
        const k = suave(v.presencia);
        colocar(grupo, encajar(puestoEquipo, medida));
        grupo.position.x += v.lado * (1 - k) * puestoEquipo.width * 0.6;
        grupo.scale.multiplyScalar(0.35 + 0.65 * k);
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
    sucio = pendiente >= 0;                                         // con movimiento reducido, pide otro cuadro hasta tenerlos todos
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
    if (e.target.closest('a,button,.viaje')) return;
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
    // El video, Próximamente y la autoría tapan la escena: mientras llenan la pantalla no se dibuja nada.
    const viaje = rect('viaje');
    if (rect('universos').bottom < 0 || (viaje.top <= 0 && viaje.bottom >= alto)) return;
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
