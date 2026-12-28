# QUIMERA LABS

Equipos de laboratorio de química en 3D interactivo, parte del **Proyecto QUIMERA** (Química, Innovación, Modelado, Experimentación, Recursos, Aprendizaje).

Desarrollado por **Isai Severiano Felix Sopla** · ACS UNMSM Student Chapter.

El objetivo es que el estudiante conozca el equipo, sepa armarlo y lo haya operado antes de pisar el laboratorio real.

**Sitio:** https://maestrosuprem0.github.io/QUIMERA-LABS/

## Equipos

| # | Equipo | Qué se practica |
|---|---|---|
| 01 | [Titulación ácido-base](https://maestrosuprem0.github.io/QUIMERA-LABS/titulacion/) | Lectura del menisco, viraje de la fenolftaleína con pH calculado, cálculo de la concentración |
| 02 | [Destilación por arrastre de vapor](https://maestrosuprem0.github.io/QUIMERA-LABS/arrastre-vapor/) | Orden agua-calor, ley de Dalton, efecto de la altitud, decantación de aceites que flotan o se hunden |
| 03 | [Extracción Soxhlet](https://maestrosuprem0.github.io/QUIMERA-LABS/soxhlet/) | Ciclos del sifón, errores de montaje, porcentaje de grasa por gravimetría |
| 04 | [Filtración por gravedad](https://maestrosuprem0.github.io/QUIMERA-LABS/filtracion/) | Doblado del papel, vertido con varilla sin rebasar el papel, enjuague y lavado del sólido |

Cada equipo tiene tres modos:

1. **Explorar:** girar el modelo y tocar cada pieza para ver su función, su uso y su error común.
2. **Ensamblar:** armar el equipo con la cámara fija; una pieza mal colocada vuelve a su sitio.
3. **Operar:** usar llaves, perillas e interruptores y ver qué pasa.

## Estructura

```
index.html              portada
portada/                escena 3D, historia, video, universos y estilos de la portada
assets/                 logo, Carbonito (.glb), video del recorrido e imágenes
titulacion/index.html   Equipo 01
arrastre-vapor/index.html  Equipo 02
soxhlet/index.html      Equipo 03
filtracion/index.html   Equipo 04
motor/                  lo común a los equipos nuevos (desde el 04): escena, piezas, modos y estilos
```

Los equipos 01 a 03 son un solo archivo HTML cada uno. Desde el 04, cada equipo escribe solo lo suyo (textos, piezas y modo Operar) y toma el resto de `motor/`. Los modelos 3D se generan con código (Three.js), sin archivos de modelo externos; el único modelo externo es Carbonito, la mascota de la portada.

Para agregar un equipo: una carpeta con su `index.html` (el de `filtracion/` sirve de ejemplo), un objeto en el arreglo de `portada/universos.js`, su modelo en `portada/equipos.js` y su imagen en `assets/` para cuando no hay 3D. Para probarla en tu computadora: `python -m http.server 8000`.

## Tecnología y límites

- [Three.js](https://threejs.org/) 0.160, cargado desde jsDelivr: **necesita conexión a internet**.
- Funciona mejor en computadora; en celular, el modo Ensamblar es incómodo.
- La química de cada modo Operar está explicada en el propio panel. Los tiempos y caudales están simplificados para que una práctica dure minutos.

## Publicación

GitHub Pages, desde la rama `main`, carpeta raíz.
