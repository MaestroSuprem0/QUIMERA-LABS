// Carbonito vivo: flota, mira al cursor, salta, camina a saltitos, da vueltas y suelta burbujas.
// No tiene esqueleto: todo es posición, rotación y escala del cuerpo entero.
import * as THREE from 'three';

const PISO = -0.482;                                            // altura de los pies en el modelo
const BOCA_TUBO = new THREE.Vector3(0.395, 0.257, 0.16);        // medida en el modelo, ya mirando a la cámara
const GIRO_MAX = THREE.MathUtils.degToRad(25);
const CABECEO_MAX = THREE.MathUtils.degToRad(10);
const DESCANSO = 4;                                             // segundos sin cursor antes de volver al frente
const GRAVEDAD = 5.2;                                           // unidades/s²; Carbonito mide 0,98
const BURBUJAS = 18;
const COLORES = [0x412BFD, 0xF8CD31, 0x1FA971, 0xFF7A1A];       // azul, amarillo, verde y naranja de la página

const limitar = (x, a, b) => Math.max(a, Math.min(b, x));
// Acercamiento suave que no depende de los cuadros por segundo.
const suavizar = (x, meta, rapidez, dt) => x + (meta - x) * (1 - Math.exp(-rapidez * dt));

export function crearCarbonito(modelo, reducido) {
  const raiz = new THREE.Group();     // la escena lo ubica y escala
  const cuerpo = new THREE.Group();   // se mueve; su origen son los pies
  modelo.rotation.y = -Math.PI / 2;   // el modelo mira hacia +X; así mira a la cámara
  modelo.position.y -= PISO;
  cuerpo.add(modelo);
  raiz.add(cuerpo);

  // El modelo trae una sombra pegada a los pies que saltaría con él. Se ocultan solo esos
  // píxeles (los azulados de la base) y se pone una sombra propia que se queda en el piso.
  let malla;
  modelo.traverse(o => { if (o.isMesh) malla = o; });
  malla.material.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying float vAltura;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvAltura = position.y;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vAltura;')
      .replace('#include <map_fragment>', '#include <map_fragment>\nif (vAltura < -0.974 && diffuseColor.b > diffuseColor.r) discard;');
  };
  const sombra = new THREE.Mesh(new THREE.PlaneGeometry(1.05, 0.85), new THREE.MeshBasicMaterial({ map: texturaSombra(), transparent: true, depthWrite: false }));
  sombra.rotation.x = -Math.PI / 2;
  sombra.position.set(-0.05, PISO, 0);
  sombra.renderOrder = -1;
  raiz.add(sombra);

  const burbujas = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 14, 10),
    new THREE.MeshStandardMaterial({ roughness: 0.15, transparent: true, opacity: 0.8 }), BURBUJAS);
  for (let i = 0; i < BURBUJAS; i++) burbujas.setColorAt(i, new THREE.Color(COLORES[i % COLORES.length]));
  burbujas.frustumCulled = false; burbujas.visible = false;
  const estado = Array.from({ length: BURBUJAS }, () => ({ vida: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: 0 }));
  const matriz = new THREE.Matrix4(), boca = new THREE.Vector3();
  raiz.add(burbujas);

  let tiempo = 0, ultimoMovimiento = -DESCANSO;
  let miraX = 0, miraY = 0;                        // hacia dónde está el cursor, de -1 a 1
  let giro = 0, cabeceo = 0;
  let frente = 0, frenteMeta = 0;                  // hacia dónde mira cuando nadie lo distrae
  let paso = 0, ladeo = 0;                         // saltito al caminar e inclinación del cuerpo
  let altura = 0, subida = 0, agachado = 0;        // salto
  let estirar = 0, vEstirar = 0;                   // resorte de aplastar y estirar
  let vuelta = 1, porSoltar = 0;                   // vuelta feliz y burbujas pendientes

  function saltar(fuerza = 1) {
    if (altura > 0 || agachado > 0) return;
    if (reducido) { subida = 0.5; altura = 1e-4; return; }
    agachado = 0.09;
    impulso = 1.15 * fuerza;
  }
  let impulso = 0;

  return {
    raiz, malla, saltar,
    /** nx, ny: posición del cursor respecto a Carbonito, de -1 a 1. */
    mirar(nx, ny) { miraX = limitar(nx, -1, 1); miraY = limitar(ny, -1, 1); ultimoMovimiento = tiempo; },
    /** Ángulo base: 0 mira al visitante; positivo, hacia la derecha de la pantalla. */
    orientar(angulo) { frenteMeta = angulo; },
    /** Saltito al caminar: altura en unidades del modelo y hacia dónde se inclina (-1 izquierda, 1 derecha). */
    caminar(alturaPaso, sentido) {
      if (paso > 0.03 && alturaPaso <= 0.03) vEstirar -= 1.6;     // se aplasta un poco al pisar
      paso = alturaPaso; ladeo = sentido;
    },
    feliz() {
      if (reducido) return saltar();
      if (vuelta < 1) return;
      saltar(1.25); vuelta = 0; porSoltar = BURBUJAS;
    },
    /** Falso cuando está quieto y no hace falta redibujar (solo pasa con movimiento reducido). */
    get activo() { return !reducido || altura > 0; },

    actualizar(dt) {
      tiempo += dt;

      // Salto: se agacha, sale con impulso y cae con la gravedad.
      if (agachado > 0 && (agachado -= dt) <= 0) { subida = impulso; altura = 1e-4; vEstirar += 2.6; }
      if (altura > 0) {
        subida -= GRAVEDAD * dt; altura += subida * dt;
        if (altura <= 0) { altura = 0; subida = 0; vEstirar -= 3; }
      }
      if (reducido) { cuerpo.position.y = PISO + altura; cuerpo.rotation.y = frenteMeta; sombra.material.opacity = 1; return; }

      vEstirar += (-620 * (estirar - (agachado > 0 ? -0.1 : 0)) - 26 * vEstirar) * dt;
      estirar = limitar(estirar + vEstirar * dt, -0.2, 0.2);
      const alto = 1 + estirar, anchoXZ = 1 / Math.sqrt(alto);   // conserva el volumen

      // Mirada
      const solo = tiempo - ultimoMovimiento > DESCANSO;
      const rapidez = solo ? 1.6 : 6;
      frente = suavizar(frente, frenteMeta, 7, dt);
      giro = suavizar(giro, solo ? 0 : miraX * GIRO_MAX, rapidez, dt);
      cabeceo = suavizar(cabeceo, solo ? 0 : miraY * CABECEO_MAX, rapidez, dt);
      if (vuelta < 1) vuelta = Math.min(1, vuelta + dt / 0.95);
      const v = vuelta < 0.5 ? 4 * vuelta ** 3 : 1 - (-2 * vuelta + 2) ** 3 / 2;

      // Flotar: ciclo de 3 s y un balanceo más lento
      const flote = 0.02 + 0.02 * Math.sin(tiempo * Math.PI * 2 / 3);
      const h = flote + altura + paso;
      cuerpo.position.y = PISO + h;
      cuerpo.rotation.set(cabeceo, frente + giro + v * Math.PI * 2, 0.02 * Math.sin(tiempo * Math.PI / 3) - 0.5 * paso * ladeo);
      cuerpo.scale.set(anchoXZ, alto, anchoXZ);
      sombra.scale.setScalar(1 - h * 1.3);
      sombra.material.opacity = 1 - h * 2.2;

      // Burbujas desde la boca del tubo, aunque Carbonito esté girando
      if (porSoltar > 0) {
        cuerpo.updateMatrix();
        boca.copy(BOCA_TUBO); boca.y -= PISO; boca.applyMatrix4(cuerpo.matrix);
        for (let n = Math.ceil(dt * 24); n-- && porSoltar > 0;) {
          const b = estado[--porSoltar];
          b.vida = 1; b.r = 0.012 + Math.random() * 0.024; b.p.copy(boca);
          b.v.set((Math.random() - 0.5) * 0.35, 0.3 + Math.random() * 0.3, (Math.random() - 0.5) * 0.35);
        }
      }
      burbujas.visible = false;
      estado.forEach((b, i) => {
        if (b.vida > 0) {
          b.vida -= dt / 1.7;
          b.v.x += Math.sin(tiempo * 7 + i) * 0.7 * dt; b.v.y += 0.12 * dt;
          b.p.addScaledVector(b.v, dt);
          burbujas.visible = true;
        }
        const r = b.vida > 0 ? b.r * Math.min(1, b.vida * 5) : 0;
        burbujas.setMatrixAt(i, matriz.makeScale(r, r, r).setPosition(b.p));
      });
      burbujas.instanceMatrix.needsUpdate = true;
    },
  };
}

function texturaSombra() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), d = g.createRadialGradient(64, 64, 6, 64, 64, 64);
  d.addColorStop(0, 'rgba(7,18,66,.46)'); d.addColorStop(0.55, 'rgba(7,18,66,.24)'); d.addColorStop(1, 'rgba(7,18,66,0)');
  g.fillStyle = d; g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
