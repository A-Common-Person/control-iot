import { CONFIG } from '../js/config.js';
import { getHealth } from '../js/api.js';

export function crearPanel({contexto, enviar, parar}) {
  const barra = document.getElementById('barra-modos');
  const espacio = document.getElementById('practica-integrada');
  const botones = [...barra.querySelectorAll('[data-modo]')];
  let modo = 'manual', marco = null, monitor = 'inactive', disponible = false, continuo = false;
  const notificar = (tipo, detalle) => {
    const hijo = marco?.contentWindow;
    if (hijo) hijo.dispatchEvent(new hijo.CustomEvent(tipo, {detail: detalle}));
  };

  function seleccionar(siguiente) {
    if (modo === siguiente) return;
    const anterior = marco;
    marco = null;
    anterior?.remove();
    modo = siguiente;
    document.querySelector('[aria-labelledby="h-demo"]').hidden = modo !== 'manual';
    parar();
    for (const boton of botones) boton.setAttribute('aria-pressed', String(boton.dataset.modo === modo));
    document.querySelector('[data-guia="manual"]').hidden = modo !== 'manual';
    document.getElementById('camara-canal').hidden = modo !== 'vision';
    document.getElementById('view-control').toggleAttribute('data-alternativo', modo !== 'manual');
    espacio.hidden = modo === 'manual';
    if (!espacio.hidden) {
      marco = document.createElement('iframe');
      marco.title = botones.find(b => b.dataset.modo === modo).textContent.trim();
      marco.allow = 'camera; microphone; accelerometer; gyroscope';
      marco.src = new URL('../practicas/' + modo + '/index.html', import.meta.url);
      espacio.replaceChildren(marco);
    }
  }
  // Cada documento recibe una conexión ligada a su ventana y a la unidad
  // seleccionada. Un callback de una pestaña anterior pierde acceso.
  window.conectarPractica = hijo => {
    const actual = marco, unidad = contexto().unidad, origen = modo;
    const vigente = () => actual && actual === marco && actual.contentWindow === hijo && contexto().unidad === unidad;
    if (!vigente()) throw Error('Abre la práctica desde Control.');
    return {
      unidad, apiBase: CONFIG.API_BASE_URL,
      get virtual() { return vigente() && contexto().virtual; },
      get token() { return vigente() ? contexto().token : null; },
      get codigos() { return vigente() ? new Set(contexto().codigos) : new Set(); },
      get disponible() { return vigente() && contexto().disponible; },
      get visionLista() { return vigente() && contexto().visionLista; },
      get monitor() { return vigente() ? monitor : 'inactive'; },
      salud: getHealth,
      ajustarAltura(px) { if (vigente() && Number.isFinite(px)) actual.style.height = Math.ceil(px) + 'px'; },
      async enviar(codigo) {
        const c = contexto();
        if (!vigente() || (document.hidden && codigo !== 9) || !c.disponible || !c.codigos.has(codigo))
          throw Error('La unidad no está disponible o el movimiento no está habilitado.');
        if (codigo !== 9 && c.ocupado) throw Error('Espera la confirmación de la orden anterior.');
        if (!await enviar(codigo, origen)) throw Error('No se confirmó la orden. Revisa el estado de Control.');
        return {codigo, unidad};
      },
    };
  };
  for (const boton of botones) boton.addEventListener('click', () => seleccionar(boton.dataset.modo));
  return {
    esActual(origen) { return modo === origen; },
    get alternativo() { return modo !== 'manual'; },
    pausarVision(mensaje) { if (modo === 'vision') notificar('control-parar', mensaje); },
    limpiar() { notificar('control-parar', 'Control detenido'); },
    reset() { seleccionar('manual'); },
    monitor(estado) { monitor = estado; notificar('control-estado'); },
    evento(evento) { notificar('control-evento', evento); },
    actualizar(visible, listo, canalContinuo) {
      barra.hidden = document.getElementById('modos-unidad').hidden = !visible;
      if (disponible !== listo || continuo !== canalContinuo) {
        continuo = canalContinuo;
        disponible = listo;
        if (!listo) notificar('control-parar', 'El control de la unidad dejó de estar disponible.');
        notificar('control-estado');
      }
    },
  };
}
