import {casos,intento} from './pruebas.js';
import {names} from './config.js';
import {openPalm,classify} from './gesture-engine.js';

export function panelPruebas(iniciar,activo,detener){
  const get=id=>document.getElementById(id);
  const select=get('caso'),button=get('probar'),cancel=get('cancelar');
  let run=null,timer=null,phase='',since=null;
  const seen=new Set();
  const missing=get('pendientes');
  function renderCoverage(){
    const remaining=[...names].filter(([code])=>!seen.has(code));
    missing.textContent=remaining.length?'Pendientes: '+remaining.map(([,name])=>name).join(', '):'Se observaron todos los comandos locales.';
    get('cobertura').textContent=seen.size+' de '+names.size+' comandos locales observados';
  }
  renderCoverage();
  for(const [i,c] of casos.entries()) select.add(new Option(c.title,String(i)));
  const current=()=>casos[Number(select.value)];
  function describe(){
    const c=current();
    get('pasos').textContent=c.steps;
    get('esperado').textContent=c.vision?'Izquierda → ambas manos con 21 puntos cada una':c.expected.map(s=>names.get(s.code)).join(' → ');
  }
  function finish(outcome){
    clearInterval(timer);
    const row=get('resultados').insertRow(0);
    const observed=current().vision && outcome==='Aprobada'?'Izquierda sola → izquierda y derecha · 21 puntos por mano':run.observed.map(e=>names.get(e.code)+' ('+e.reason+')').join(' → ');
    for(const text of [new Date().toLocaleTimeString(),current().title,observed||'Sin órdenes',outcome]){
      row.insertCell().textContent=text;
    }
    run=null; select.disabled=false;button.disabled=false;cancel.disabled=true;
    get('lectura-manos').hidden=true;
    get('progreso').textContent=outcome;
  }
  function refresh(){
    if(!run)return;
    run.check(performance.now(),activo());
    if(run.outcome!=='En curso') return finish(run.outcome);
    if(run.guarding) get('progreso').textContent='Comprobando que permanezca desarmado durante un segundo…';
    else if(run.observed.length) get('progreso').textContent='Detectado: '+run.observed.map(e=>names.get(e.code)).join(' → ');
  }
  select.onchange=describe;describe();
  button.onclick=()=>{
    if(!iniciar(current())){get('progreso').textContent='Primero pulsa Iniciar cámara y espera a que esté lista.';return;}
    run=intento(current()); select.disabled=true;button.disabled=true;cancel.disabled=false;
    phase=current().vision?'left':current().dual?'calibrate':'run';since=null;
    get('progreso').textContent=phase==='left'?'Muestra solo tu mano izquierda durante medio segundo.':phase==='calibrate'?'Calibración automática: izquierda 🖐️ vertical y derecha ✊ durante medio segundo.':'Muestra ✊ medio segundo y realiza la secuencia.';
    timer=setInterval(refresh,150);
  };
  cancel.onclick=()=>{if(run){finish('Cancelada');detener();}};
  return {
    frame(hands,now,calibrate,center,previous,leftRole){
      if(!run || !current().dual)return;
      const left=hands.find(h=>h.side==='Left' && h.points.length===21);
      const right=hands.find(h=>h.side==='Right' && h.points.length===21);
      const readout=get('lectura-manos');readout.hidden=false;
      function label(h,role){
        if(!h)return 'fuera de vista';
        if(role===leftRole && phase!=='run')return openPalm(h.g)?'🖐️ palma abierta':'abre la palma 🖐️';
        const code=classify(h.g,role,center,previous);
        if(code===0)return role==='tools'?'✊ puño':'neutral';
        return names.get(code)??'seña sin reconocer';
      }
      let next='';
      if(phase==='calibrate'){
        next=openPalm(right?.g) && left?.g?.fingers.every(a=>a<120)?'Comprueba si las etiquetas están invertidas.':'Pon la izquierda 🖐️ y la derecha ✊.';
      }else if(phase==='run' && !run.guarding){
        const giro=current().expected[0].code===3;
        next=giro?(run.observed.length?'Mantén el giro y levanta el índice derecho ☝️.':'Apunta 👉 con el índice izquierdo y conserva el puño derecho ✊.'):(run.observed.length?'Ya subió. Cierra la derecha ✊.':'Mantén la izquierda quieta y levanta el índice derecho ☝️.');
      }
      const message='Izquierda: '+label(left,leftRole)+' · Derecha: '+label(right,'tools')+'. '+next;
      if(readout.textContent!==message)readout.textContent=message;
      if(phase==='run')return;
      const valid=phase==='left'?left && hands.length===1:
        phase==='both'?left && right:openPalm(left?.g) && right?.g?.fingers.every(a=>a<120);
      if(!valid){since=null;return;}
      since??=now;
      if(now-since<500)return;
      since=null;
      if(phase==='left'){phase='both';get('progreso').textContent='Izquierda reconocida. Añade ahora tu mano derecha.';}
      else if(phase==='both'){finish('Aprobada');}
      else {calibrate(left.g);phase='run';get('progreso').textContent='Centro calibrado. Ya puedes hacer la seña.';}
    },
    get requiresPair(){return Boolean(run && current().dual && phase==='run');},
    get preparing(){return Boolean(run && phase!=='run');},
    record(code,reason){
      if(!seen.has(code) && names.has(code)){seen.add(code);renderCoverage();}
      if(run){run.record(code,reason,performance.now());refresh();}
    },
    cancel(){if(run)finish('Cancelada');}
  };
}
