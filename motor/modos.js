// Motor de QUIMERA LABS, parte 2: los modos Explorar, Ensamblar y Operar, el panel y la cámara.
// Un equipo dibuja sus piezas con piezas.js y termina llamando a iniciar(EQUIPO, operar).
//
// EQUIPO  { partes, orden, ensamble, home, scatter, pistas, lift?, vistas, textos, tocar?, falta?, alCambiarArmado?, cuadro? }
//   partes[k]   nombre, tag?, corto, funcion, uso, error, dato, requiere[] (piezas previas) o sub (va dentro de otra pieza)
//   vistas      explorar, ensamblar, operar: { target:[x,y,z], zoom, theta?, phi? } o una función (ancho/alto) => vista
//   textos      explorar, montado, pistaOperar
//   tocar[k]    { texto(), accion() } para preparar una pieza suelta en Ensamblar; falta[k]() avisa si aún no se puede colocar
//   alCambiarArmado(armado) al armar o desarmar todo; cuadro(dt) en cada cuadro, sea cual sea el modo
// operar { entrar(), salir(), tocar(control), actualizar(dt) }
import { THREE, $, V2, V3, VIEW, reduceMotion, clamp01, stage, renderer, scene, camera, controls, accentColor, colliderMat, pickables, parts } from './piezas.js';

let EQUIPO, MODES, mode = null, selected = null, hovered = null, labelsOn = true, drag = null;
const nombreCorto = k => EQUIPO.partes[k].tag || EQUIPO.partes[k].nombre;
const keyOf = o => EQUIPO.partes[o.userData.sub] ? o.userData.sub : o.userData.part;
const hostOf = k => EQUIPO.partes[k]?.sub || k;
const anclaDe = k => parts[hostOf(k)].anchors.find(a => a.userData.name === k);

/* ====================== Panel y avisos ====================== */
const panel = $('#panel'), toastEl = $('#toast'), overlay = $('#overlay');
/** Cambia el contenido del panel sin que el teclado pierda el botón en el que estaba. */
export function pintarPanel(html) {
  const antes = panel.contains(document.activeElement) ? [...panel.querySelectorAll('button')].indexOf(document.activeElement) : -1;
  panel.innerHTML = html;
  if (antes >= 0) panel.querySelectorAll('button')[antes]?.focus({ preventScroll: true });
}
/** Asigna un clic a cada elemento del panel que cumpla el selector. */
export const alPulsar = (sel, fn) => panel.querySelectorAll(sel).forEach(b => { b.onclick = () => fn(b); });
/** Botones de opción única. El valor elegido llega en dataset[attr]. */
export const seg = (nombre, opciones, actual, attr, bloqueado = false) => `<div class="seg" role="group" aria-label="${nombre}">${opciones.map((t, i) =>
  `<button data-${attr}="${i}" aria-pressed="${actual === i}" ${bloqueado ? 'disabled' : ''}>${t}</button>`).join('')}</div>`;
export const setTxt = (id, s) => { const el = document.getElementById(id); if (el && el.textContent !== s) el.textContent = s; };
export const setMeter = (id, v) => { const el = document.getElementById(id); if (el) el.style.width = (clamp01(v) * 100).toFixed(1) + '%'; };
export const fmt = (x, d = 1) => x.toFixed(d).replace('.', ',');
let toastTimer;
export function toast(msg, kind = '') {
  toastEl.textContent = msg; toastEl.className = 'toast ' + kind; toastEl.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { toastEl.hidden = true; }, 3600);
}

/* ====================== Cámara ====================== */
const esfericas = () => new THREE.Spherical().setFromVector3(new V3().subVectors(camera.position, controls.target));
let tween = null;
export function flyTo({ target, zoom = camera.zoom, theta = null, phi = null }, dur = 900) {
  const s = esfericas();
  let th = theta ?? s.theta; while (th - s.theta > Math.PI) th -= 2 * Math.PI; while (th - s.theta < -Math.PI) th += 2 * Math.PI;
  tween = { t: 0, dur: reduceMotion ? 1 : dur, from: { target: controls.target.clone(), zoom: camera.zoom, theta: s.theta, phi: s.phi },
    to: { target: target ? new V3(...target) : controls.target.clone(), zoom, theta: th, phi: phi ?? s.phi } };
}
function stepTween(dt) {
  if (!tween) return;
  tween.t = Math.min(1, tween.t + dt * 1000 / tween.dur);
  const k = 1 - Math.pow(1 - tween.t, 3), f = tween.from, t = tween.to;
  controls.target.lerpVectors(f.target, t.target, k); camera.zoom = f.zoom + (t.zoom - f.zoom) * k; camera.updateProjectionMatrix();
  camera.position.copy(controls.target).add(new V3().setFromSpherical(new THREE.Spherical(300, f.phi + (t.phi - f.phi) * k, f.theta + (t.theta - f.theta) * k)));
  if (tween.t >= 1) tween = null;
}
function vistaDe(nombre) { const v = EQUIPO.vistas[nombre]; return typeof v === 'function' ? v(stage.clientWidth / stage.clientHeight) : v; }
function focusPart(key) {
  if (EQUIPO.partes[key].sub) return flyTo({ target: anclaDe(key).getWorldPosition(new V3()).toArray(), zoom: Math.max(3.4, vistaDe('explorar').zoom * 1.9) });
  const b = new THREE.Box3().setFromObject(parts[key].group), c = b.getCenter(new V3()), size = b.getSize(new V3());
  flyTo({ target: c.toArray(), zoom: Math.min(6, Math.max(1.1, VIEW / (Math.max(size.y, Math.max(size.x, size.z) * 0.9) * 1.4))) });
}

/* ====================== Tocar piezas ====================== */
const raycaster = new THREE.Raycaster(), ndc = new V2();
function pick(ev, list = pickables) {
  const r = renderer.domElement.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1); raycaster.setFromCamera(ndc, camera);
  return raycaster.intersectObjects(list, false)[0] || null;
}
function setHighlight(key, on, strength = 0.22) {
  if (!key || !EQUIPO.partes[key]) return;
  const isSub = !!EQUIPO.partes[key].sub;
  parts[hostOf(key)].group.traverse(o => {
    if (!o.isMesh || o.userData.outline || o.userData.noGhost || (isSub && o.userData.sub !== key)) return;
    if (o.material.isMeshToonMaterial) o.material.emissive.copy(accentColor).multiplyScalar(on ? strength : 0);
    else if (o.material.uniforms?.hi) o.material.uniforms.hi.value = on ? strength * 2.2 : 0;
  });
}

/* ====================== Explorar ====================== */
const hotspots = [];
function crearEtiquetas() {
  for (const key of EQUIPO.orden) {
    const dot = document.createElement('button'); dot.className = 'dot'; dot.setAttribute('aria-label', EQUIPO.partes[key].nombre);
    const tag = document.createElement('span'); tag.className = 'tag'; tag.textContent = nombreCorto(key);
    for (const el of [dot, tag]) { el.addEventListener('click', () => select(key)); overlay.appendChild(el); }
    hotspots.push({ key, a: anclaDe(key), dot, tag, sx: 0, sy: 0, ty: 0, tw: 0 });
  }
}
function select(key) {
  if (mode !== MODES.explorar) return;
  if (selected) setHighlight(selected, false);
  selected = key; setHighlight(key, true); const p = EQUIPO.partes[key];
  $('#popTitle').textContent = p.nombre; $('#popText').textContent = p.corto; $('#popup').hidden = false; renderExplorePanel();
}
function deselect() {
  if (selected) setHighlight(selected, false);
  selected = null; $('#popup').hidden = true; $('#leader').setAttribute('d', '');
  if (mode === MODES.explorar) renderExplorePanel();
}
$('#popClose').onclick = deselect; $('#popZoom').onclick = () => selected && focusPart(selected);
function renderExplorePanel() {
  const chips = EQUIPO.orden.map(k => `<button class="chip" data-k="${k}" aria-pressed="${k === selected}">${nombreCorto(k)}</button>`).join('');
  const p = EQUIPO.partes[selected];
  pintarPanel(!p ? `<div class="block"><h4>Modo explorar</h4><h2>Conoce cada pieza</h2></div>
      <p class="lead">${EQUIPO.textos.explorar}</p>
      <div class="block"><h4>Piezas del montaje · ${EQUIPO.orden.length}</h4><div class="chips">${chips}</div></div>`
    : `<div class="block"><h4>Pieza seleccionada</h4><h2>${p.nombre}</h2></div><div class="spec">${p.dato}</div>
      <div class="block"><h4>Para qué sirve</h4><p>${p.funcion}</p></div><div class="block"><h4>Cómo se usa</h4><p>${p.uso}</p></div>
      <div class="block err"><h4>Error común</h4><p>${p.error}</p></div><div class="block"><h4>Otras piezas</h4><div class="chips">${chips}</div></div>`);
  alPulsar('.chip', b => { select(b.dataset.k); focusPart(b.dataset.k); });
}
const tmp = new V3();
function ubicarEtiquetas() {
  const r = stage.getBoundingClientRect(), W = r.width;
  for (const h of hotspots) {
    h.a.getWorldPosition(tmp).project(camera);
    h.sx = (tmp.x * 0.5 + 0.5) * W; h.sy = (-tmp.y * 0.5 + 0.5) * r.height;
    h.vis = !(tmp.z > 1 || h.sx < -40 || h.sx > W + 40 || h.sy < -20 || h.sy > r.height + 20);
    if (!h.tw && h.vis && labelsOn) h.tw = h.tag.offsetWidth;
    h.side = h.sx < W * 0.5 ? 'left' : 'right';
  }
  // Etiquetas hacia afuera del montaje, apiladas por altura sin solaparse y sin salirse del lienzo
  for (const side of ['left', 'right']) {
    let last = -1e9;
    for (const h of hotspots.filter(h => h.side === side && h.vis).sort((a, b) => a.sy - b.sy)) { h.ty = Math.max(h.sy, last + 30); last = h.ty; }
  }
  let ties = '';
  for (const h of hotspots) {
    const L = h.side === 'left';
    h.dot.style.display = h.tag.style.display = h.vis ? '' : 'none'; if (!h.vis) continue;
    const gx = L ? Math.max(h.sx - 30, (h.tw || 120) + 10) : Math.min(h.sx + 30, W - (h.tw || 120) - 10);
    h.dot.style.transform = `translate(${h.sx - 9}px,${h.sy - 9}px)`;
    h.tag.style.transform = `translate(${gx}px,${h.ty}px) translate(${L ? '-100%' : '0'},-50%)`;
    h.dot.classList.toggle('sel', h.key === selected); h.tag.classList.toggle('sel', h.key === selected);
    ties += `M${h.sx + (L ? -9 : 9)} ${h.sy} L${gx + (L ? 2 : -2)} ${h.ty}`;
  }
  $('#ties').setAttribute('d', ties);
  if (selected) {
    const h = hotspots.find(h => h.key === selected), pr = $('#popup').getBoundingClientRect(), sx = pr.left - r.left + 28, sy = pr.bottom - r.top;
    $('#leader').setAttribute('d', `M${sx} ${sy} L${sx} ${sy + 24} L${h.sx} ${h.sy}`);
  }
}

/* ====================== Ensamblar ====================== */
const ghosts = {}, SNAP = {}, FLOOR = {}, anims = [], TINTA = new THREE.Color(0x15212c);
const depsOk = k => EQUIPO.partes[k].requiere.every(d => parts[d].placed);
function crearSiluetas() {
  for (const k of EQUIPO.ensamble) {
    const b = new THREE.Box3().setFromObject(parts[k].group), size = b.getSize(new V3());
    FLOOR[k] = b.min.y; SNAP[k] = Math.max(6, Math.max(size.x, size.z) * 0.28);
    const mat = new THREE.MeshBasicMaterial({ color: TINTA, transparent: true, opacity: 0.2, depthWrite: false }), gh = parts[k].group.clone(true);
    gh.traverse(o => {
      if (o.isLine) o.visible = false;
      if (!o.isMesh) return;
      if (o.userData.viva) o.geometry = o.geometry.clone();                    // la pieza cambia de forma; su silueta no
      o.material = (o.userData.outline || o.userData.noGhost || o.material === colliderMat) ? colliderMat : mat; o.castShadow = false; o.raycast = () => {};
    });
    gh.userData.mat = mat; gh.visible = false; scene.add(gh); ghosts[k] = gh;
  }
}
function scatterAll() {
  anims.length = 0;
  for (const k of EQUIPO.ensamble) {
    const [dx, dz] = EQUIPO.scatter[k], h = EQUIPO.home[k], g = parts[k].group;
    parts[k].placed = false; g.position.set(h[0] + dx, h[1] - FLOOR[k], h[2] + dz); parts[k].rest = g.position.clone();
  }
  EQUIPO.alCambiarArmado?.(false);
}
function assembleAll() {
  anims.length = 0;
  for (const k of EQUIPO.ensamble) { parts[k].group.position.set(...EQUIPO.home[k]); parts[k].placed = true; }
  EQUIPO.alCambiarArmado?.(true);
}
/** Redibuja los pasos de Ensamblar (por ejemplo, después de preparar una pieza). */
export function renderAssemblePanel() {
  const lista = EQUIPO.ensamble, n = lista.length, done = lista.filter(k => parts[k].placed).length, listo = done === n;
  const items = lista.map((k, i) => {
    const st = parts[k].placed ? 'done' : depsOk(k) ? 'next' : 'locked', accion = parts[k].placed ? '' : EQUIPO.tocar?.[k]?.texto();
    return `<li class="${st}"><span class="st">${parts[k].placed ? '✓' : i + 1}</span><div><b>${nombreCorto(k)}</b>
      <small>${parts[k].placed ? 'Colocada.' : st === 'next' ? EQUIPO.pistas[k] : 'Antes: ' + EQUIPO.partes[k].requiere.map(nombreCorto).join(', ')}</small>
      ${accion ? `<button class="btn" data-tocar="${k}">${accion}</button>` : ''}</div></li>`;
  }).join('');
  pintarPanel(`<div class="block"><h4>Modo ensamblar · ${done}/${n}</h4><h2>${listo ? 'Montaje completo' : 'Arma el montaje'}</h2></div>
    <div class="progress" aria-hidden="true"><i style="width:${done / n * 100}%"></i></div>
    <p class="lead">${listo ? EQUIPO.textos.montado : 'Arrastra cada pieza hasta su silueta. Si la sueltas en otro sitio, vuelve a su lugar.'}</p>
    <ol class="steps">${items}</ol><button class="btn" id="reAsm">Desarmar de nuevo</button>
    ${listo ? '<button class="btn primary" id="goOp">Ir a Operar</button>' : ''}`);
  alPulsar('#reAsm', () => { scatterAll(); renderAssemblePanel(); });
  alPulsar('#goOp', () => setMode('operar'));
  alPulsar('[data-tocar]', b => EQUIPO.tocar[b.dataset.tocar].accion());
}
const dragPlane = new THREE.Plane(new V3(0, 1, 0), 0), hitP = new V3();
const carryY = k => EQUIPO.home[k][1] + (EQUIPO.lift?.[k] ?? 3);
const looseList = () => pickables.filter(m => { let g = m; while (g && !g.userData.key) g = g.parent; return g && !parts[g.userData.key].placed; });
const nearHome = k => { const g = parts[k].group, h = EQUIPO.home[k]; return Math.hypot(g.position.x - h[0], g.position.z - h[2]) < SNAP[k]; };
function startDrag(ev) {
  const hit = pick(ev, looseList()); if (!hit) return false;
  let g = hit.object; while (!g.userData.key) g = g.parent;
  const k = g.userData.key; if (anims.some(a => a.g === g)) return false;          // todavía va camino a su sitio
  dragPlane.constant = -carryY(k); drag = { k, movida: false };
  setHighlight(k, true, 0.18); renderer.domElement.style.cursor = 'grabbing'; return true;
}
function moveDrag(ev) {
  if (!drag.movida && Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) <= 5) return;   // un toque no la mueve
  drag.movida = true;
  pick(ev, []); if (!raycaster.ray.intersectPlane(dragPlane, hitP)) return;
  parts[drag.k].group.position.set(hitP.x, carryY(drag.k), hitP.z);
  drag.inside = nearHome(drag.k); ghosts[drag.k].userData.mat.color.copy(drag.inside ? accentColor : TINTA);
}
function endDrag() {
  const { k, movida } = drag, g = parts[k].group, volver = () => animateTo(g, parts[k].rest.clone());
  setHighlight(k, false); drag = null; renderer.domElement.style.cursor = ''; ghosts[k].userData.mat.color.copy(TINTA);
  if (!movida) { EQUIPO.tocar?.[k]?.accion(); return; }
  if (!nearHome(k)) { toast(`Ese no es su sitio. ${EQUIPO.pistas[k]}`, 'warn'); return volver(); }
  if (!depsOk(k)) { toast(`Aún no: primero coloca ${EQUIPO.partes[k].requiere.filter(r => !parts[r].placed).map(r => nombreCorto(r).toLowerCase()).join(' y ')}.`, 'warn'); return volver(); }
  const aviso = EQUIPO.falta?.[k]?.(); if (aviso) { toast(aviso, 'warn'); return volver(); }
  animateTo(g, new V3(...EQUIPO.home[k]), () => {
    parts[k].placed = true; renderAssemblePanel();
    toast(EQUIPO.ensamble.every(x => parts[x].placed) ? 'Montaje completo. Bien hecho.' : nombreCorto(k) + ' en su sitio.', 'ok');
  });
}
function animateTo(g, pos, done) { anims.push({ g, p0: g.position.clone(), p1: pos, t: 0, done }); }
function stepAnims(dt) {
  for (let i = anims.length - 1; i >= 0; i--) {
    const a = anims[i]; a.t = Math.min(1, a.t + dt * (reduceMotion ? 100 : 2.4));
    a.g.position.lerpVectors(a.p0, a.p1, 1 - Math.pow(1 - a.t, 3)); if (a.t >= 1) { anims.splice(i, 1); a.done?.(); }
  }
}

/* ====================== Cambio de modo y eventos ====================== */
export function setMode(name) {
  if (mode === MODES[name]) return;
  mode?.exit(); mode = MODES[name];
  document.querySelectorAll('.modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === name));
  $('#hint').innerHTML = mode.hint; mode.enter(); flyTo(vistaDe(name));
}
let downAt = [0, 0];
function conectarEventos() {
  const lienzo = renderer.domElement;
  document.querySelectorAll('.modes button').forEach(b => { b.onclick = () => setMode(b.dataset.mode); });
  lienzo.addEventListener('pointerdown', ev => {
    downAt = [ev.clientX, ev.clientY];
    if (mode === MODES.ensamblar && ev.button === 0 && !drag && startDrag(ev)) { lienzo.setPointerCapture(ev.pointerId); ev.stopImmediatePropagation(); }
  }, { capture: true });
  lienzo.addEventListener('pointermove', ev => {
    if (drag) return moveDrag(ev);
    if (ev.buttons) return;
    if (mode === MODES.ensamblar) { lienzo.style.cursor = pick(ev, looseList()) ? 'grab' : ''; return; }
    const hit = pick(ev);
    if (mode === MODES.operar) { lienzo.style.cursor = hit?.object.userData.ctrl ? 'pointer' : ''; return; }
    const key = hit ? keyOf(hit.object) : null;
    if (key !== hovered) { if (hovered !== selected) setHighlight(hovered, false); hovered = key; if (hovered !== selected) setHighlight(hovered, true, 0.12); }
    lienzo.style.cursor = key ? 'pointer' : '';
  });
  lienzo.addEventListener('pointerup', ev => {
    if (drag) return endDrag();
    if (Math.hypot(ev.clientX - downAt[0], ev.clientY - downAt[1]) <= 5) mode.click?.(pick(ev));
  });
  lienzo.addEventListener('pointercancel', () => { if (drag) { drag.movida = true; endDrag(); } });
  lienzo.addEventListener('webglcontextlost', e => { e.preventDefault(); toast('El navegador reinició el 3D. Recarga si no vuelve solo.', 'warn'); });
  $('#tRotL').onclick = () => flyTo({ theta: esfericas().theta - Math.PI / 4 }, 600);
  $('#tRotR').onclick = () => flyTo({ theta: esfericas().theta + Math.PI / 4 }, 600);
  $('#tIn').onclick = () => flyTo({ zoom: Math.min(controls.maxZoom, camera.zoom * 1.35) }, 350);
  $('#tOut').onclick = () => flyTo({ zoom: Math.max(controls.minZoom, camera.zoom / 1.35) }, 350);
  $('#tHome').onclick = () => flyTo(vistaDe(Object.keys(MODES).find(k => MODES[k] === mode)));
  $('#tLabels').onclick = e => { labelsOn = !labelsOn; e.currentTarget.setAttribute('aria-pressed', labelsOn); stage.classList.toggle('labels-off', !labelsOn); };
}
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
  renderer.setSize(w, h, false);
  Object.assign(camera, { left: -VIEW * w / h / 2, right: VIEW * w / h / 2, top: VIEW / 2, bottom: -VIEW / 2 }); camera.updateProjectionMatrix();
}

/** Pone en marcha el equipo cuando sus piezas ya están dibujadas. */
export function iniciar(equipo, operar) {
  EQUIPO = equipo;
  MODES = {
    explorar: {
      hint: 'Arrastra para girar · rueda para zoom<br>toca un punto para ver la pieza',
      enter() { assembleAll(); overlay.hidden = false; renderExplorePanel(); },
      exit() { deselect(); setHighlight(hovered, false); hovered = null; overlay.hidden = true; },
      click(hit) { if (hit) select(keyOf(hit.object)); else deselect(); },
      update: ubicarEtiquetas,
    },
    ensamblar: {
      hint: 'Cámara fija en este modo<br>arrastra cada pieza a su silueta',
      enter() { scatterAll(); controls.enabled = false; stage.classList.add('locked'); renderAssemblePanel(); },
      exit() { drag = null; for (const k in ghosts) ghosts[k].visible = false; controls.enabled = true; stage.classList.remove('locked'); },
      update() {
        const t = performance.now() / 1000;
        for (const k in ghosts) {
          ghosts[k].visible = !parts[k].placed && depsOk(k);
          ghosts[k].userData.mat.opacity = (drag?.k === k && drag.inside) ? 0.5 : 0.2 + 0.1 * Math.sin(t * 3);
        }
      },
    },
    operar: {
      hint: EQUIPO.textos.pistaOperar,
      enter() { assembleAll(); operar.entrar(); },
      exit() { operar.salir(); },
      click(hit) { const c = hit?.object.userData.ctrl; if (c) operar.tocar(c); },
      update(dt) { operar.actualizar(dt); },
    },
  };
  crearEtiquetas(); crearSiluetas(); conectarEventos(); resize();
  new ResizeObserver(resize).observe(stage);
  document.fonts?.ready.then(() => hotspots.forEach(h => { h.tw = 0; }));
  const v = vistaDe('explorar');
  controls.target.set(...v.target); camera.zoom = v.zoom; camera.updateProjectionMatrix();
  camera.position.copy(controls.target).add(new V3().setFromSpherical(new THREE.Spherical(300, v.phi, v.theta)));
  setMode('explorar'); $('#loading').remove();
  const clock = new THREE.Clock();
  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);
    stepTween(dt); stepAnims(dt); controls.update(); EQUIPO.cuadro?.(dt); mode.update(dt); renderer.render(scene, camera);
  });
}
