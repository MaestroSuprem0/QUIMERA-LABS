// Video "El viaje de Carbonito". Empieza solo y en silencio cuando se ve, y se detiene al salir de la pantalla.
// No usa Three.js, así funciona aunque el 3D falle. Sin JavaScript quedan los controles del navegador.
const $ = id => document.getElementById(id);
const seccion = $('viaje'), video = $('video-viaje'), pausa = $('pausa'), sonido = $('sonido');

const SALE_LOGO = 28.9;                         // segundo en que la ola azul ya cubrió la pantalla
// Con movimiento reducido o ahorro de datos no arranca ni se descarga hasta que lo pidan.
const discreto = matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData === true;
let detenido = discreto;                        // la persona no quiere que se reproduzca

video.controls = false;
seccion.classList.add('con-mandos');

function pintar() {
  const andando = !video.paused && !video.ended;
  pausa.classList.toggle('andando', andando);
  pausa.setAttribute('aria-label', andando ? 'Pausar video' : video.ended ? 'Ver video de nuevo' : 'Reproducir video');
  sonido.classList.toggle('suena', !video.muted);
  sonido.lastElementChild.textContent = video.muted ? 'Activar sonido' : 'Silenciar';
}
const reproducir = () => video.play().catch(() => {});   // si el navegador lo impide, queda el botón de reproducir

function alternar() {
  detenido = !video.paused && !video.ended;
  if (detenido) video.pause(); else reproducir();
}
pausa.addEventListener('click', alternar);
video.addEventListener('click', alternar);
sonido.addEventListener('click', () => { video.muted = !video.muted; });
for (const e of ['play', 'pause', 'ended', 'volumechange']) video.addEventListener(e, pintar);
video.addEventListener('timeupdate', () => seccion.classList.toggle('fin', video.currentTime >= SALE_LOGO));

// Se descarga un poco antes de llegar, solo si el visitante viene bajando hacia él.
if (!discreto) {
  const aviso = new IntersectionObserver(([e]) => {
    // bottom > 0: el botón de la entrada salta el video y lo deja justo encima de la pantalla; ahí no se descarga
    if (e.isIntersecting && e.boundingClientRect.bottom > 1) { aviso.disconnect(); if (video.preload === 'none') { video.preload = 'auto'; video.load(); } }
  }, { rootMargin: '0px 0px 60% 0px' });
  aviso.observe(seccion);
}
new IntersectionObserver(([e]) => {
  if (!e.isIntersecting) video.pause();
  else if (!detenido && !video.ended) reproducir();
}, { threshold: 0.5 }).observe(video);
pintar();
