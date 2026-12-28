// Equipos 3D de los universos. La geometría y los materiales son una copia de los simuladores
// (titulacion/, arrastre-vapor/, soxhlet/ y filtracion/), sin su lógica: cambiar algo aquí no los afecta.
// Para agregar un equipo: una función que use el taller y una entrada en CONSTRUCTORES.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V2 = THREE.Vector2, V3 = THREE.Vector3;
const Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
const PI = Math.PI;
const acotar = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));

/* ===== Materiales del estilo ilustrado: sombreado toon de 3 tonos, contorno y vidrio dibujado ===== */
const tonos = new THREE.DataTexture(new Uint8Array([80, 165, 255]), 3, 1, THREE.RedFormat);
tonos.minFilter = tonos.magFilter = THREE.NearestFilter; tonos.needsUpdate = true;
export const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: tonos, ...extra });
export const liquido = (color, opacity = 0.82) => toon(color, { transparent: true, opacity, side: THREE.DoubleSide });
const plano = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: opacity === 1 });
const TINTA = new THREE.Color(0x15212C);
const vidrio = new THREE.ShaderMaterial({
  uniforms: { tint: { value: new THREE.Color(0xBFE2EC) }, ink: { value: TINTA } },
  transparent: true, depthWrite: false, side: THREE.DoubleSide,
  vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
  fragmentShader: `uniform vec3 tint; uniform vec3 ink; varying vec3 vN;
    void main(){ vec3 n = normalize(vN); float f = 1.0 - abs(n.z); float rim = smoothstep(0.66, 0.97, f);
      float band = gl_FrontFacing ? smoothstep(0.22,0.28,n.x) * (1.0 - smoothstep(0.40,0.46,n.x)) : 0.0;
      gl_FragColor = vec4(mix(tint, ink, rim*0.9) + band*0.55, 0.10 + rim*0.82 + band*0.35); }`,
});
const M = {
  hierro: toon(0x2C3A48), acero: toon(0xBAC4CC), pinza: toon(0x34495E), mordaza: toon(0xC94A3E), perilla: toon(0x1C2630),
  goma: toon(0xA4473A), corcho: toon(0xB08850), malla: toon(0x9AA5AD), claro: toon(0xF1F4F6), azul: toon(0x2E5B9A), rojo: toon(0xC0392B),
  hojas: [toon(0x4E8F3A), toon(0x6BAA4A), toon(0x3E7A30)],
};

/* ===== Taller: herramientas para construir piezas dentro de un equipo ===== */
export function taller() {
  const contorno = new THREE.ShaderMaterial({
    uniforms: { c: { value: TINTA }, t: { value: 0.11 } }, side: THREE.BackSide,
    vertexShader: 'uniform float t; void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position + normal * t, 1.0); }',
    fragmentShader: 'uniform vec3 c; void main(){ gl_FragColor = vec4(c, 1.0); }',
  });
  const grupo = new THREE.Group();   // la escena lo ubica y escala
  const eje = new THREE.Group();     // gira sobre su centro
  grupo.add(eje);
  const partes = [];

  function pieza(pos = [0, 0, 0]) { const g = new THREE.Group(); g.position.set(...pos); eje.add(g); partes.push(g); return g; }
  function mk(geo, mat, padre, { pos = [0, 0, 0], rot = [0, 0, 0], linea = true, orden = 0 } = {}) {
    const m = new THREE.Mesh(geo, mat); m.position.set(...pos); m.rotation.set(...rot); m.renderOrder = orden;
    if (linea) m.add(new THREE.Mesh(geo, contorno));
    padre.add(m); return m;
  }
  const deVidrio = (geo, padre, pos = [0, 0, 0]) => mk(geo, vidrio, padre, { pos, linea: false, orden: 3 });
  const deLiquido = (geo, mat, padre, pos = [0, 0, 0], orden = 1) => mk(geo, mat, padre, { pos, linea: false, orden });
  function varilla(a, b, r, mat, padre, opciones = {}) {
    const A = new V3(...a), B = new V3(...b), d = B.clone().sub(A);
    const m = mk(new THREE.CylinderGeometry(r, r, d.length(), 14), mat, padre, { ...opciones, pos: A.add(B).multiplyScalar(0.5).toArray() });
    m.quaternion.setFromUnitVectors(Y, d.normalize()); return m;
  }
  const tuboVidrio = (a, b, r, padre) => varilla(a, b, r, vidrio, padre, { linea: false, orden: 3 });
  function tubo(puntos, r, padre, tramos = 90) {
    const curva = new THREE.CatmullRomCurve3(puntos.map(p => new V3(...p)), false, 'centripetal');
    deVidrio(new THREE.TubeGeometry(curva, tramos, r, 10, false), padre); return curva;
  }
  function pinzaRecta(padre, [rx, ry, rz], [tx, ty, tz], r, haciaDonde) {
    mk(caja(2.6, 2.6, 2.6, 0.4), M.pinza, padre, { pos: [rx, ry, rz] });
    mk(new THREE.CylinderGeometry(0.7, 0.7, 0.7, 14), M.perilla, padre, { pos: [rx + 2, ry, rz], rot: [0, 0, PI / 2] });
    mk(caja(0.9, 0.9, Math.abs(tz - rz) - r, 0.2), M.pinza, padre, { pos: [tx, ty, (rz + tz - r) / 2] });
    const m = mk(new THREE.TorusGeometry(r + 0.35, 0.3, 8, 26, PI * 1.5), M.mordaza, padre, { pos: [tx, ty, tz] });
    m.quaternion.setFromUnitVectors(Z, haciaDonde.clone().normalize()); m.rotateZ(-PI * 0.25);
  }
  function pinzaDiagonal(padre, varillaEn, objetivo, r) {
    const R = new V3(...varillaEn), d = new V3(...objetivo).sub(R); d.y = 0; const L = d.length(); d.normalize();
    const ang = Math.atan2(d.x, d.z), largo = L - r;
    mk(caja(2.6, 2.6, 2.6, 0.4), M.pinza, padre, { pos: varillaEn, rot: [0, ang, 0] });
    mk(new THREE.CylinderGeometry(0.7, 0.7, 0.7, 14), M.perilla, padre, { pos: [R.x + d.z * 2, R.y, R.z - d.x * 2], rot: [0, ang, PI / 2] });
    mk(caja(0.9, 0.9, largo, 0.2), M.pinza, padre, { pos: R.clone().addScaledVector(d, largo / 2).toArray(), rot: [0, ang, 0] });
    mk(new THREE.TorusGeometry(r + 0.35, 0.3, 8, 26, PI * 1.5), M.mordaza, padre, { pos: objetivo, rot: [PI / 2, 0, Math.atan2(d.z, d.x) - 1.75 * PI] });
  }
  return { grupo, eje, partes, contorno, pieza, mk, deVidrio, deLiquido, varilla, tuboVidrio, tubo, pinzaRecta, pinzaDiagonal };
}

const caja = (w, h, d, r = 0.35) => new RoundedBoxGeometry(w, h, d, 3, r);
export const torno = (puntos, lados = 40) => new THREE.LatheGeometry(puntos.map(p => new V2(...p)), lados);
// Líquido entre dos alturas de un recipiente cuyo radio depende de la altura
export function relleno(radio, y0, y1, n = 18) {
  const p = [[0, y0]];
  for (let i = 0; i <= n; i++) { const y = y0 + (y1 - y0) * i / n; p.push([Math.max(0.03, radio(y)), y]); }
  p.push([0, y1]); return torno(p, 36);
}
const esfera = (R, margen) => y => Math.sqrt(Math.max(0, R * R - (y - R) * (y - R))) - margen;
function balon(R, cuello, boca) {
  const p = [], yJ = R + Math.sqrt(R * R - cuello * cuello), tope = Math.asin((yJ - R) / R);
  for (let i = 0; i <= 24; i++) { const a = -PI / 2 + (tope + PI / 2) * i / 24; p.push([Math.max(0.001, R * Math.cos(a)), R + R * Math.sin(a)]); }
  p.push([cuello, boca], [cuello + 0.25, boca + 0.1], [cuello + 0.25, boca + 0.5], [cuello, boca + 0.55]); return torno(p, 44);
}
const cilindroDesdeAbajo = (r, lados = 24) => new THREE.CylinderGeometry(r, r, 1, lados).translate(0, 0.5, 0);   // crece hacia arriba con scale.y
const nuevaGota = (t, padre, color, r = 0.55) => { const m = t.deLiquido(new THREE.SphereGeometry(r, 12, 10), toon(color), padre, [0, 0, 0], 2); m.visible = false; return m; };

/* ===== Equipo 01: titulación ácido-base ===== */
function titulacion(t) {
  const { mk, pieza, deVidrio, deLiquido } = t;
  { const g = pieza([0, 0, -2]);                                  // soporte universal
    mk(caja(24, 1.6, 34, 0.5), M.hierro, g, { pos: [0, 0.8, 0] });
    mk(new THREE.CylinderGeometry(0.7, 0.7, 88, 20), M.acero, g, { pos: [0, 45.6, -13] });
    mk(new THREE.SphereGeometry(0.8, 16, 10), M.acero, g, { pos: [0, 89.6, -13] }); }
  { const g = pieza([0, 1.6, 1]);                                 // agitador magnético
    mk(caja(18, 6.5, 20, 0.9), toon(0xE6EBEE), g, { pos: [0, 3.25, 0] });
    mk(caja(15, 0.6, 15, 0.25), toon(0xF8F8F3), g, { pos: [0, 6.75, -1] });
    mk(caja(14, 3.2, 0.6, 0.25), toon(0x2B3540), g, { pos: [0, 3, 10], linea: false });
    mk(new THREE.CylinderGeometry(1.15, 1.25, 1.4, 20), M.perilla, g, { pos: [-3.5, 3, 10.8], rot: [PI / 2, 0, 0] });
    mk(new THREE.CylinderGeometry(1, 1.1, 1.2, 20), toon(0x56606A), g, { pos: [3.5, 3, 10.8], rot: [PI / 2, 0, 0] });
    mk(new THREE.SphereGeometry(0.35, 12, 8), plano(0x35d07f), g, { pos: [0, 3, 10.4], linea: false }); }
  { const g = pieza([0, 68, -7.5]);                               // pinza para bureta
    mk(caja(3, 3, 3, 0.4), M.pinza, g, { pos: [0, 0, -7.5] });
    mk(new THREE.CylinderGeometry(0.35, 0.35, 2.4, 10), M.acero, g, { pos: [2.4, 0, -7.5], rot: [0, 0, PI / 2] });
    mk(new THREE.CylinderGeometry(0.75, 0.75, 0.8, 16), M.perilla, g, { pos: [3.8, 0, -7.5], rot: [0, 0, PI / 2] });
    mk(caja(1.1, 1.1, 14, 0.25), M.pinza, g, { pos: [0, 0, 0] });
    mk(caja(4.6, 1.1, 1.1, 0.25), M.pinza, g, { pos: [0, 0, 7] });
    const m = new THREE.TorusGeometry(1, 0.32, 10, 24, PI * 1.25);
    mk(m, M.mordaza, g, { pos: [-1.6, 0, 7.5], rot: [PI / 2, 0, -PI * 0.62] });
    mk(m, M.mordaza, g, { pos: [1.6, 0, 7.5], rot: [PI / 2, 0, PI * 1.62] }); }
  const NIVEL = 4.2, pared = y => (y < 0.9 ? 4.1 : 4.15 - 2.6 * (y - 0.9) / 9.1) - 0.17;
  const matMuestra = liquido(0xEAF4F7);
  { const g = pieza([0, 8.7, 0]);                                 // matraz Erlenmeyer
    deLiquido(relleno(pared, 0.12, NIVEL, 16), matMuestra, g);
    deVidrio(torno([[0, 0], [3.95, 0], [4.25, 0.35], [4.3, 0.9], [1.6, 10], [1.45, 10.6], [1.45, 13.1], [1.72, 13.25], [1.72, 13.55], [1.45, 13.6]], 48), g); }
  const barra = pieza([0, 9.05, 0]);                              // barra magnética
  mk(new THREE.CapsuleGeometry(0.33, 1.9, 4, 12), toon(0xFAFAF7), barra, { rot: [0, 0, PI / 2], orden: 2 });
  const bureta = pieza([0, 20.6, 0]);
  { const titulante = liquido(0xB7DCEB, 0.85);
    const col = deLiquido(cilindroDesdeAbajo(0.5, 20), titulante, bureta, [0, 6, 0]); col.scale.y = 40;
    deLiquido(new THREE.CylinderGeometry(0.22, 0.06, 2.4, 12), titulante, bureta, [0, 1.5, 0]);
    deVidrio(torno([[0.07, 0], [0.12, 0.25], [0.28, 2.6], [0.34, 3], [0.34, 5], [0.45, 5.3], [0.62, 6], [0.62, 56], [0.82, 57], [0.86, 57.5], [0.74, 57.6]], 32), bureta);
    mk(new THREE.CylinderGeometry(0.64, 0.64, 46, 24, 1, true, PI / 4 - 0.85, 1.7), new THREE.MeshBasicMaterial({ map: escalaBureta(), transparent: true, depthWrite: false, side: THREE.DoubleSide }), bureta, { pos: [0, 31, 0], linea: false, orden: 4 });
    mk(new THREE.CylinderGeometry(0.42, 0.42, 2.8, 18), M.claro, bureta, { pos: [0.2, 4, 0], rot: [0, 0, PI / 2] });
    mk(caja(0.4, 2.2, 0.75, 0.15), M.azul, bureta, { pos: [1.75, 4, 0] }); }
  const gota = nuevaGota(t, bureta, 0xE8458B, 0.42);
  const INCOLORO = new THREE.Color(0xEAF4F7), ROSA = new THREE.Color(0xF062A0);

  return {
    centro: [0, 45, -2], medida: { x: 44, y: 93 }, vaiven: 0.7,
    animar(s) {
      barra.rotation.y = s * 9;
      // Una gota cada 1,3 s: se forma en la punta y cae al matraz
      const f = (s % 1.3) / 1.3, cae = acotar((f - 0.45) / 0.4);
      gota.visible = f < 0.85; gota.position.y = -0.2 - 7.6 * cae * cae; gota.scale.setScalar(Math.min(1, f / 0.4));
      // La muestra vira a rosa, se queda así un momento y vuelve a empezar
      const c = s % 18; matMuestra.color.lerpColors(INCOLORO, ROSA, c < 15 ? acotar((c - 3) / 8) : 1 - (c - 15) / 3);
    },
  };
}
// Escala simplificada: a este tamaño se ven las rayas, no los números
function escalaBureta() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#15212C';
  for (let i = 0; i <= 50; i++) g.fillRect(0, Math.min(1021, i / 50 * 1023), i % 5 ? 18 : 40, 3);
  const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = 4; return x;
}

/* ===== Equipo 02: destilación por arrastre de vapor (sin bomba, mangueras ni embudo) ===== */
function arrastreVapor(t) {
  const { mk, pieza, deVidrio, deLiquido, varilla, tuboVidrio, tubo, pinzaRecta } = t;
  const A = new V3(-5, 30, 0), B = new V3(27, 14, 0), dC = B.clone().sub(A), LC = dC.length(); dC.normalize();
  const nC = new V3(-dC.y, dC.x, 0), enC = k => A.clone().addScaledVector(dC, LC * k);   // eje del refrigerante
  const agua = liquido(0xA9D6E6, 0.78);

  { const g = pieza();                                            // soportes y pinzas
    for (const x of [-12, 11]) mk(caja(14, 1.2, 20, 0.4), M.hierro, g, { pos: [x, 0.6, -5] });
    varilla([-12, 1.2, -11], [-12, 50, -11], 0.6, M.acero, g); varilla([11, 1.2, -11], [11, 40, -11], 0.6, M.acero, g);
    pinzaRecta(g, [-12, 17.4, -11], [-12, 17.4, 0], 1.35, Y); pinzaRecta(g, [11, 22, -11], [11, 22, 0], 0.6, dC);
    mk(new THREE.TorusGeometry(2.8, 0.45, 10, 28), M.corcho, g, { pos: [-12, 1.65, 0], rot: [PI / 2, 0, 0] }); }
  { const g = pieza();                                            // trípode y tela metálica
    mk(new THREE.TorusGeometry(6, 0.35, 8, 36), M.hierro, g, { pos: [-32, 17, 0], rot: [PI / 2, 0, 0] });
    for (const a of [PI / 2, PI * 7 / 6, PI * 11 / 6]) varilla([-32 + 6 * Math.cos(a), 17, 6 * Math.sin(a)], [-32 + 8 * Math.cos(a), 0, 8 * Math.sin(a)], 0.35, M.hierro, g);
    mk(caja(13, 0.25, 13, 0.1), M.malla, g, { pos: [-32, 17.4, 0] }); }
  const llama = new THREE.Group();
  { const g = pieza();                                            // mechero Bunsen
    mk(new THREE.CylinderGeometry(2.4, 2.8, 1.2, 24), M.hierro, g, { pos: [-32, 0.6, 0] });
    mk(new THREE.CylinderGeometry(0.65, 0.65, 10, 16), M.acero, g, { pos: [-32, 6.2, 0] });
    mk(new THREE.CylinderGeometry(0.9, 0.9, 1.3, 16), M.perilla, g, { pos: [-32, 3, 0] });
    llama.position.set(-32, 11.2, 0); g.add(llama);
    deLiquido(new THREE.ConeGeometry(0.95, 5.4, 18).translate(0, 2.7, 0), plano(0x6E9BFF, 0.55), llama, [0, 0, 0], 6);
    deLiquido(new THREE.ConeGeometry(0.5, 2.2, 18).translate(0, 1.1, 0), plano(0x2F5BFF, 0.85), llama, [0, 0, 0], 7); }
  { const g = pieza();                                            // balón generador de vapor
    deLiquido(relleno(esfera(5.8, 0.15), 0.15, 6.4), agua, g, [-32, 17.6, 0]);
    deVidrio(balon(5.8, 1.3, 17), g, [-32, 17.6, 0]);
    mk(new THREE.CylinderGeometry(1.55, 1.2, 2.4, 20), M.goma, g, { pos: [-32, 35, 0] });
    tuboVidrio([-32.6, 19.2, 0], [-32.6, 52, 0], 0.3, g); }
  { const g = pieza();                                            // balón con la muestra
    deVidrio(balon(6.2, 1.35, 18), g, [-12, 1.6, 0]);
    mk(new THREE.CylinderGeometry(1.6, 1.25, 2.4, 20), M.goma, g, { pos: [-12, 20.1, 0] });
    mk(new THREE.CylinderGeometry(5.4, 5.4, 0.22, 36), M.malla, g, { pos: [-12, 5.2, 0], orden: 2 });
    [[-1.8, 6.4, 1.2], [1.6, 6.6, -1.4], [0.2, 7.4, 2.4], [-2.4, 7.8, -1.6], [2.6, 8.2, 1], [-0.6, 9, -0.4], [1.2, 9.8, 1.6], [-1.6, 10.2, 0.9], [0.4, 10.8, -1.8], [2.2, 6.2, 2.6], [-3, 6.6, 0.2]]
      .forEach(([x, y, z], i) => mk(new THREE.SphereGeometry(1, 10, 8), M.hojas[i % 3], g, { pos: [-12 + x, y, z], rot: [i * 0.7, i * 1.3, i * 0.4], orden: 2 }).scale.set(1.4, 0.55, 0.9)); }
  let conduccion;
  { const g = pieza();                                            // tubo de conducción
    conduccion = tubo([[-31.4, 32, 0], [-31.4, 40.4, 0], [-30.4, 41.6, 0], [-14.2, 41.6, 0], [-12.6, 40.4, 0], [-12.6, 3.6, 0]], 0.3, g, 140); }
  const recorrido = new THREE.CurvePath();
  { const g = pieza();                                            // refrigerante Liebig, cabeza y alargadera
    const cabeza = tubo([[-11.4, 19.2, 0], [-11.4, 26, 0], [-10.8, 28.8, 0], [-9, 30.6, 0], [-6.8, 30.9, 0], A.toArray()], 0.55, g);
    tuboVidrio(A.toArray(), B.toArray(), 0.55, g);
    tubo([B.toArray(), [28.8, 13.1, 0], [30, 11.6, 0], [30.3, 9.5, 0], [30.3, 7.6, 0]], 0.55, g);
    recorrido.add(cabeza); recorrido.add(new THREE.LineCurve3(A.clone(), enC(0.6)));
    const Lj = LC * 0.76;
    deVidrio(torno([[0.6, 0], [1.75, 1.2], [1.75, Lj - 1.2], [0.6, Lj]]), g, enC(0.12).toArray()).quaternion.setFromUnitVectors(Y, dC);
    const camisa = deLiquido(cilindroDesdeAbajo(1.5), toon(0x8CC8DE, { transparent: true, opacity: 0.55 }), g, enC(0.88).toArray(), 2);
    camisa.quaternion.setFromUnitVectors(Y, dC.clone().negate()); camisa.scale.y = Lj - 1.2;
    for (const k of [0.17, 0.83]) { const p = enC(k); tuboVidrio(p.clone().addScaledVector(nC, 1.5).toArray(), p.clone().addScaledVector(nC, 3.6).toArray(), 0.35, g); }
    tuboVidrio([-11.4, 26, 0], [-11.4, 44, 0], 0.4, g);
    mk(new THREE.CylinderGeometry(0.75, 0.6, 1.3, 16), M.goma, g, { pos: [-11.4, 32, 0] });
    const mercurio = mk(cilindroDesdeAbajo(0.14, 8), M.rojo, g, { pos: [-11.4, 27.3, 0], linea: false, orden: 4 }); mercurio.scale.y = 12; }
  const receptor = pieza([30.3, 0, 0]);                           // vaso receptor: agua y capa de aceite esencial
  deLiquido(relleno(() => 3.4, 0.15, 3.6), liquido(0xD6E9EE, 0.85), receptor);
  deLiquido(relleno(() => 3.4, 3.6, 4.5), liquido(0xE0A93B, 0.95), receptor, [0, 0, 0], 2);
  deVidrio(torno(PERFIL_VASO), receptor);
  const gota = nuevaGota(t, receptor, 0xBFE0EA, 0.5);
  const puffs = Array.from({ length: 9 }, () => deLiquido(new THREE.SphereGeometry(1, 12, 8), plano(0xffffff, 0.8), t.eje, [0, 0, 0], 5));

  return {
    centro: [-3, 26, 0], medida: { x: 75, y: 54 }, vaiven: 0.5, receptor,
    animar(s) {
      llama.scale.set(1 + 0.08 * Math.sin(s * 23), 1 + 0.12 * Math.sin(s * 17) + 0.06 * Math.sin(s * 31), 1);
      // El vapor recorre el tubo de conducción y luego la cabeza hasta condensar
      puffs.forEach((p, i) => {
        const f = (s * 0.17 + i / puffs.length) % 1, primero = f < 0.6;
        (primero ? conduccion : recorrido).getPointAt(primero ? f / 0.6 : (f - 0.6) / 0.4, p.position);
        p.scale.setScalar((primero ? 0.55 : 0.85) * Math.min(1, 6 * f, 6 * (1 - f)));
        p.visible = receptor.visible;
      });
      const f = (s % 1.1) / 1.1; gota.visible = f < 0.7; gota.position.y = 7.4 - 2.9 * (f / 0.7) ** 2; gota.scale.setScalar(Math.min(1, f / 0.2));
    },
  };
}
/** Perfil del vaso receptor; la historia usa el mismo vaso. */
export const PERFIL_VASO = [[0, 0], [3.6, 0], [3.6, 9], [3.95, 9.3]];

/* ===== Equipo 03: extracción Soxhlet (sin bomba ni mangueras) ===== */
function soxhlet(t) {
  const { mk, pieza, deVidrio, deLiquido, varilla, tuboVidrio, tubo, pinzaDiagonal } = t;
  const FONDO = 18.7, CURVA = 27.4;                               // fondo de la cámara y altura a la que dispara el sifón
  { const g = pieza();                                            // soporte y pinzas
    mk(caja(22, 1.2, 22, 0.4), M.hierro, g, { pos: [4, 0.6, -3] });
    varilla([8, 1.2, -8], [8, 64, -8], 0.6, M.acero, g);
    pinzaDiagonal(g, [8, 14.9, -8], [0, 14.9, 0], 1.25); pinzaDiagonal(g, [8, 44, -8], [0, 44, 0], 2.25); }
  { const g = pieza();                                            // manta calefactora
    mk(new THREE.CylinderGeometry(6.6, 6.2, 7.5, 36), toon(0x3A4652), g, { pos: [0, 4.95, 0] });
    mk(new THREE.TorusGeometry(5.9, 0.6, 10, 36), toon(0x56636F), g, { pos: [0, 8.7, 0], rot: [PI / 2, 0, 0] });
    mk(new THREE.CircleGeometry(5.4, 36), plano(0xB5502B), g, { pos: [0, 8.72, 0], rot: [-PI / 2, 0, 0], linea: false });
    mk(caja(5.6, 3.2, 1, 0.3), toon(0x2B3540), g, { pos: [0, 4.6, 6.1] });
    mk(new THREE.CylinderGeometry(0.9, 1, 1, 20), M.perilla, g, { pos: [-1.2, 4.6, 6.9], rot: [PI / 2, 0, 0] });
    mk(new THREE.SphereGeometry(0.3, 10, 8), plano(0xff8a4c), g, { pos: [1.5, 4.6, 6.75], linea: false }); }
  const burbujas = [];
  { const g = pieza();                                            // balón con disolvente
    deLiquido(relleno(esfera(5, 0.15), 0.15, 4.9), liquido(0xF3E6A8), g, [0, 4.2, 0]);
    deVidrio(balon(5, 1.2, 11.4), g, [0, 4.2, 0]);
    for (const [x, z] of [[-1.1, 0.6], [0.9, 1], [0.2, -1.2], [1.5, -0.3]]) mk(new THREE.IcosahedronGeometry(0.34, 0), toon(0xD9D4CC), g, { pos: [x, 4.75, z], rot: [x, z, 0], orden: 2 });
    for (let i = 0; i < 6; i++) burbujas.push(deLiquido(new THREE.SphereGeometry(0.3, 8, 6), plano(0xffffff, 0.8), g, [0, 0, 0], 2)); }
  const matCamara = liquido(0xF0EDC8, 0.8);
  let camara, rama, sifon;
  { const g = pieza();                                            // extractor: cámara, brazo de vapor y sifón
    deVidrio(torno([[0.95, 14.6], [0.95, 17.4], [2.3, 18.5], [2.3, 31], [1.4, 32], [1.4, 33], [1.6, 33.2]], 44), g);
    tubo([[0.6, 15.6, 0], [2, 16.1, 0], [3.4, 17, 0], [3.5, 18.5, 0], [3.5, 29.6, 0], [3.1, 30.6, 0], [2.2, 31, 0]], 0.45, g);
    sifon = tubo([[-1.9, 18.75, 0], [-2.8, 18.9, 0], [-3.15, 19.6, 0], [-3.15, 26.8, 0], [-3.35, 27.6, 0], [-3.8, 27.85, 0], [-4.25, 27.6, 0], [-4.45, 26.8, 0], [-4.45, 17.6, 0], [-4, 16.4, 0], [-2.5, 15.9, 0], [-0.9, 15.6, 0]], 0.28, g, 160);
    camara = deLiquido(cilindroDesdeAbajo(2.12, 28), matCamara, g, [0, FONDO, 0]);
    rama = deLiquido(cilindroDesdeAbajo(0.17, 8), matCamara, g, [-3.15, 18.95, 0], 2); }
  { const g = pieza();                                            // cartucho con la muestra
    const papel = mk(cilindroDesdeAbajo(1.55, 28), toon(0xEFE4CC), g, { pos: [0, 18.8, 0], orden: 2 }); papel.scale.y = 7.4;
    mk(new THREE.CylinderGeometry(1.45, 1.3, 0.7, 24), toon(0xFAFAF7), g, { pos: [0, 26.3, 0], orden: 2 }); }
  { const g = pieza();                                            // refrigerante de bolas
    const p = []; for (let i = 0; i <= 120; i++) { const y = 32.6 + i * 22.6 / 120, enBolas = y > 35.5 && y < 51.5; p.push([enBolas ? 0.62 + 0.75 * Math.sin(PI * (((y - 35.5) / 3.2) % 1)) : 0.62, y]); }
    p.push([0.85, 55.3]); deVidrio(torno(p, 32), g);
    deVidrio(torno([[0.7, 35], [2.2, 36.2], [2.2, 50.8], [0.7, 52]]), g);
    const camisa = deLiquido(cilindroDesdeAbajo(2, 28), toon(0x8CC8DE, { transparent: true, opacity: 0.55 }), g, [0, 36.2, 0], 2); camisa.scale.y = 14.4;
    for (const y of [37, 50]) tuboVidrio([2.1, y, 0], [4.2, y + 0.4, 0], 0.32, g); }
  const gota = nuevaGota(t, t.partes[3], 0xF0EDC8, 0.34);
  const chorro = Array.from({ length: 7 }, () => nuevaGota(t, t.partes[3], 0xE9D77A, 0.24));

  return {
    centro: [2, 32, -2], medida: { x: 34, y: 66 }, vaiven: 0.6,
    animar(s) {
      // Ciclo de 9 s: la cámara se llena goteando y, al llegar a la curva, el sifón la vacía de golpe
      const c = s % 9, llena = c < 7;
      const nivel = llena ? 0.4 + (CURVA - FONDO - 0.4) * (c / 7) : (CURVA - FONDO) * (1 - (c - 7) / 2) + 0.4;
      camara.scale.y = nivel; rama.scale.y = llena ? Math.max(0.05, nivel - 0.2) : CURVA - 18.95;
      const f = (s % 0.8) / 0.8; gota.visible = llena; gota.position.set(0, 32.4 - 4.8 * f * f, 0);
      chorro.forEach((g, i) => { g.visible = !llena; if (!llena) sifon.getPointAt((c * 0.9 + i / 7) % 1, g.position); });
      burbujas.forEach((b, i) => { const k = (s * 0.9 + i / 6) % 1; b.position.set(Math.sin(i * 2.4) * 1.6 * (0.5 + k), 5 + 3.9 * k, Math.cos(i * 2.4) * 1.6); b.scale.setScalar(0.4 + k); });
    },
  };
}

/* ===== Equipo 04: filtración por gravedad (sin el vaso de la mezcla ni la piseta) ===== */
function filtracion(t) {
  const { mk, pieza, deVidrio, deLiquido, varilla, tuboVidrio } = t;
  const AZUL = 0x2487D0, PUNTA = 6.4, CUELLO = 13.8, APICE = 13.3, T30 = Math.tan(PI / 6);
  { const g = pieza();                                            // soporte y aro
    mk(caja(16, 1.2, 15, 0.4), M.hierro, g, { pos: [3.5, 0.6, -1.5] });
    varilla([9, 1.2, -6.5], [9, 32, -6.5], 0.5, M.acero, g);
    mk(caja(2, 2, 2, 0.35), M.pinza, g, { pos: [9, 17.6, -6.5], rot: [0, 2.2, 0] });
    mk(new THREE.CylinderGeometry(0.55, 0.55, 0.8, 14), M.perilla, g, { pos: [9.8, 17.6, -5.4], rot: [0, 2.2, PI / 2] });
    varilla([2.5, 17.6, -1.8], [9, 17.6, -6.5], 0.3, M.acero, g);
    mk(new THREE.TorusGeometry(2.95, 0.28, 10, 44), M.acero, g, { pos: [0, 17.6, 0], rot: [PI / 2, 0, 0] }); }
  const filtrado = liquido(AZUL, 0.78);
  let colector;
  { const g = pieza([2.93, 1.2, 0]);                              // vaso colector
    colector = deLiquido(cilindroDesdeAbajo(3.26, 40), filtrado, g, [0, 0.12, 0]);
    deVidrio(torno([[0, 0], [3.4, 0], [3.4, 9], [3.75, 9.3]]), g); }
  { const g = pieza();                                            // embudo, con el vástago lleno y el hilo que baja por la pared
    deLiquido(new THREE.CylinderGeometry(0.3, 0.3, CUELLO - PUNTA, 14), filtrado, g, [0, (CUELLO + PUNTA) / 2, 0]);
    deLiquido(new THREE.CylinderGeometry(0.14, 0.14, 3, 10), filtrado, g, [-0.35, PUNTA - 1.4, 0], 2);
    deVidrio(torno([[0.42, PUNTA], [0.42, CUELLO], [3.75, CUELLO + 5.77], [3.92, CUELLO + 5.85], [3.92, CUELLO + 6.1], [3.75, CUELLO + 6.15]], 48), g); }
  let mezcla;
  { const g = pieza([0, APICE, 0]), cono = (h, r = 0) => relleno(y => y * T30 - r, 0, h);   // papel con la arena y el líquido
    deLiquido(cono(2.6, 0.06), toon(0xD2AE74, { emissive: 0x4A3A20 }), g);
    mezcla = deLiquido(cono(1, 0.01), toon(AZUL, { transparent: true, opacity: 0.8, emissive: 0x0E3C66 }), g);
    deLiquido(torno([[0.01, 0], [3.12, 5.41]], 48), liquido(0xF3EAD3, 0.22), g, [0, 0, 0], 2);
    mk(new THREE.TorusGeometry(3.12, 0.05, 6, 48), M.perilla, g, { pos: [0, 5.41, 0], rot: [PI / 2, 0, 0], linea: false, orden: 2 }); }
  { const g = pieza(); tuboVidrio([1.1, 15.6, 0], [2.6, 33, 0], 0.28, g); }                 // varilla de vidrio
  const gota = nuevaGota(t, t.partes[4], AZUL, 0.42);

  return {
    centro: [3, 16, -1], medida: { x: 20, y: 37 }, vaiven: 0.6,
    animar(s) {
      // Cada 8 s llega una porción por la varilla; después el nivel baja mientras se llena el vaso
      const c = (s % 8) / 8, llega = c < 0.25, k = llega ? c / 0.25 : 1 - (c - 0.25) / 0.75;
      mezcla.scale.setScalar(3.4 + 1.2 * k);
      colector.scale.y = 3.6 + 0.5 * Math.sin(s * PI / 24);
      const f = (s % 0.5) / 0.5; gota.visible = llega; gota.position.set(1.75 - 0.5 * f, 23 - 5.5 * f, 0.3);
    },
  };
}

const CONSTRUCTORES = { titulacion, 'arrastre-vapor': arrastreVapor, soxhlet, filtracion };

/** Construye un equipo. Si el universo todavía no tiene modelo, muestra una esfera de su color. */
export function crearEquipo(id, acento) {
  const t = taller();
  const datos = CONSTRUCTORES[id]?.(t) ?? (t.mk(new THREE.SphereGeometry(1, 48, 32), toon(acento), t.pieza(), { linea: false }), { centro: [0, 0, 0], medida: { x: 2.4, y: 2.4 }, vaiven: 0, animar() {} });
  const { grupo, eje, partes, contorno } = t;
  // Se centra en su propio eje de giro
  const interior = new THREE.Group(); interior.add(...eje.children); eje.add(interior);
  interior.position.set(-datos.centro[0], -datos.centro[1], -datos.centro[2]);
  const alturas = partes.map(p => p.position.y);
  let tiempo = 0;

  return {
    grupo, medida: datos.medida, alturaCentro: datos.centro[1], receptor: datos.receptor,
    animar(dt) {
      tiempo += dt;
      eje.rotation.y = datos.vaiven * Math.sin(tiempo * 0.4);     // va y vuelve: así la varilla nunca tapa el vidrio
      contorno.uniforms.t.value = 1.1 / grupo.scale.x;            // contorno de un píxel, sea cual sea el tamaño
      datos.animar(tiempo);
    },
    /** Arma el equipo pieza por pieza: 0 vacío, 1 completo. */
    armar(k) {
      partes.forEach((p, i) => {
        if (p === datos.receptor) { p.visible = k >= 1; return; }   // en la historia, su lugar lo ocupa el vaso que llega
        const x = acotar((k * (partes.length + 1) - i) / 2), y = 1 - (1 - x) ** 3;
        p.visible = x > 0; p.position.y = alturas[i] + (1 - y) * datos.medida.y * 0.45; p.scale.setScalar(0.5 + 0.5 * y);
      });
    },
  };
}
