// Motor de QUIMERA LABS, parte 1: la escena 3D y las funciones para dibujar piezas.
// Sale de los equipos 01 a 03 y conserva sus nombres (mk, segment, tube...) para poder migrarlos después.
// Al importarlo se arma la escena dentro de <main>. Unidades: 1 = 1 cm.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export { THREE };
export const $ = s => document.querySelector(s);
export const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
export const V2 = THREE.Vector2, V3 = THREE.Vector3;
export const clamp01 = x => Math.max(0, Math.min(1, x));
const Y = new V3(0, 1, 0);
const cssVar = n => getComputedStyle(document.documentElement).getPropertyValue(n).trim();

/* ====================== Página ====================== */
const herramienta = (id, texto, dibujo, extra = '') => `<button class="tool" id="${id}" title="${texto}" aria-label="${texto}"${extra}><svg viewBox="0 0 24 24">${dibujo}</svg></button>`;
$('main').innerHTML = `
  <section class="stage" id="stage" aria-label="Modelo 3D del montaje">
    <div class="loading" id="loading">Montando el equipo…</div>
    <div id="overlay"><svg aria-hidden="true"><path class="tie" id="ties" d=""></path><path class="leader" id="leader" d=""></path></svg></div>
    <div class="popup" id="popup" hidden>
      <button class="x" id="popClose" aria-label="Cerrar">×</button>
      <h3 id="popTitle"></h3>
      <p id="popText"></p>
      <button class="btn" id="popZoom"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/></svg>Acercar</button>
    </div>
    <div class="hint" id="hint"></div>
    <div class="toast" id="toast" role="status" aria-live="polite" hidden></div>
    <div class="toolbar" role="toolbar" aria-label="Vista">
      ${herramienta('tRotL', 'Girar a la izquierda', '<path d="M4 12a8 8 0 1 0 2.5-5.8"/><path d="M4 4v4h4"/>')}
      ${herramienta('tRotR', 'Girar a la derecha', '<path d="M20 12a8 8 0 1 1-2.5-5.8"/><path d="M20 4v4h-4"/>')}
      <span class="sep"></span>
      ${herramienta('tOut', 'Alejar', '<path d="M5 12h14"/>')}
      ${herramienta('tIn', 'Acercar', '<path d="M5 12h14M12 5v14"/>')}
      <span class="sep"></span>
      ${herramienta('tHome', 'Vista inicial', '<path d="M12 3l8 4.5v9L12 21l-8-4.5v-9z"/><path d="M12 12l8-4.5M12 12v9M12 12L4 7.5"/>')}
      ${herramienta('tLabels', 'Mostrar etiquetas', '<path d="M3 12h3M9 7h12v10H9z"/><circle cx="4" cy="12" r="1.5"/>', ' aria-pressed="true"')}
    </div>
  </section>
  <aside id="panel" aria-live="polite"></aside>`;

/* ====================== Escena, cámara y luces ====================== */
export const stage = $('#stage');
export const renderer = (() => {
  try { return new THREE.WebGLRenderer({ antialias: true, alpha: true }); }
  catch (e) {
    document.documentElement.classList.add('sin-3d');
    $('#loading').textContent = 'Este navegador no pudo iniciar el 3D. Prueba con otro navegador o activa la aceleración por hardware.';
    throw e;
  }
})();
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
stage.prepend(renderer.domElement);

export const scene = new THREE.Scene();
export const VIEW = 100;                                          // alto visible, en cm, con zoom 1
export const camera = new THREE.OrthographicCamera(-50, 50, 50, -50, 1, 2000);
export const controls = new OrbitControls(camera, renderer.domElement);
Object.assign(controls, { enableDamping: true, dampingFactor: 0.08, minPolarAngle: 0.35, maxPolarAngle: 1.42, minZoom: 0.45, maxZoom: 9, screenSpacePanning: true });

scene.add(new THREE.HemisphereLight(0xffffff, 0x8a99a6, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(40, 90, 55); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -75, right: 75, top: 75, bottom: -75, near: 1, far: 320 }); sun.shadow.bias = -0.0005;
scene.add(sun);
const bench = new THREE.Mesh(new RoundedBoxGeometry(124, 2, 124, 3, 1.2), new THREE.MeshLambertMaterial({ color: cssVar('--bench') }));
bench.position.y = -1; bench.receiveShadow = true; scene.add(bench);
const grid = new THREE.GridHelper(120, 30);
grid.position.y = 0.02; Object.assign(grid.material, { transparent: true, opacity: 0.4 }); grid.material.color.set(cssVar('--grid')); scene.add(grid);

/* ====================== Materiales ====================== */
export const accentColor = new THREE.Color(cssVar('--accent'));
const gradient = new THREE.DataTexture(new Uint8Array([80, 165, 255]), 3, 1, THREE.RedFormat);
gradient.minFilter = gradient.magFilter = THREE.NearestFilter; gradient.needsUpdate = true;
export const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: gradient, ...extra });
const outlineMat = new THREE.ShaderMaterial({ uniforms: { c: { value: new THREE.Color(cssVar('--ink3d')) }, t: { value: 0.11 } }, side: THREE.BackSide,
  vertexShader: `uniform float t; void main(){ vec3 p = position + normal * t; gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }`,
  fragmentShader: `uniform vec3 c; void main(){ gl_FragColor = vec4(c,1.0); }` });
/** Grosor del contorno dibujado, en cm. Los montajes pequeños se ven más de cerca y lo piden más fino. */
export const trazo = cm => { outlineMat.uniforms.t.value = cm; };
export function glassMat() {
  return new THREE.ShaderMaterial({
    uniforms: { tint: { value: new THREE.Color(cssVar('--glass')) }, ink: { value: new THREE.Color(cssVar('--glassink')) }, acc: { value: accentColor }, hi: { value: 0 } },
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    vertexShader: `varying vec3 vN; void main(){ vN = normalize(normalMatrix*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
    fragmentShader: `uniform vec3 tint; uniform vec3 ink; uniform vec3 acc; uniform float hi; varying vec3 vN;
      void main(){ vec3 n = normalize(vN); float f = 1.0 - abs(n.z); float rim = smoothstep(0.66, 0.97, f);
        float band = gl_FrontFacing ? smoothstep(0.22,0.28,n.x) * (1.0 - smoothstep(0.40,0.46,n.x)) : 0.0;
        vec3 col = mix(tint, ink, rim*0.9) + band*0.55; col = mix(col, acc, hi*0.45);
        gl_FragColor = vec4(col, 0.10 + rim*0.82 + band*0.35 + hi*0.12); }` });
}

/* ====================== Formas ====================== */
export const pickables = [];
export const colliderMat = new THREE.MeshBasicMaterial({ visible: false });
const marcar = (m, part, sub, ctrl) => { m.userData.part = part; if (sub) m.userData.sub = sub; if (ctrl) m.userData.ctrl = ctrl; pickables.push(m); };

/** Agrega una malla. part: pieza a la que pertenece; sub: pieza dentro de otra; ctrl: control que acciona en Operar. */
export function mk(geo, mat, parent, { pos = [0, 0, 0], rot = [0, 0, 0], outline = true, shadow = true, part = null, sub = null, ctrl = null, order = 0, noGhost = false } = {}) {
  const m = new THREE.Mesh(geo, mat); m.position.set(...pos); m.rotation.set(...rot);
  m.castShadow = shadow; m.receiveShadow = true; m.renderOrder = order; if (noGhost) m.userData.noGhost = true;
  if (outline) { const o = new THREE.Mesh(geo, outlineMat); o.userData.outline = true; o.raycast = () => {}; m.add(o); }
  if (part) marcar(m, part, sub, ctrl);
  parent.add(m); return m;
}
/** Zona invisible que se puede tocar (el vidrio delgado es difícil de acertar). */
export function collider(geo, parent, pos, part, { sub = null, ctrl = null } = {}) {
  const m = new THREE.Mesh(geo, colliderMat); m.position.set(...pos); marcar(m, part, sub, ctrl); parent.add(m); return m;
}
export const box = (w, h, d, r = 0.35) => new RoundedBoxGeometry(w, h, d, 3, r);
/** Cilindro entre dos puntos (varillas, patas, tubos rectos). */
export function segment(a, b, r, mat, parent, opts = {}) {
  const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A);
  const m = mk(new THREE.CylinderGeometry(r, r, d.length(), opts.seg || 14), mat, parent, { ...opts, pos: A.clone().add(B).multiplyScalar(0.5).toArray() });
  m.quaternion.setFromUnitVectors(Y, d.normalize()); return m;
}
/** Tubo curvo por puntos (vidrio doblado, mangueras). Guarda la curva para mover partículas por dentro. */
export function tube(pts, r, mat, parent, opts = {}) {
  const curve = new THREE.CatmullRomCurve3(pts.map(p => new V3(...p)), false, 'centripetal');
  const m = mk(new THREE.TubeGeometry(curve, opts.tseg || 90, r, 10, false), mat, parent, opts); m.userData.curve = curve; return m;
}
/** Superficie de revolución con el perfil dado como pares [radio, altura]. */
export const torno = (puntos, lados = 44) => new THREE.LatheGeometry(puntos.map(p => new V2(...p)), lados);
/** Sólido de revolución a partir de una función radio(y). */
export function lathe(fnR, y0, y1, n = 18) {
  const pts = [new V2(0, y0)];
  for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n; pts.push(new V2(Math.max(0.03, fnR(y)), y)); }
  pts.push(new V2(0, y1)); return new THREE.LatheGeometry(pts, 36);
}
/** Líquido entre dos alturas de un recipiente; solo se reconstruye si cambia. */
export function liquid(parent, pos, fnR, mat, order = 1) {
  const L = { a: -1, b: -1, mesh: mk(new THREE.BufferGeometry(), mat, parent, { pos, outline: false, shadow: false, order, noGhost: true }) };
  L.mesh.visible = false;
  L.set = (a, b) => {
    if (Math.abs(a - L.a) < 0.01 && Math.abs(b - L.b) < 0.01) return;
    L.a = a; L.b = b; L.mesh.visible = b - a > 0.02;
    if (L.mesh.visible) { L.mesh.geometry.dispose(); L.mesh.geometry = lathe(fnR, a, b); }
  };
  return L;
}

/* ====================== Piezas del montaje ====================== */
export const parts = {};
export function newPart(key) {
  const g = new THREE.Group(); g.userData.key = key; scene.add(g);
  parts[key] = { group: g, anchors: [], placed: true }; return g;
}
/** Punto al que apunta la etiqueta de una pieza. */
export function anchor(key, name, pos) {
  const a = new THREE.Object3D(); a.position.set(...pos); a.userData = { name };
  parts[key].group.add(a); parts[key].anchors.push(a); return a;
}
/** Las piezas se dibujan en coordenadas de la mesa; al terminar, el origen del grupo pasa a su sitio (home). */
export function finalize(key, home) {
  const g = parts[key].group, h = new V3(...home);
  g.children.forEach(c => c.position.sub(h)); g.position.copy(h);
}

/* ====================== Partículas ====================== */
export function pool(n, geo, mat, order = 5) {
  return Array.from({ length: n }, () => {
    const m = new THREE.Mesh(geo, mat); m.visible = false; m.renderOrder = order; scene.add(m); return { m, on: false };
  });
}
export function spawn(lista, datos) {
  const p = lista.find(p => !p.on); if (!p) return null;
  p.on = true; p.m.visible = true; p.m.scale.setScalar(1); return Object.assign(p, datos);
}
export const kill = p => { p.on = false; p.m.visible = false; };
const emit = {};
/** Llama a fn «rate» veces por segundo, sin depender de los cuadros por segundo. */
export function every(key, rate, dt, fn) {
  emit[key] = (emit[key] || 0) + rate * dt;
  while (emit[key] >= 1) { emit[key] -= 1; fn(); }
}
