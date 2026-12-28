# QUIMERA LABS — contexto para Claude Code

Simuladores educativos de química en 3D con Three.js.
Autor: Isai Severiano Felix Sopla · ACS UNMSM Student Chapter. Llámame SFS.

## Reglas
- No agregues dependencias nuevas sin preguntarme. Ya está aprobado Three.js 0.160 por importmap de jsDelivr, con sus addons (GLTFLoader, MeshoptDecoder, OrbitControls).
- No hagas push ni subas nada a internet. Trabaja en una rama local por paso.
- Antes de escribir código, dime qué archivos tocarás y tu plan, y espera mi OK.
- Cuando expliques código, da siempre el número de línea.
- Al terminar un paso, dime qué captura de pantalla debo tomar para comprobarlo.
- Explica simple y en español.
- No toques titulacion/, arrastre-vapor/ ni soxhlet/ salvo que te lo pida.

## Estructura
- index.html: la portada (la estamos rehaciendo).
- portada/: módulos JS y CSS de la portada.
- assets/carbonito_web.glb: la mascota 3D.
- titulacion/, arrastre-vapor/, soxhlet/: simuladores; cada uno es un HTML independiente.
- motor/: lo común a los equipos nuevos. piezas.js (escena, materiales, formas, partículas), modos.js (Explorar, Ensamblar, Operar; al inicio explica qué datos pide) y motor.css.
- filtracion/: Equipo 04, el primero que usa motor/. Los siguientes equipos se hacen igual.

## Carbonito (assets/carbonito_web.glb)
- Castor químico con bata (logo ACS), gafas moradas y tubo de ensayo.
- 189 000 triángulos, 1,57 MB. Usa EXT_meshopt_compression, KHR_mesh_quantization y texturas WebP.
- Cárgalo con GLTFLoader y loader.setMeshoptDecoder(MeshoptDecoder), importando MeshoptDecoder de 'three/addons/libs/meshopt_decoder.module.js'.
- Mira hacia +X: pon rotation.y = -Math.PI/2 para que mire a la cámara.
- Mide unas 0,98 unidades de alto y está centrado en el origen (los pies en y ≈ -0,49).
- No tiene esqueleto ni animaciones: todo movimiento es del cuerpo entero (posición, rotación y escala).

## Diseño
- Tres ideas combinadas: A) universos de color, uno por simulador; B) Carbonito vivo; C) historia con scroll "del átomo al laboratorio".
- Marca: logo metálico plata, azul y dorado (assets/logo.svg para fondos oscuros, assets/logo-claro.svg para claros) sobre azul noche #071748. Azul #412BFD y amarillo #F8CD31, tomados de acs.org.
- Colores por universo: titulación naranja #FF7A1A (su líquido sigue rosado, por la fenolftaleína), arrastre de vapor verde #1FA971, Soxhlet amarillo #EDB200, filtración azul #1E88D6.
- Fuentes de Google Fonts: Space Grotesk para títulos y Fredoka para textos amigables.
- Un solo canvas WebGL fijo detrás de las secciones HTML.
- Respeta prefers-reduced-motion y ten una versión sin WebGL.
- Prueba siempre con servidor local: python -m http.server 8000.
- Créditos visibles: "Desarrollado por Isai Severiano Felix Sopla · ACS UNMSM Student Chapter".
