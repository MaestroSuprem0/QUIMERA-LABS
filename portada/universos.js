// Universos: un objeto por simulador. Para agregar uno nuevo basta con sumar un objeto a este arreglo.
// Este archivo no usa Three.js, así el carrusel funciona aunque el 3D falle.
export const universos = [
  {
    id: 'titulacion',                      // también es el nombre del equipo 3D en equipos.js
    nombre: 'Titulación ácido-base',
    ruta: 'titulacion/',
    aprendes: 'Lees el menisco, titulas hasta el viraje de la fenolftaleína y calculas la concentración de la muestra.',
    dificultad: 1,                         // 1 básica, 2 intermedia, 3 avanzada
    colores: { claro: '#FFF5EB', fondo: '#FFC48A', acento: '#FF7A1A', oscuro: '#9A3A00' },
    particula: 'gotas',                    // gotas, vapor o burbujas
    icono: '<path d="M12 3v11M9 3h6v9l-3 3-3-3zM8 21h8l-2.6-4h-2.8z"/>',
  },
  {
    id: 'arrastre-vapor',
    nombre: 'Destilación por arrastre de vapor',
    ruta: 'arrastre-vapor/',
    aprendes: 'Descubres por qué la mezcla destila bajo 100 °C y separas el aceite esencial en el embudo.',
    dificultad: 2,
    colores: { claro: '#EFFBF4', fondo: '#93DDB7', acento: '#1FA971', oscuro: '#0B5C3B' },
    particula: 'vapor',
    icono: '<circle cx="8" cy="16" r="5"/><path d="M8 11V6h4l8 7M5 3c1 1-1 2 0 3M17 18h5v3h-5z"/>',
  },
  {
    id: 'soxhlet',
    nombre: 'Extracción Soxhlet',
    ruta: 'soxhlet/',
    aprendes: 'Observas los ciclos del sifón y determinas el porcentaje de grasa de una semilla por gravimetría.',
    dificultad: 3,
    colores: { claro: '#FFFBE8', fondo: '#FBDD6A', acento: '#EDB200', oscuro: '#664A00' },
    particula: 'burbujas',
    icono: '<path d="M10 2h5v13h-5zM10 13H7V7H5v9h5M12.5 15v1"/><circle cx="12.5" cy="19" r="3"/>',
  },
  {
    id: 'filtracion',
    nombre: 'Filtración por gravedad',
    ruta: 'filtracion/',
    aprendes: 'Doblas el papel, viertes por la varilla y separas la arena de una disolución azul sin que el filtrado salga turbio.',
    dificultad: 1,
    colores: { claro: '#EFF8FF', fondo: '#9FD0F5', acento: '#1E88D6', oscuro: '#0B4A7D' },
    particula: 'gotas',
    icono: '<path d="M4 3h16l-6.5 8v5l-3 2v-7zM12 20v1"/>',
  },
];

const $ = id => document.getElementById(id);
const DIFICULTADES = ['', 'Básica', 'Intermedia', 'Avanzada'];
// Fondos de las otras secciones: la entrada usa el azul noche del logo y la historia, el azul claro de la ACS.
const FONDOS = { entrada: { pintura: getComputedStyle($('telon')).backgroundImage }, historia: { claro: '#FFFFFF', fondo: '#D3DEFF' } };

const dos = n => String(n).padStart(2, '0');
const total = universos.length;
const oyentes = [];

/** Universo elegido y sentido del último cambio (1 avanza, -1 retrocede). */
export const carrusel = { actual: 0, sentido: 1, enVista: false };
/** Avisa a la escena 3D cuando cambia el universo. */
export const alCambiar = f => oyentes.push(f);

$('tarjetas').innerHTML = universos.map((u, i) => `
  <article class="tarjeta" style="--acento:${u.colores.acento};--oscuro:${u.colores.oscuro}">
    <p class="numero">${dos(i + 1)}<span>/${dos(total)}</span></p>
    <h3>${u.nombre}</h3>
    <p>${u.aprendes}</p>
    <p class="dificultad"><span class="nivel" aria-hidden="true">${[1, 2, 3].map(n => `<i${n <= u.dificultad ? ' class="lleno"' : ''}></i>`).join('')}</span>Dificultad ${DIFICULTADES[u.dificultad].toLowerCase()}</p>
    <a class="boton" href="${u.ruta}">Abrir simulador</a>
  </article>`).join('');
$('puntos').innerHTML = universos.map(u => `
  <button type="button" aria-label="${u.nombre}" title="${u.nombre}" style="--oscuro:${u.colores.oscuro}"><svg viewBox="0 0 24 24" aria-hidden="true">${u.icono}</svg></button>`).join('');

// Imágenes fijas para cuando no hay 3D (el CSS las oculta si lo hay)
$('puesto-equipo').innerHTML = universos.map(u => `<img class="fija" src="assets/${u.id}.png" alt="" loading="lazy">`).join('');

const seccion = $('universos'), telon = $('telon');
const tarjetas = [...$('tarjetas').children], puntos = [...$('puntos').children], imagenes = [...$('puesto-equipo').children];

// El color nuevo se expande desde el centro, como un indicador al caer la gota.
let colorActual = FONDOS.entrada, zona = 'entrada';
const pintura = c => c.pintura ?? `radial-gradient(circle at 50% 42%,${c.claro},${c.fondo} 85%)`;
function extender(color) {
  if (color === colorActual) return;
  const onda = telon.firstElementChild;
  telon.style.background = pintura(colorActual); onda.style.background = pintura(color);
  colorActual = color;
  onda.classList.remove('avanza'); void onda.offsetWidth; onda.classList.add('avanza');
}

function pintar() {
  const { actual, sentido } = carrusel;
  tarjetas.forEach((t, i) => {
    t.classList.toggle('activa', i === actual);
    t.inert = i !== actual;
    t.style.setProperty('--lado', i === actual ? 0 : -sentido);   // las que salen se van hacia el lado contrario
  });
  puntos.forEach((p, i) => p.setAttribute('aria-current', i === actual));
  imagenes.forEach((m, i) => m.classList.toggle('activa', i === actual));
  extender(FONDOS[zona] ?? universos[actual].colores);
}

export function irA(indice, sentido = indice > carrusel.actual ? 1 : -1) {
  const nuevo = (indice + total) % total;
  if (nuevo === carrusel.actual) return;
  // La que entra parte del lado hacia el que se avanza, sin animar ese acomodo previo.
  const entra = tarjetas[nuevo];
  entra.style.transition = 'none'; entra.style.setProperty('--lado', sentido);
  void entra.offsetWidth; entra.style.transition = '';
  Object.assign(carrusel, { actual: nuevo, sentido });
  pintar();
  $('aviso-universo').textContent = `${universos[nuevo].nombre}, ${nuevo + 1} de ${total}`;
  oyentes.forEach(f => f(nuevo, sentido));
}
const mover = paso => irA(carrusel.actual + paso, paso);

$('anterior').addEventListener('click', () => mover(-1));
$('siguiente').addEventListener('click', () => mover(1));
puntos.forEach((p, i) => p.addEventListener('click', () => irA(i)));
addEventListener('keydown', e => {
  if (!carrusel.enVista || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey) return;
  if (e.key === 'ArrowLeft') mover(-1); else if (e.key === 'ArrowRight') mover(1);
});

// Deslizar el dedo: solo cuenta si el gesto es más horizontal que vertical.
let toque = null;
seccion.addEventListener('touchstart', e => { toque = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
seccion.addEventListener('touchend', e => {
  if (!toque) return;
  const dx = e.changedTouches[0].clientX - toque.clientX, dy = e.changedTouches[0].clientY - toque.clientY;
  if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4) mover(dx < 0 ? 1 : -1);
  toque = null;
}, { passive: true });

// El fondo toma el color de la sección que cruza una línea de la pantalla (en % desde arriba).
// Al bajar, la historia se aclara antes de que asome su texto, y el color del universo entra cuando
// el video ya la tapó.
const vigilar = (linea, ...ids) => {
  const vigia = new IntersectionObserver(cambios => {
    for (const { target, isIntersecting } of cambios) {
      if (isIntersecting) zona = target.id === 'viaje' ? 'universos' : target.id;
      if (target === seccion) carrusel.enVista = isIntersecting;
    }
    pintar();
  }, { rootMargin: `-${linea}% 0px -${100 - linea}% 0px` });
  for (const id of ids) vigia.observe($(id));
};
vigilar(65, 'entrada', 'historia');
vigilar(10, 'historia', 'viaje');
vigilar(50, 'universos');
pintar();
