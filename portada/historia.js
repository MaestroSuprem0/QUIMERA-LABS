// Historia "del átomo al laboratorio": todo depende de un avance p de 0 a 1 que sale del scroll,
// por eso al subir se rebobina. Los tiempos de cada capítulo están en TIEMPOS.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { taller, toon, liquido, relleno, torno, PERFIL_VASO } from './equipos.js';

const acotar = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const suave = x => x * x * (3 - 2 * x);
/** De 0 a 1 mientras p va de a hasta b, arrancando y frenando despacio. */
export const tramo = (p, a, b) => suave(acotar((p - a) / (b - a)));

export const TIEMPOS = {
  encoger: [0.05, 0.145],                                      // Carbonito se hace pequeño
  atomo: [0.085, 0.165], salirAtomo: [0.31, 0.36],
  moleculas: [[0.31, 0.38], [0.42, 0.49], [0.54, 0.62]],       // metano, etanol, cineol
  vaso: [0.66, 0.72], lluvia: [0.69, 0.81],
  mudanza: [0.82, 0.88],                                       // el vaso viaja a su sitio en el equipo
  // Carbonito entra por la derecha y cada equipo se arma cuando él pasa por delante
  visita: [0.84, 0.985],
  armado: { soxhlet: [0.845, 0.905], 'arrastre-vapor': [0.87, 0.945], titulacion: [0.915, 0.985] },
};
// Con movimiento reducido, cada capítulo es una imagen fija tomada en su mejor momento.
const FIJOS = [[0.1, 0], [0.31, 0.27], [0.42, 0.4], [0.54, 0.51], [0.67, 0.64], [0.82, 0.775], [2, 1]];
export const cuadroFijo = p => FIJOS.find(([hasta]) => p < hasta)[1];

// Colores CPK: carbono gris oscuro, hidrógeno blanco, oxígeno rojo
const CPK = { C: 0x454B57, H: 0xFFFFFF, O: 0xE0332E }, RADIO = { C: 0.46, H: 0.31, O: 0.45 };
const PASOS = ['metano', 'etanol', 'cineol'];
const GOTAS = 9;

export function crearHistoria(datos) {
  const raiz = new THREE.Group();
  const atomo = crearAtomo(), molecula = crearMolecula(datos), vaso = crearVaso(), lluvia = crearLluvia(datos.cineol);
  raiz.add(atomo.grupo, molecula.grupo, vaso.grupo, lluvia.malla);
  let tiempo = 0;

  return {
    raiz, vaso: vaso.grupo,
    /** cx, cy, w, h: centro y tamaño de la lámina en unidades de la escena. sitio: dónde termina el vaso. */
    actualizar(p, dt, { cx, cy, w, h }, sitio) {
      tiempo += dt;
      const lado = Math.min(w, h), vertical = h > w;             // en el celular la lámina es más alta que ancha
      const llena = vertical ? 0.94 : 0.8;                       // parte de la lámina que ocupan las moléculas
      raiz.visible = p > TIEMPOS.atomo[0] && p < 1;
      if (!raiz.visible) return;

      // Capítulo 1: átomo de carbono
      const a = tramo(p, ...TIEMPOS.atomo) * (1 - tramo(p, ...TIEMPOS.salirAtomo));
      atomo.grupo.visible = a > 0;
      atomo.grupo.position.set(cx, cy, 0); atomo.grupo.scale.setScalar(Math.max(a * lado * (vertical ? 0.46 : 0.43), 0.001));
      atomo.actualizar(tiempo, tramo(p, 0.11, 0.2), vertical);

      // Capítulo 2: moléculas. f vale 0 en el átomo suelto, 1 metano, 2 etanol, 3 cineol.
      const f = TIEMPOS.moleculas.reduce((s, [x, y]) => s + acotar((p - x) / (y - x)), 0);
      const cae = tramo(p, TIEMPOS.lluvia[0] - 0.01, TIEMPOS.lluvia[0] + 0.05);
      const i = Math.min(2, Math.floor(f)), anchoVisible = THREE.MathUtils.lerp(molecula.anchos[i], molecula.anchos[i + 1], suave(f - i)) / llena;
      const escalaVaso = vertical ? Math.min(h * 0.58 / 9.3, w * 0.84 / 8) : h * 0.5 / 9.3, escalaMini = escalaVaso * 0.34;
      molecula.grupo.visible = f > 0 && cae < 1;
      if (molecula.grupo.visible) {
        molecula.grupo.position.set(cx, cy + cae * h * 0.36, 0);
        molecula.grupo.scale.setScalar(THREE.MathUtils.lerp(lado / anchoVisible, escalaMini, cae));
        molecula.grupo.rotation.set(0.25, tiempo * 0.45, 0);
        molecula.actualizar(f);
      }

      // Capítulo 3: el vaso sube, recibe las moléculas y se muda al equipo de arrastre de vapor
      const sube = tramo(p, ...TIEMPOS.vaso), muda = sitio ? tramo(p, ...TIEMPOS.mudanza) : 0;
      vaso.grupo.visible = sube > 0 && p < TIEMPOS.armado['arrastre-vapor'][1];   // después lo reemplaza el receptor del equipo
      const base = cy - h * 0.42;
      if (vaso.grupo.visible) {
        vaso.grupo.position.set(cx, base - (1 - sube) * h * 0.9, 0);
        vaso.grupo.scale.setScalar(escalaVaso);
        if (muda > 0) {
          vaso.grupo.position.lerp(sitio.posicion, muda); vaso.grupo.position.y += Math.sin(muda * Math.PI) * h * 0.06;
          vaso.grupo.scale.setScalar(THREE.MathUtils.lerp(escalaVaso, sitio.escala, muda));
        }
        const llovido = acotar((p - TIEMPOS.lluvia[0] - 0.05) / (TIEMPOS.lluvia[1] - TIEMPOS.lluvia[0] - 0.05));
        vaso.actualizar(llovido, vaso.grupo.scale.x);
      }
      lluvia.malla.visible = cae > 0.95 && p < TIEMPOS.lluvia[1] + 0.01;
      if (lluvia.malla.visible) lluvia.actualizar(p, tiempo, { cx, arriba: cy + h * 0.36, superficie: base + 4 * escalaVaso, radio: 2.4 * escalaVaso, escala: escalaMini });
    },
  };
}

/* ===== Átomo de carbono: modelo de Bohr, con radio 1 en la segunda capa ===== */
function crearAtomo() {
  const { grupo, eje, mk, contorno } = taller();
  const nucleo = new THREE.Group(); eje.add(nucleo);
  // Los 12 vértices de un icosaedro dan un empaque compacto para 6 protones y 6 neutrones
  const v = new THREE.IcosahedronGeometry(0.15, 0).attributes.position, vistos = new Set();
  const nucleon = new THREE.SphereGeometry(0.105, 24, 16), proton = toon(0xE5484D), neutron = toon(0x9AA3B5);
  for (let i = 0; i < v.count; i++) {
    const p = [v.getX(i), v.getY(i), v.getZ(i)], clave = p.map(x => x.toFixed(3)).join();
    if (vistos.has(clave)) continue;
    mk(nucleon, vistos.size % 2 ? neutron : proton, nucleo, { pos: p }); vistos.add(clave);
  }
  const electron = new THREE.SphereGeometry(0.06, 20, 14), matElectron = toon(0xF8CD31), matOrbita = new THREE.MeshBasicMaterial({ color: 0x412BFD, transparent: true, opacity: 0.6 });
  const capas = [{ r: 0.52, n: 2, rot: [1.15, 0.35, 0], v: 1.5 }, { r: 1, n: 4, rot: [1.25, -0.3, 0], v: 0.8 }].map(c => {
    const plano = new THREE.Group(), giro = new THREE.Group(); plano.rotation.set(...c.rot); plano.add(giro); eje.add(plano);
    plano.add(new THREE.Mesh(new THREE.TorusGeometry(c.r, 0.007, 8, 128), matOrbita));
    for (let i = 0; i < c.n; i++) { const a = i / c.n * Math.PI * 2; mk(electron, matElectron, giro, { pos: [c.r * Math.cos(a), c.r * Math.sin(a), 0] }); }
    return { ...c, plano, giro };
  });
  return {
    grupo,
    /** abre: 0 sin capas, 1 completas. vertical: órbitas más de frente, para llenar una lámina alta. */
    actualizar(t, abre, vertical) {
      nucleo.rotation.set(t * 0.3, t * 0.5, 0);
      eje.rotation.y = Math.sin(t * 0.25) * 0.25;
      capas.forEach((c, i) => { c.giro.rotation.z = t * c.v; c.plano.rotation.x = c.rot[0] - (vertical ? 0.55 : 0); c.plano.scale.setScalar(Math.max(0.001, acotar(abre * 1.5 - i * 0.5))); });
      contorno.uniforms.t.value = 1.2 / grupo.scale.x;
    },
  };
}

/* ===== Moléculas: los mismos átomos viajan de una a la siguiente ===== */
function crearMolecula(datos) {
  // Un puesto por átomo del cineol. Cada molécula usa los primeros puestos de cada elemento.
  const puestos = ['C', 'O', 'H'].flatMap(e => datos.cineol.atomos.filter(a => a[0] === e).map((_, n) => ({ e, n })));
  const indice = (e, n) => puestos.findIndex(x => x.e === e && x.n === n);
  const pasos = PASOS.map(nombre => {
    const cuenta = { C: 0, O: 0, H: 0 }, puestoDe = datos[nombre].atomos.map(([e]) => indice(e, cuenta[e]++));
    const pos = Array(puestos.length).fill(null);
    datos[nombre].atomos.forEach(([, x, y, z], i) => { pos[puestoDe[i]] = new THREE.Vector3(x, y, z); });
    return { pos, enlaces: datos[nombre].enlaces.map(([a, b]) => [puestoDe[a], puestoDe[b]]) };
  });
  // Paso 0: solo el carbono del átomo, en el centro
  pasos.unshift({ pos: puestos.map((_, i) => i === 0 ? new THREE.Vector3() : null), enlaces: [] });
  // Ancho que barre cada molécula al girar, en Å; el carbono suelto usa el mismo que el metano
  const anchos = pasos.map(({ pos }) => 2 * Math.max(...pos.map((v, i) => v ? Math.hypot(v.x, v.z) + RADIO[puestos[i].e] : 0)));
  anchos[0] = anchos[1];
  // Los átomos que todavía no están esperan lejos, en la dirección por la que van a llegar
  const lejos = puestos.map((_, i) => { const p = pasos.find(s => s.pos[i]).pos[i].clone(); return p.setLength(Math.max(p.length(), 0.5) + 3.5); });

  const grupo = new THREE.Group();
  const bolas = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 28, 20), toon(0xffffff), puestos.length);
  puestos.forEach(({ e }, i) => bolas.setColorAt(i, new THREE.Color(CPK[e])));
  const palos = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.12, 1, 14), toon(0xB9BFCC), datos.cineol.enlaces.length);
  const uGrosor = { value: 0.03 };
  const contorno = new THREE.ShaderMaterial({
    uniforms: { t: uGrosor }, side: THREE.BackSide,
    vertexShader: 'uniform float t; void main(){ vec4 p = instanceMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(instanceMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(p.xyz + n * t * step(0.001, length(instanceMatrix[0].xyz)), 1.0); }',
    fragmentShader: 'void main(){ gl_FragColor = vec4(0.03, 0.05, 0.08, 1.0); }',
  });
  const mallas = [bolas, palos].map(m => { m.frustumCulled = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); const c = new THREE.InstancedMesh(m.geometry, contorno, m.count); c.instanceMatrix = m.instanceMatrix; c.frustumCulled = false; grupo.add(m, c); return m; });
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), d = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const actual = puestos.map(() => new THREE.Vector3());
  const NADA = new THREE.Matrix4().makeScale(0, 0, 0);

  return {
    grupo, anchos,
    actualizar(f) {
      const i = Math.min(2, Math.floor(f)), k = f - i, de = pasos[i], a = pasos[i + 1];
      puestos.forEach(({ e }, n) => {
        const kn = suave(acotar(k * 1.4 - 0.4 * n / puestos.length));                        // llegan uno tras otro
        const pa = de.pos[n] ?? lejos[n], pb = a.pos[n] ?? lejos[n];
        actual[n].lerpVectors(pa, pb, kn);
        const r = RADIO[e] * THREE.MathUtils.lerp(de.pos[n] ? 1 : 0, a.pos[n] ? 1 : 0, Math.min(1, kn * 2.5));
        bolas.setMatrixAt(n, r > 0 ? M.makeScale(r, r, r).setPosition(actual[n]) : NADA);
      });
      // Los enlaces viejos se cortan al empezar y los nuevos se forman al llegar los átomos
      const { enlaces } = k < 0.5 ? de : a, grosor = k < 0.5 ? 1 - acotar(k / 0.2) : acotar((k - 0.8) / 0.2);
      for (let n = 0; n < palos.count; n++) {
        if (!enlaces[n] || grosor === 0) { palos.setMatrixAt(n, NADA); continue; }
        const A = actual[enlaces[n][0]], B = actual[enlaces[n][1]]; d.subVectors(B, A); const largo = d.length();
        palos.setMatrixAt(n, M.compose(s.addVectors(A, B).multiplyScalar(0.5).clone(), q.setFromUnitVectors(Y, d.divideScalar(largo)), new THREE.Vector3(grosor, largo, grosor)));
      }
      mallas.forEach(m => { m.instanceMatrix.needsUpdate = true; });
      uGrosor.value = 1.3 / grupo.scale.x;
    },
  };
}

/* ===== Vaso: agua abajo y el aceite esencial flotando, igual que el receptor del equipo ===== */
function crearVaso() {
  const { grupo, eje, deVidrio, deLiquido } = taller();
  deLiquido(relleno(() => 3.4, 0.15, 3.6), liquido(0xD6E9EE, 0.85), eje);
  const aceite = deLiquido(new THREE.CylinderGeometry(3.4, 3.4, 1, 36).translate(0, 0.5, 0), liquido(0xE0A93B, 0.95), eje, [0, 3.6, 0], 2);
  deVidrio(torno(PERFIL_VASO), eje);
  return { grupo, actualizar(lleno) { aceite.visible = lleno > 0; aceite.scale.y = Math.max(0.01, 0.9 * lleno); } };
}

/* ===== Lluvia de moléculas de cineol, en versión pequeña ===== */
function crearLluvia({ atomos }) {
  const partes = atomos.map(([e, x, y, z]) => {
    const g = new THREE.SphereGeometry(RADIO[e] * 1.5, 10, 8).translate(x, y, z), c = new THREE.Color(CPK[e]);
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3)); return g;
  });
  const malla = new THREE.InstancedMesh(mergeGeometries(partes), toon(0xffffff, { vertexColors: true }), GOTAS); malla.frustumCulled = false;
  const M = new THREE.Matrix4(), giro = new THREE.Euler(), q = new THREE.Quaternion(), pos = new THREE.Vector3(), esc = new THREE.Vector3();
  return {
    malla,
    actualizar(p, t, { cx, arriba, superficie, radio, escala }) {
      const [ini, fin] = TIEMPOS.lluvia, dura = 0.05, primero = ini + 0.045;
      for (let i = 0; i < GOTAS; i++) {
        const inicio = primero + (fin - dura - primero) * i / (GOTAS - 1), k = acotar((p - inicio) / dura);
        const x = i === 0 ? 0 : Math.sin(i * 2.4) * radio * 0.8;
        const y = arriba + (superficie - arriba) * k ** 1.5;
        const r = escala * (i === 0 ? 1 : Math.min(1, k * 3.5)) * (1 - acotar((k - 0.9) / 0.1));        // desaparece al tocar el líquido
        malla.setMatrixAt(i, M.compose(pos.set(cx + x, y, Math.cos(i * 2.4) * radio * 0.5), q.setFromEuler(giro.set(0.25 + k * 2 * i, t * 0.45 + i, k * i)), esc.setScalar(Math.max(r, 0))));
      }
      malla.instanceMatrix.needsUpdate = true;
    },
  };
}
