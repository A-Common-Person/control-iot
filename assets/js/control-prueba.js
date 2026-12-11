import { crearGemelo } from '../gemelo/twin-sync.js';
import { getTestControl, sendControlOrder } from './api.js';
import { CONFIG } from './config.js';
import { friendlyMessage } from './errors.js';
import { createJoystick, DIRECCIONES } from './joystick.js';
import { renderToggle, setAction } from './ui.js';
import { crearPanel } from '../modos/panel.js';

const DETENER = 9;
const BOTONES = { velocidad: 12, sonido: 13, luz: 15 };
const NOMBRES = {
  1: 'Avanzar', 2: 'Retroceder', 3: 'Girar a la derecha', 4: 'Girar a la izquierda',
  5: 'Subir brazo', 6: 'Bajar brazo', 9: 'DETENER', 10: 'Diagonal izquierda', 11: 'Diagonal derecha',
  12: 'Velocidad', 13: 'Sonido', 15: 'Luz',
};

export function initTestControl({ onDemoState, onDemoStop, onManualBusy } = {}) {
  const status = document.getElementById('pulse-status');
  const stop = document.getElementById('btn-stop');
  const aux = [...document.querySelectorAll('#aux-controls [data-action]')];
  const joysticks = Object.entries(DIRECCIONES).map(([id, direcciones]) => {
    const root = document.getElementById(id);
    const joystick = createJoystick(root, { onChange: (direccion) => cambiarDireccion(id, direcciones[direccion]) });
    return { root, joystick, codigos: Object.values(direcciones) };
  });
  let unit = null;
  let visible = false;
  let link = null;
  let allowed = new Set();
  let timer;
  let selection = 0;
  let lastAction = 0;
  const pending = new Map();
  const estadosAux = new Map();
  function estadoAux() {
    if (!estadosAux.has(link)) estadosAux.set(link, {sonido:true, luz:true});
    return estadosAux.get(link);
  }
  let token = null;
  let pruebaAdmin = false;
  let soloVirtual = false;
  let mantenido = false;
  let socket = null;
  let canalListo = false;
  let accesoDenegado = false;
  let reintento;
  let direccion = null;
  let gesto = null;
  let demoActive = false;
  const disponible = () => Boolean(visible && unit && puedeReal() && !demoActive);
  const panelGemelo = document.getElementById('gemelo');
  const codigosVirtuales = new Set(Object.keys(NOMBRES).map(Number));
  let monitorListo = false;
  const gemelo = crearGemelo(panelGemelo, NOMBRES, () => {
    direccion = null;
    soltar();
    if (pending.has('movimiento')) send(DETENER);
    modos.limpiar();
  });
  const virtual = () => visible && gemelo.virtual;
  const puedeReal = () => Boolean(!soloVirtual && link && token && canalListo && monitorListo && !accesoDenegado && allowed.has(DETENER));
  panelGemelo.querySelector('[data-destino]').onchange = event => {
    const real = event.target.value === 'real' && puedeReal();
    if (!virtual() && (gesto || pending.size || demoActive)) detener();
    modos.reset();
    joysticks.forEach(({joystick})=>joystick.reset());
    direccion=null;
    gemelo.cambiar(real);
    for (const accion of ['sonido','luz']) renderToggle(accion,real?estadoAux()[accion]:true);
    if (!real) onDemoState?.(null);
    watchAfterTargetChange();
  };
  function watchAfterTargetChange() {
    clearTimeout(timer);
    renderButtons();
    if (visible && unit && !soloVirtual) refresh(++selection);
  }
  panelGemelo.querySelector('[data-parar]').onclick = () => detener();
  panelGemelo.querySelector('[data-reiniciar]').onclick = () => {
    if (virtual()) detener();
    gemelo.volverAlInicio();
  };
  const pantalla = panelGemelo.querySelector('[data-ampliar]');
  pantalla.hidden = !document.fullscreenEnabled;
  pantalla.onclick = () => document.fullscreenElement ? document.exitFullscreen() : panelGemelo.requestFullscreen();
  const modos = crearPanel({
    contexto: () => ({unidad: unit, token, virtual:virtual(), codigos: virtual()?codigosVirtuales:allowed, disponible: virtual() || disponible(), visionLista: virtual() || (disponible() && canalListo && mantenido), ocupado: pending.size > 0}),
    enviar: enviarPractica, nombres: NOMBRES,
    parar() {
      versionPractica++;
      gemelo.parar();
      direccion = null;
      soltar();
      if (pending.has('movimiento')) send(DETENER);
      renderButtons();
    },
  });

  function renderButtons() {
    gemelo.actualizar(visible && token ? unit : null, puedeReal());
    document.getElementById("view-control").toggleAttribute("data-virtual",virtual());
    modos.actualizar(Boolean(visible && unit && token), virtual() || disponible(), virtual() || (canalListo && mantenido));
    if(virtual()) status.textContent='DEMO · Solo se mueve el modelo de la unidad '+unit+'.';
    const estadoCanal = document.getElementById('camara-canal');
    const transporte = virtual() ? 'Visión controla el modelo virtual.' : accesoDenegado ? 'Acceso denegado para esta sesión.'
      : !disponible() ? 'Esperando el enlace de la unidad asignada con el ESP8266.'
      : !mantenido ? 'El ESP8266 debe admitir el mando continuo para usar Visión.'
      : canalListo ? 'Control por gestos continuo conectado.'
      : 'Esperando el WSS de mando continuo.';
    if (estadoCanal.textContent !== transporte) estadoCanal.textContent = transporte;
    const usable = visible && puedeReal();
    const puedeParar = visible && link && !accesoDenegado && (!pruebaAdmin || canalListo) && allowed.has(DETENER);
    stop.disabled = !virtual() && !demoActive && (!puedeParar || pending.has('detener'));
    for (const button of aux) {
      button.disabled = modos.alternativo || !virtual() && (!usable || !allowed.has(BOTONES[button.dataset.action]) || pending.size !== 0 || !!gesto || demoActive);
    }
    for (const { root, codigos } of joysticks) {
      root.inert = modos.alternativo || !virtual() && (demoActive || !usable || !mantenido || !canalListo || !codigos.some((codigo) => allowed.has(codigo)));
    }
    onManualBusy?.(Boolean(gesto) || pending.size > 0);
  }

  async function refresh(current) {
    try {
      const { data } = await getTestControl(unit);
      if (current !== selection) return;
      const nuevoEnlace = data?.dispositivo_en_linea ? data.id_enlace : null;
      if (link && link !== nuevoEnlace && !virtual()) {
        direccion=null;soltar();modos.limpiar();gemelo.parar();
      }
      link = nuevoEnlace;
      if (link && !virtual()) {
        const estado = estadoAux();
        renderToggle('sonido', estado.sonido);
        renderToggle('luz', estado.luz);
      }
      allowed = new Set(data?.codigos_habilitados ?? []);
      mantenido = data?.mantenido === true;
      onDemoState?.(virtual() || (pruebaAdmin && !canalListo) ? null : data);
      if (gesto && (!link || gesto.enlace !== link || !allowed.has(direccion?.codigo))) {
        direccion = null;
        soltar();
      }
      let message = 'Esperando conexión del ESP8266.';
      if (link) {
        message = 'ESP8266 autenticado y en línea.';
        if (!allowed.has(DETENER)) message += ' La unidad requiere un comando DETENER activo.';
        else if (!mantenido) message += ' Carga el sketch actualizado para habilitar el joystick.';
      }
      if (virtual()) message='DEMO · Solo se mueve el modelo de la unidad '+unit+'.';
      if (status.textContent !== message) status.textContent = message;
    } catch (error) {
      if (current !== selection) return;
      const temporal = error.kind === 'timeout' || error.kind === 'network' || error.status >= 500;
      if (link && canalListo && temporal) {
        status.textContent = 'WSS conectado. La consulta de estado está pendiente.';
      } else {
        link = null;
        direccion = null;
        soltar();
        status.textContent = friendlyMessage(error);
        onDemoState?.(null);
      }
    }
    renderButtons();
    timer = setTimeout(() => refresh(current), 6000);
  }

  function watch() {
    clearTimeout(timer);
    selection += 1;
    link = null;
    allowed.clear();
    renderButtons();
    if (!unit) status.textContent = 'Selecciona una unidad asignada.';
    else if (visible && !soloVirtual) {
      status.textContent = 'Consultando conexión del ESP8266…';
      refresh(selection);
    }
  }

  function transmitir(mensaje) {
    if (socket?.readyState !== WebSocket.OPEN) return false;
    if (socket.bufferedAmount > 2048) {
      socket.close();
      return false;
    }
    socket.send(JSON.stringify(mensaje));
    return true;
  }

  function abrirCanal() {
    if (soloVirtual || !visible || !unit || !token || socket) return;
    const url = `${CONFIG.WS_BASE_URL.replace(/\/vehiculos$/, '/control')}/${encodeURIComponent(unit)}`;
    const canal = new WebSocket(url);
    socket = canal;
    canal.addEventListener('open', () => {
      if (socket === canal) transmitir({ tipo: 'autenticar', token });
    });
    canal.addEventListener('message', ({ data }) => {
      if (socket !== canal) return;
      let mensaje;
      try { mensaje = JSON.parse(data); } catch { canal.close(); return; }
      if (mensaje.tipo === 'listo') {
        canalListo = true;
        accesoDenegado = false;
        renderButtons();
        return;
      }
      if (!gesto || mensaje.id_gesto !== gesto.id) return;
      if (mensaje.tipo === 'movimiento_aplicado') gesto.aplicado = mensaje.codigo;
      if (mensaje.tipo === 'detencion_aplicada') gesto.parado = true;
      for (const espera of [...(gesto.esperas || [])]) espera(mensaje);
      if (mensaje.tipo === 'movimiento_aplicado' && !gesto.soltando) {
        setAction(`${NOMBRES[mensaje.codigo]} · salida confirmada por el ESP8266.`, 'ok');
      } else if (mensaje.tipo === 'detencion_aplicada') {
        gesto.resuelto = true;
        setAction('DETENER confirmado.', 'ok');
      } else if (mensaje.tipo === 'error') {
        gesto.resuelto = true;
        direccion = null;
        setAction(mensaje.mensaje, 'error');
      } else if (mensaje.tipo === 'fin') {
        if (gesto.soltando && !gesto.resuelto) setAction('Palanca suelta. El movimiento se canceló antes de iniciar.');
        if (!gesto.soltando) direccion = null;
        gesto = null;
        gemelo.parar();
        renderButtons();
        iniciarGesto();
      }
    });
    canal.addEventListener('close', (event) => {
      if (socket !== canal) return;
      accesoDenegado = event.code === 4401 || event.code === 4403;
      if (modos.alternativo && !virtual()) modos.limpiar();
      if (gesto) setAction('Se cerró el canal del joystick. Suelta el mando antes de volver a intentar.', 'error');
      cerrarCanal();
      if (!accesoDenegado) reintento = setTimeout(abrirCanal, 1500);
    });
  }

  function cerrarCanal() {
    clearTimeout(reintento);
    direccion = null;
    soltar();
    for (const espera of [...(gesto?.esperas || [])]) espera({tipo:'error', mensaje:'Se cerró el WSS de control.'});
    const anterior = socket;
    socket = null;
    canalListo = false;
    gesto = null;
    anterior?.close();
    joysticks.forEach(({ joystick }) => joystick.reset());
    renderButtons();
  }

  function iniciarGesto() {
    if (gesto || !direccion || !canalListo || !link || !allowed.has(direccion.codigo)) return;
    const id = crypto.randomUUID();
    if (!transmitir({ tipo: 'iniciar', id_gesto: id, id_enlace: link, codigo: direccion.codigo })) return;
    gesto = { id, enlace: link, soltando: false, resuelto: false };
    setAction(`${NOMBRES[direccion.codigo]} · esperando confirmación del ESP8266…`);
    renderButtons();
  }

  function soltar() {
    if (gesto && !gesto.soltando) {
      gemelo.parar();
      gesto.soltando = true;
      transmitir({ tipo: 'soltar', id_gesto: gesto.id });
    }
  }

  function cambiarDireccion(origen, codigo) {
    if (virtual()) {
      if (modos.alternativo || (direccion && direccion.origen !== origen)) return;
      direccion = codigo ? {origen,codigo} : null;
      gemelo.local(codigo || DETENER);
      return;
    }
    if (!mantenido || demoActive || modos.alternativo) return;
    if (direccion && direccion.origen !== origen) return;
    if (!codigo || !allowed.has(codigo)) {
      direccion = null;
      soltar();
      if (codigo) setAction(`${NOMBRES[codigo]} no está habilitado para esta unidad.`);
      return;
    }
    if (!visible || !puedeReal() || pending.size !== 0) return;
    direccion = { origen, codigo };
    if (!gesto) iniciarGesto();
    else if (!gesto.soltando) transmitir({ tipo: 'cambiar', id_gesto: gesto.id, codigo });
  }

  function ordenVirtual(codigo) {
    const aplicada=gemelo.local(codigo);
    if(aplicada && (codigo===13 || codigo===15))renderToggle(codigo===13?'sonido':'luz',gemelo.auxiliar(codigo));
    return aplicada;
  }

  let versionPractica=0;
  async function enviarPractica(codigo, origen) {
    const version=++versionPractica;
    if (virtual()) return ordenVirtual(codigo);
    if (!disponible() || !allowed.has(codigo)) return false;
    const continuo = [1,2,3,4,5,6,10,11].includes(codigo);
    if (!continuo && codigo !== DETENER && gesto) {
      if (!await enviarMantenido(DETENER, origen) || version!==versionPractica || !modos.esActual(origen) || !disponible()) return false;
    }
    if (!continuo && !(codigo === DETENER && gesto)) return send(codigo, origen);
    return enviarMantenido(codigo, origen);
  }

  async function enviarMantenido(codigo, origen) {
    if (!canalListo || !mantenido) throw Error('Se requiere WSS de control y un ESP8266 con control continuo.');
    if (codigo === DETENER) {
      direccion = null;
      soltar();
    } else {
      if (gesto?.soltando || pending.size) return false;
      if (direccion?.codigo === codigo && gesto?.aplicado === codigo) return true;
      direccion = {origen, codigo};
      if (!gesto) iniciarGesto();
      else if (!transmitir({tipo:'cambiar', id_gesto:gesto.id, codigo})) return false;
    }
    const activo = gesto;
    if (!activo) return false;
    activo.esperas ??= new Set();
    return new Promise((resolve,reject) => {
      function recibir(mensaje) {
        const parada = codigo === DETENER;
        const confirmado = parada ? mensaje.tipo === 'fin' && activo.parado :
          mensaje.tipo === 'movimiento_aplicado' && mensaje.codigo === codigo;
        if (!confirmado && !['error','fin'].includes(mensaje.tipo)) return;
        clearTimeout(plazo);
        activo.esperas.delete(recibir);
        if (confirmado) resolve(true);
        else reject(Error(mensaje.mensaje || 'La orden terminó sin confirmación del ESP8266.'));
      }
      const plazo = setTimeout(() => {
        recibir({tipo:'error', mensaje:'El ESP8266 no confirmó la orden a tiempo.'});
        if (gesto === activo) { direccion = null; soltar(); }
      }, 10000);
      activo.esperas.add(recibir);
    });
  }

  function detener() {
    versionPractica++;
    gemelo.parar();
    if (virtual()) { modos.limpiar(); direccion=null; joysticks.forEach(({joystick})=>joystick.reset()); gemelo.local(DETENER); return; }
    modos.limpiar();
    direccion = null;
    if (gesto) soltar();
    if (demoActive) onDemoStop?.();
    else if (!gesto) send(DETENER);
    if (mantenido) joysticks.forEach(({ joystick }) => joystick.reset());
  }

  async function send(codigo, origen = 'manual') {
    if (virtual()) return ordenVirtual(codigo);
    if (codigo !== DETENER && (gesto || !puedeReal())) return;
    if (!visible || !link || (demoActive && codigo !== DETENER)) return;
    const isStop = codigo === DETENER;
    if (!allowed.has(codigo)) {
      if (pending.size === 0) setAction(`${NOMBRES[codigo]} no está habilitado para esta unidad.`, 'info');
      return;
    }
    if (isStop ? pending.has('detener') : pending.size !== 0) return;
    const enlaceOrden = link;
    const operation = ++lastAction;
    const key = isStop ? 'detener' : 'movimiento';
    const idMovimiento = isStop ? pending.get('movimiento')?.idMovimiento ?? null : crypto.randomUUID();
    pending.set(key, { operation, idMovimiento });
    renderButtons();
    setAction(`${NOMBRES[codigo]} · esperando confirmación del ESP8266…`);
    try {
      const { data } = await sendControlOrder(unit, { codigo, id_enlace: link, id_movimiento: idMovimiento });
      if (operation !== lastAction) return;
      if (data?.orden_confirmada && data.detencion_confirmada && [13,15].includes(codigo) && link === enlaceOrden) {
        const accion = codigo === 13 ? 'sonido' : 'luz';
        const estado = estadoAux();
        estado[accion] = !estado[accion];
        renderToggle(accion, estado[accion]);
      }
      if (data?.orden_confirmada && data.detencion_confirmada) {
        setAction(isStop ? 'DETENER confirmado.' : `${NOMBRES[codigo]} y DETENER confirmados.`, 'ok');
        return true;
      } else {
        if (origen === 'vision') modos.pausarVision('Verifica el movimiento antes de volver a activar.');
        setAction('La respuesta no confirmó la orden.', 'error');
      }
    } catch (error) {
      if (operation !== lastAction) return;
      if (origen === 'vision') modos.pausarVision('Revisa el resultado antes de volver a activar la cámara.');
      setAction(error.kind === 'timeout'
        ? 'La API no confirmó la orden a tiempo. Revisa Monitoreo antes de repetirla.'
        : friendlyMessage(error), 'error');
    } finally {
      if (pending.get(key)?.operation === operation) {
        pending.delete(key);
        renderButtons();
      }
    }
  }

  for (const button of aux) {
    const codigo = BOTONES[button.dataset.action];
    if (!codigo) continue;
    if ([13,15].includes(codigo)) renderToggle(button.dataset.action, true);
    else button.setAttribute('aria-label', NOMBRES[codigo]);
    button.addEventListener('click', () => send(codigo));
  }
  stop.addEventListener('click', detener);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !event.repeat && visible) detener();
  });
  renderButtons();

  return {
    monitor(estado) { monitorListo = estado === 'open'; modos.monitor(estado); renderButtons(); },
    evento(e) { modos.evento(e); gemelo.evento(e); },
    select(id, accessToken = null, administrador = false, soloDemo = false) {
      if (unit === id && token === accessToken && soloVirtual === soloDemo) return;
      modos.reset();
      if (pending.has('movimiento')) send(DETENER);
      cerrarCanal();
      monitorListo=false;
      unit = id;
      token = accessToken;
      pruebaAdmin = administrador;
      soloVirtual = soloDemo;
      accesoDenegado = false;
      lastAction += 1;
      pending.clear();
      setAction('Usa los mandos de la unidad seleccionada.');
      watch();
      abrirCanal();
    },
    setDemoActive(active) {
      if (demoActive === active) return;
      demoActive = active;
      if (active) {
        direccion = null;
        soltar();
        joysticks.forEach(({ joystick }) => joystick.reset());
      }
      renderButtons();
    },
    show(shown) {
      if (visible === shown) return;
      if (!shown && pending.has('movimiento')) send(DETENER);
      if (!shown) modos.reset();
      visible = shown;
      gemelo.mostrar(shown);
      if (!visible) cerrarCanal();
      watch();
      abrirCanal();
    },
  };
}
