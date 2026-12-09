import {gestures,signs,fingerGuide} from './config.js';
export const el=id=>document.getElementById(id);
export function log(msg){
  const list=el('log');
  if(list.firstChild?.textContent==='Esperando actividad') list.replaceChildren();
  const item=document.createElement('li'); item.textContent=new Date().toLocaleTimeString()+' · '+msg;
  list.prepend(item); if(list.children.length>40) list.lastChild.remove();
}
const alturaHints={1:'Sube la mano abierta dentro del encuadre',2:'Baja la mano abierta dentro del encuadre',10:'Sube la mano e inclínala a tu izquierda',11:'Sube la mano e inclínala a tu derecha'};
export function guide(mode,easyPair=false,altura=false){
  const root=el('guide');root.replaceChildren();
  for(const [i,[code,name,hint]] of gestures.entries()){
    if(code!==9 && ((['drive','fingers'].includes(mode) && i>=6)||(mode==='tools' && i<6))) continue;
    const [icon,instruction]=mode==='fingers'||(easyPair && i<6)?fingerGuide[code]:[signs[code],(altura && alturaHints[code])||hint];
    const row=document.createElement('div'); row.className='rowitem';
    const title=document.createElement('b'); title.textContent=icon+' '+name;
    const note=document.createElement('span');note.textContent=(mode==='auto' && code!==9?(i<6?'Izquierda · ':'Derecha · '):'')+instruction;row.append(title,note);root.append(row);
  }
}
const paths=[[0,1,2,3,4],[0,5,6,7,8],[5,9,10,11,12],[9,13,14,15,16],[13,17,18,19,20],[17,0]];
export function draw(canvas,hands){
  const ctx=canvas.getContext('2d'), w=canvas.width,h=canvas.height;
  ctx.clearRect(0,0,w,h);
  hands.forEach(({points,side})=>{
    const xy=i=>[(1-points[i].x)*w,points[i].y*h];
    ctx.strokeStyle=side==='Left'?'#63ffc4':'#ffc871';ctx.lineWidth=3;
    paths.forEach(path=>{ctx.beginPath();path.forEach((id,i)=>i?ctx.lineTo(...xy(id)):ctx.moveTo(...xy(id)));ctx.stroke();});
    for(let i=0;i<21;i++){ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(...xy(i),3,0,Math.PI*2);ctx.fill();}
    ctx.font='bold 18px sans-serif';const [x,y]=xy(0);const label=side==='Left'?'Izquierda':'Derecha';
    const tx=Math.min(w-95,Math.max(2,x)),ty=Math.max(20,Math.min(h-3,y+20));
    ctx.fillStyle='#102835';ctx.fillRect(tx-2,ty-18,92,22);ctx.fillStyle='#fff';ctx.fillText(label,tx,ty);
  });
}
