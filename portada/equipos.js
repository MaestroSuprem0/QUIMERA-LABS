// Equipos 3D de los universos. Por ahora, una esfera de prueba.
import * as THREE from 'three';

export function crearEquipo(id, acento) {
  const grupo = new THREE.Group();
  grupo.add(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.MeshStandardMaterial({ color: acento, roughness: 0.35 })));
  return { grupo, medida: { x: 2.4, y: 2.4 }, animar() {} };
}
