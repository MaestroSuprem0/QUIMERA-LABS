// Un solo sistema de partículas que cambia de comportamiento: gotas que caen, vapor que sube o burbujas.
// La posición se calcula en la tarjeta gráfica a partir del tiempo, así no cuesta procesador.
import * as THREE from 'three';

const MODOS = ['gotas', 'vapor', 'burbujas'];

export function crearParticulas(cantidad, pixeles) {
  const geometria = new THREE.BufferGeometry();
  geometria.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cantidad * 3), 3));
  geometria.setAttribute('semilla', new THREE.BufferAttribute(Float32Array.from({ length: cantidad * 4 }, Math.random), 4));
  const u = {
    tiempo: { value: 0 }, de: { value: 0 }, a: { value: 0 }, mezcla: { value: 1 }, medida: { value: new THREE.Vector2(1, 1) },
    pixeles: { value: pixeles }, color: { value: new THREE.Color() }, visible: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: `
      attribute vec4 semilla;
      uniform float tiempo, de, a, mezcla, pixeles; uniform vec2 medida;
      varying float vVida;
      // Devuelve posición (xy), tamaño (z) y avance de vida (w).
      vec4 comportamiento(float modo) {
        vec4 s = semilla;
        if (modo < 0.5) {            // gotas: caen acelerando
          float f = fract(s.y + tiempo * (0.10 + 0.10 * s.z));
          return vec4((s.x - 0.5) * medida.x, (0.55 - 1.1 * pow(f, 1.5)) * medida.y, 14.0 + 18.0 * s.w, f);
        } else if (modo < 1.5) {     // vapor: sube, se abre y ondula
          float f = fract(s.y + tiempo * (0.045 + 0.04 * s.z));
          return vec4((s.x - 0.5) * medida.x * 0.95 + sin(tiempo * 0.6 + s.w * 6.28) * 50.0 * (0.3 + f), (-0.55 + 1.1 * f) * medida.y, 70.0 + 130.0 * f * s.w + 50.0 * s.z, f);
        }                            // burbujas: suben con un vaivén corto
        float f = fract(s.y + tiempo * (0.06 + 0.08 * s.z));
        return vec4((s.x - 0.5) * medida.x + sin(tiempo * 2.2 + s.w * 6.28) * 9.0, (-0.55 + 1.1 * f) * medida.y, 12.0 + 34.0 * s.w * s.w, f);
      }
      void main() {
        vec4 p = mix(comportamiento(de), comportamiento(a), smoothstep(0.0, 1.0, mezcla));
        vVida = p.w;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p.xy, 0.0, 1.0);
        gl_PointSize = p.z * pixeles;
      }`,
    fragmentShader: `
      uniform float de, a, mezcla, visible; uniform vec3 color; varying float vVida;
      float forma(float modo, vec2 p) {
        float r = length(p);
        if (modo < 0.5) {
          float u = clamp((p.y + 0.95) / 1.2, 0.0, 1.0);
          float w = p.y > 0.25 ? sqrt(max(0.0, 0.384 - (p.y - 0.25) * (p.y - 0.25))) : 0.62 * pow(u, 0.9);
          return smoothstep(w, w - 0.12, abs(p.x)) * step(0.001, w) * 0.42;
        }
        if (modo < 1.5) return (exp(-3.5 * r * r) - 0.03) * step(r, 1.0) * 0.75 * sin(3.1416 * vVida);
        float brillo = smoothstep(0.24, 0.1, length(p - vec2(-0.35, -0.38)));
        return smoothstep(0.97, 0.88, r) * (0.14 + 0.6 * smoothstep(0.6, 0.92, r)) + brillo * 0.6;
      }
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float f = mix(forma(de, p), forma(a, p), smoothstep(0.0, 1.0, mezcla));
        float blanco = mix(step(0.5, de) * step(de, 1.5), step(0.5, a) * step(a, 1.5), mezcla);   // el vapor es blanco
        gl_FragColor = vec4(mix(color, vec3(1.0), blanco), clamp(f, 0.0, 1.0) * visible);
        #include <colorspace_fragment>
      }`,
  });
  const puntos = new THREE.Points(geometria, material);
  puntos.frustumCulled = false; puntos.renderOrder = -5;
  const meta = new THREE.Color();

  return {
    puntos,
    cambiar(particula, color, alInstante) {
      if (u.mezcla.value >= 0.5) u.de.value = u.a.value;
      u.a.value = MODOS.indexOf(particula); u.mezcla.value = alInstante ? 1 : 0;
      meta.set(color); if (alInstante) u.color.value.copy(meta);
    },
    actualizar(dt, ancho, alto, visible) {
      u.tiempo.value += dt;
      u.medida.value.set(ancho, alto);
      u.mezcla.value = Math.min(1, u.mezcla.value + dt / 0.8);
      u.color.value.lerp(meta, 1 - Math.exp(-5 * dt));
      u.visible.value += ((visible ? 1 : 0) - u.visible.value) * (1 - Math.exp(-5 * dt));
      puntos.visible = u.visible.value > 0.01;
    },
  };
}
