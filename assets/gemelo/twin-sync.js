export function crearGemelo(panel, nombres, parar) {
  const salida=panel.querySelector('output'), destino=panel.querySelector('[data-destino]');
  const latencia=panel.querySelector('[data-latencia]');
  let suspendido=false;
  let visor, carga, unidad=null, real=false, minimo=0, ultimo=-Infinity, vistos=new Set();
  const pararVista=()=>visor?.orden(9,false);
  function reiniciar(){
    real=false;suspendido=false;minimo=Date.now();ultimo=-Infinity;vistos.clear();visor?.reset();
    destino.value='demo';latencia.textContent='';salida.textContent='DEMO · Control virtual';
  }
  return {
    get virtual(){return unidad!==null && !real;},
    actualizar(id, puedeReal){
      if(id!==unidad){unidad=id;reiniciar();}
      panel.hidden=id===null;
      destino.options[1].disabled=!puedeReal;
      if(!panel.hidden && !carga){
        salida.textContent='Cargando excavadora…';
        carga=import('./visor.js').then(({crearVisor})=>{
          visor=crearVisor(panel, ms=>latencia.textContent=ms+' ms de recepción a renderizado');
          panel.querySelector('[data-reiniciar]').disabled=false;
          visor.visible(!panel.hidden);
          salida.textContent=real?'REAL · Esperando movimiento reportado':'DEMO · Control virtual';
        }).catch(()=>salida.textContent='El visor 3D requiere WebGL 2 disponible.');
      }
      if(real && !puedeReal && !suspendido){
        suspendido=true;pararVista();parar();
        salida.textContent='REAL · Enlace interrumpido, esperando reconexión';
      }else if(real && puedeReal && suspendido){
        suspendido=false;minimo=Date.now();latencia.textContent='';
        salida.textContent='REAL · Reconectado, esperando un movimiento nuevo';
      }
    },
    mostrar(on){visor?.visible(on);},
    cambiar(on){reiniciar();real=on;destino.value=on?'real':'demo';
      salida.textContent=on?'REAL · Esperando movimientos de esta unidad desde cualquier dispositivo':'DEMO · Control virtual';},
    volverAlInicio(){
      visor?.volverAlInicio();
      salida.textContent=real?'REAL · Origen virtual restablecido':'DEMO · Posición inicial';
      latencia.textContent='';
    },
    parar:pararVista,
    auxiliar(code){return visor?.auxiliar(code);},
    local(code){
      if(!visor || !nombres[code])return false;
      const estado=visor.orden(code,true);
      salida.textContent='DEMO · '+nombres[code]+(estado==null?'':estado?' activado':' apagado');
      return true;
    },
    evento(e){
      if(!real || suspendido || e?.evento!=='movimiento' || Number(e.id_vehiculo)!==Number(unidad) || !Number.isInteger(e.codigo) || !nombres[e.codigo])return;
      const t=Date.parse(e.timestamp), key=e.id_evento??(e.timestamp+'/'+e.codigo);
      if(!Number.isFinite(t) || t<minimo-1000 || t<ultimo || Date.now()-t>10000 || t>Date.now()+10000 || vistos.has(key))return;
      if(t!==ultimo)vistos.clear();vistos.add(key);ultimo=t;
      // El monitor recibe las mismas transiciones aunque la orden nazca en otro dispositivo.
      const sostenido=[1,2,3,4,5,6,10,11].includes(e.codigo);
      visor?.orden(e.codigo,sostenido,performance.now());
      salida.textContent='REAL · '+nombres[e.codigo]+' reportado · pose estimada';
    }
  };
}
