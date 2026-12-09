// Las secuencias describen órdenes emitidas por el controlador local.
const avance = {code:1};
const neutral = {code:9, reason:'Posición neutral'};
export const casos = [
  {title:'Avanzar y parar', steps:'Haz ✌️, mantenla dos segundos y vuelve a ✊.', expected:[avance,neutral],holdMs:2000},
  {title:'Cambiar de dirección', steps:'Apunta 👉 y después 👈 directamente. Termina con ✊.', expected:[{code:3},{code:9,reason:'Cambio de orden'},{code:4},neutral]},
  {title:'Retirar la mano', steps:'Haz ✌️ y saca la mano del encuadre mientras mantienes la V.', expected:[avance,{code:9,reason:'Mano fuera del encuadre'}],guard:true},
  {title:'Ambos puños', steps:'Haz ✌️ y después muestra ambos puños ✊✊.', expected:[avance,{code:9,reason:'Ambos puños'}],allowNeutral:true,guard:true},
  {title:'Botón DETENER', steps:'Haz ✌️ y, mientras mantienes la V, pulsa DETENER con la otra mano.', expected:[avance,{code:9,reason:'Botón DETENER'}],guard:true},
  {title:'Cerrar cámara', steps:'Haz ✌️ y, mientras mantienes la V, pulsa Cerrar cámara.', expected:[avance,{code:9,reason:'Cámara cerrada'}],guard:true},
  {title:'🙌 Reconocer ambas manos', dual:true, vision:true, steps:'Muestra primero solo tu izquierda. Cuando se reconozca, añade la derecha y mantén ambas visibles.', expected:[]},
  {title:'☝️ Subir brazo con dos manos', dual:true, steps:'Tras calibrar, mantén la izquierda vertical. Levanta solo el índice derecho. Vuelve al puño derecho para parar.', expected:[{code:5},neutral]},
  {title:'⚠️ Conflicto entre manos', dual:true, steps:'Con la izquierda, apunta 👉 hacia el lado derecho de la pantalla. Mantén la derecha en puño ✊. Cuando aparezca Girar a la derecha, mantén el giro y levanta el índice derecho.', expected:[{code:3},{code:9,reason:'Conflicto entre manos'}],guard:true}
];

export function intento(caso) {
  const observed=[];
  let index=0, outcome='En curso', deadline=null,firstCommandAt=null;
  function record(code,reason,now) {
    if(outcome!=='En curso') return;
    observed.push({code,reason});
    if(caso.allowNeutral && index===1 && reason==='Posición neutral' && observed.length===2) return;
    const step=caso.expected[index];
    if(index===0) firstCommandAt=now;
    if(index===1 && caso.holdMs && now-firstCommandAt<caso.holdMs){outcome='Revisar';return;}
    if(!step || step.code!==code || (step.reason && step.reason!==reason)){
      outcome='Revisar'; return;
    }
    index++;
    if(index===caso.expected.length){
      if(caso.guard) deadline=now+1000;
      else outcome='Aprobada';
    }
  }
  function check(now,running){
    if(outcome==='En curso' && deadline!==null && now>=deadline) outcome=running?'Revisar':'Aprobada';
  }
  return {observed,record,check,get outcome(){return outcome;},get guarding(){return deadline!==null;}};
}
