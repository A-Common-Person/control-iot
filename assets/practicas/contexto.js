if (parent === window || typeof parent.conectarPractica !== 'function') {
  location.replace(new URL('../../index.html#control', import.meta.url));
  throw Error('Se requiere una unidad seleccionada en Control IoT.');
}
export const control = parent.conectarPractica(window);
document.querySelectorAll('[data-unidad]').forEach(el => el.textContent = control.unidad);
const tamano = new ResizeObserver(() => {
  control.ajustarAltura(document.body.getBoundingClientRect().height + 4);
});
tamano.observe(document.body);
export function observar(estado, evento) {
  const actualizar = () => estado(control.monitor === 'open' ? 'Conectado' : 'Sin conexión de monitoreo', control.monitor === 'open');
  window.addEventListener('control-estado', actualizar);
  window.addEventListener('control-evento', e => evento(e.detail));
  actualizar();
  return {start:actualizar};
}
