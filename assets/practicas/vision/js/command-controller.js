import {settings} from './config.js';
// emit receives only transitions. A stop latches until explicit restart.
export function controller(emit,cfg=settings) {
  let running=false, neutral=false, active=0, since=0, candidate;
  function detener(reason) {
    if(running) emit(9,reason);
    running=false; active=0; neutral=false; candidate=undefined;
  }
  function iniciar({neutralConfirmado=false}={}) {
    if(running) detener('Cambio de sesión');
    running=true; neutral=neutralConfirmado; active=0; candidate=undefined;
  }
  function actualizar(code,time) {
    if(!running) return;
    if(code===9) return detener('Ambos puños');
    if(code!==candidate){candidate=code; since=time;}
    if(code===null || code==='conflicto') {
      if(time-since>=cfg.lossMs) detener(code==='conflicto'?'Conflicto entre manos':'Seguimiento perdido o gesto ambiguo');
      return;
    }
    if(code===0) {
      if(active){active=0;emit(9,'Posición neutral');}
      if(time-since>=cfg.stableMs) neutral=true;
      return;
    }
    if(!neutral || time-since<cfg.stableMs || code===active) return;
    if(active) emit(9,'Cambio de orden');
    active=code; emit(code,'Gesto estable');
  }
  return {iniciar,detener,actualizar,get activo(){return active;},get iniciado(){return running;},get neutralConfirmado(){return neutral;}};
}
