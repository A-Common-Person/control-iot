import {names, signs, fingerGuide, settings} from './config.js';
import {geometry, interpret} from './gesture-engine.js';
import {openCamera, closeCamera} from './camera.js';
import {createTracker, track} from './hand-tracker.js';
import {el, draw, guide, log} from './ui.js';
import {control as unidad, observar} from '../../contexto.js';

const video=el('video'), canvas=el('canvas');
let model, cancelLoop, starting=false, generation=0, lastFrame=0;
let ultimaSenaValida=0, esperaNeutral=false, neutralDesde=null;
let candidato, desde=0, activo=0, enviando=false, versionOrden=0;

function estado() {
  el('state').textContent=!cancelLoop ? 'Cámara apagada' : !unidad.visionLista ?
    'Esperando al carrito' : esperaNeutral ? 'Muestra ambos puños para reanudar' : 'Control por gestos activo';
  if(cancelLoop) el('help').textContent=unidad.visionLista ?
    'Mantén las dos manos separadas y visibles. Para conducir, cierra el puño derecho. Para mover la pala, abre la palma izquierda.' :
    'Esperando el enlace del ESP8266 de tu unidad.';
}
async function enviar(code, motivo) {
  const version=++versionOrden;
  enviando=true;
  const nombre=names.get(code);
  el('order').textContent=nombre+' · '+code;
  el('http').textContent=nombre+(unidad.virtual?' · simulando':' · esperando confirmación del ESP8266');
  log(nombre+' · '+motivo);
  try {
    await unidad.enviar(code);
    if(version===versionOrden) el('http').textContent=nombre+(unidad.virtual?' · modelo virtual · unidad ':' · orden confirmada · unidad ')+unidad.unidad;
  } catch(error) {
    if(version===versionOrden){
      pausar(error.message, code!==9);
      el('http').textContent=error.message;
      log(error.message);
    }
  } finally { if(version===versionOrden) enviando=false; }
}
function detener(motivo, forzar=false) {
  const solicitar=activo!==0 || forzar;
  activo=0;
  if(solicitar && unidad.visionLista) enviar(9,motivo);
}
function pausar(motivo, pedirParada=true){
  if(!cancelLoop)return;
  esperaNeutral=true;neutralDesde=null;candidato=undefined;
  if(pedirParada && activo!==9)detener(motivo);
  activo=0;estado();
}
function frame(result,now) {
  lastFrame=performance.now();
  if(canvas.width!==video.videoWidth || canvas.height!==video.videoHeight){
    canvas.width=video.videoWidth;canvas.height=video.videoHeight;
    video.parentElement.style.aspectRatio=canvas.width+'/'+canvas.height;
  }
  // Coincide con la antigua opción «Invertir etiquetas» marcada.
  const hands=result.landmarks.map((points,i)=>{
    const imagen=points.map(p=>({...p,y:p.y*canvas.height/canvas.width}));
    return {points,side:result.handedness[i]?.[0]?.categoryName,
      g:geometry(result.worldLandmarks?.[i] ?? imagen,imagen)};
  });
  draw(canvas,hands);
  const par=hands.length===2 && hands.some(h=>h.side==='Left') && hands.some(h=>h.side==='Right');
  const code=par ? interpret(hands,'auto',null,activo,true,'pairedFingers') : null;
  el('count').textContent=hands.length===1?'1 mano':hands.length+' manos';
  el('candidate').textContent=!par?'Muestra izquierda y derecha':code===null?'Seña sin identificar':
    code==='conflicto'?'Dos órdenes a la vez':code===0?'Neutral':(fingerGuide[code]?.[0] ?? signs[code])+' '+names.get(code);
  if(!unidad.visionLista || document.hidden){candidato=undefined;neutralDesde=null;return;}
  if(esperaNeutral){
    if(code!==9)neutralDesde=null;
    else {
      neutralDesde??=now;
      if(now-neutralDesde>=settings.stableMs){esperaNeutral=false;activo=9;estado();}
    }
    return;
  }
  if(code!==null && code!=='conflicto') ultimaSenaValida=now;
  // Un fotograma ambiguo con ambas manos visibles no borra una seña en formación.
  // Una mano ausente, un conflicto o una pausa larga requieren estabilizarla de nuevo.
  if(code!==candidato && !(code===null && par && now-ultimaSenaValida<100)){
    candidato=code;desde=now;
  }
  if(code===0 || code===9){
    if(code===9 && activo!==9){
      detener('Ambos puños',true);activo=9;
    } else if(code===0 && now-desde>=80){
      if(activo===9) activo=0;
      else detener('Posición neutral');
    }
    return;
  }
  if(code===null || code==='conflicto'){
    if(now-ultimaSenaValida>=settings.lossMs && activo!==9) detener('Seguimiento perdido o gesto ambiguo');
    return;
  }
  if(!unidad.codigos.has(code)){
    el('candidate').textContent=names.get(code)+' · sin habilitar para esta unidad';
    detener('Seña sin permiso de movimiento');
    return;
  }
  if(now-desde<settings.stableMs || code===activo || enviando)return;
  activo=code;
  enviar(code,'Seña estable con dos manos');
}
function close(reason, pedirParada=true){
  generation++;esperaNeutral=false;neutralDesde=null;
  if(pedirParada && activo!==9) detener(reason);
  activo=0;candidato=undefined;
  cancelLoop?.();cancelLoop=null;model?.close();model=null;closeCamera(video);
  document.body.classList.remove('camera-on');
  el('placeholder').hidden=false;draw(canvas,[]);
  el('count').textContent='0 manos';el('candidate').textContent='—';
  el('close').disabled=true;el('open').disabled=starting;
  estado();el('help').textContent=reason;
}
function fail(error){close(error.message);log(error.message);}
el('open').onclick=async()=>{
  starting=true;const ticket=++generation;el('open').disabled=true;el('close').disabled=false;
  el('help').textContent='Esperando la cámara. Si el navegador pide permiso, selecciona Permitir.';
  try{
    const stream=await openCamera(video);
    if(ticket!==generation){closeCamera(video);return;}
    document.body.classList.add('camera-on');
    el('placeholder').hidden=true;
    el('help').textContent='Cámara abierta. Cargando el detector de manos…';
    const detector=await createTracker();
    if(ticket!==generation){detector.close();return;}
    model=detector;
    stream.getVideoTracks()[0].onended=()=>close('Cámara desconectada');
    el('placeholder').hidden=true;lastFrame=performance.now();
    cancelLoop=track(video,model,frame,fail);estado();
  }catch(e){if(ticket===generation)fail(e);}
  finally{starting=false;el('open').disabled=Boolean(cancelLoop);}
};

el('close').onclick=()=>close('Cámara cerrada');
el('stop').onclick=()=>{detener('Botón DETENER',true);close('Control detenido. Pulsa Iniciar cámara para reanudar.',false);};
document.addEventListener('visibilitychange',()=>{if(document.hidden)pausar('Página oculta');});
observar(estado,evento => {
  const linea=[evento.evento,evento.comando,evento.codigo,evento.timestamp].filter(v=>v!=null).join(' · ');
  el('event').textContent=linea;log('WSS · '+linea);
  if(evento.evento==='movimiento' && evento.codigo!==9)el('ws-motion').textContent=linea;
});

window.addEventListener('control-parar',e=>pausar(e.detail));
window.addEventListener('pagehide',()=>close('Salida del control'));
window.addEventListener('keydown',e=>{if(e.key==='Escape' && !e.repeat)el('stop').click();});
setInterval(()=>{if(cancelLoop && performance.now()-lastFrame>800){candidato=undefined;if(activo!==9)detener('Cámara sin fotogramas');}},100);
guide('auto',true);estado();
