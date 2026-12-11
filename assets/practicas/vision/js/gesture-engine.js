import {settings} from './config.js';
const vector = (a,b) => [b.x-a.x,b.y-a.y,b.z-a.z];
const length = (a,b) => Math.hypot(...vector(a,b));
function angle(a,b,c) {
  const u=vector(b,a), v=vector(b,c);
  const cos=u.reduce((sum,x,i)=>sum+x*v[i],0)/(Math.hypot(...u)*Math.hypot(...v));
  return Math.acos(Math.max(-1,Math.min(1,cos)))*180/Math.PI;
}
export function geometry(p, imagen=p) {
  if (p?.length!==21 || !p.every(a=>a && [a.x,a.y,a.z].every(Number.isFinite))) return null;
  const scale=length(p[0],p[9]);
  if(scale<0.001) return null;
  const fingers=[5,9,13,17].map(i=>angle(p[i],p[i+1],p[i+3]));
  if (!fingers.every(Number.isFinite)) return null;
  // La dirección que ve la persona depende de la proyección en pantalla.
  const dx=imagen[5].x-imagen[8].x, dy=imagen[5].y-imagen[8].y;
  const palma=Math.max(length(imagen[0],imagen[9]),.001);
  const proyeccion=Math.max(Math.hypot(dx,dy),palma*.45);
  return {
    x:(p[0].x-p[9].x)/scale, z:(p[0].z-p[9].z)/scale,
    fingers, pinch:length(p[4],p[8])/scale,
    indexRight:dx/proyeccion, indexUp:dy/proyeccion
  };
}
export function openPalm(g){
  return Boolean(g && g.fingers.every((angle,i)=>angle>=(i===3?130:140)));
}
// El eje vertical de la imagen crece hacia abajo. Mantiene la misma escala
// de decisión del mando: 0.24 equivale al 12 % de la altura del video.
export function frontDriveAxes(g,wristY){
  return g && {...g,z:(0.5-wristY)*2};
}
// Durante la inclinación un dedo puede quedar parcialmente oculto.
export function drivePalm(g){
  return Boolean(g && g.fingers.filter(a=>a>=135).length>=3 && g.fingers.every(a=>a>=100));
}
export function captureCenter(){
  let first=null,last=null,x=0,z=0,n=0,side=null;
  return hand=>{
    if(!drivePalm(hand?.g) || hand.side!==side || (last!==null && hand.time-last>200) ||
       (n && Math.hypot(hand.g.x-x/n,hand.g.z-z/n)>.12)){
      first=null;x=0;z=0;n=0;
    }
    if(!drivePalm(hand?.g))return null;
    side=hand.side;last=hand.time;first??=hand.time;x+=hand.g.x;z+=hand.g.z;n++;
    return n>=4 && hand.time-first>=450?{x:x/n,z:z/n}:null;
  };
}
export function classify(g,role,center,previous=0,cfg=settings) {
  if (!g) return null;
  if(g.fingers.every(a=>a<125)) return 0;
  if(role==='pairedFingers'){
    const code=classify(g,'fingers',center,previous,cfg);
    if(code!==null)return code;
    return openPalm(g) && g.pinch>cfg.pinch+0.12?0:null;
  }
  if(role==='tools' || role==='fingers') {
    const driving=role==='fingers';
    const pinchCode=driving?2:13;
    const pinchLimit=previous===pinchCode?(cfg.pinchRelease??cfg.pinch):cfg.pinch;
    if(g.pinch<pinchLimit && g.fingers[1]>=140 && g.fingers[2]>=140 && g.fingers[3]>=130) return pinchCode;
    const [index,middle,ring,little]=g.fingers;
    if(index>=140 && middle>=140 && ring<125 && little<125) return driving?1:12;
    if(index>=140 && middle<125 && ring<125 && little<125) {
      if(driving) {
        const horizontal=Math.abs(g.indexRight);
        if(Math.abs(g.indexUp)>=0.62 && horizontal<=Math.abs(g.indexUp)*0.45){
          return g.indexUp>0?1:2;
        }
        if(Math.abs(g.indexRight)<0.42 || !Number.isFinite(g.indexRight)) return null;
        const right=g.indexRight>0;
        const slope=g.indexUp/Math.abs(g.indexRight);
        if(Math.abs(slope)<=0.45) return right?3:4;
        if(slope>0.45 && slope<1/0.45) return right?11:10;
        return null;
      }
      if(g.indexUp>0.5) return 5;
      if(g.indexUp< -0.5) return 6;
    }
    if(!driving && index>=140 && middle>=140 && ring>=140 && little>=130 && g.pinch>cfg.pinch+0.12) return 15;
    return null;
  }
  if(role==='pairedDrive' && center){
    const pointing=classify(g,'fingers',center,previous,cfg);
    if(pointing===3 || pointing===4)return pointing;
  }
  if(!drivePalm(g) || !center) return null;
  const dx=g.x-center.x, dz=g.z-center.z;
  const right=dx>([3,11].includes(previous)?cfg.release:cfg.tilt);
  const left=-dx>([4,10].includes(previous)?cfg.release:cfg.tilt);
  const forward=dz>([1,10,11].includes(previous)?cfg.release:cfg.tilt);
  const back=-dz>(previous===2?cfg.release:cfg.tilt);
  if(back && (left||right)) return null;
  if(forward) return left?10:right?11:1;
  return back?2:left?4:right?3:0;
}
// mode selects the function of a single visible hand. Auto uses anatomical sides.
export function interpret(hands,mode,center,previous,reportConflict=false,leftRole='pairedDrive') {
  if(!hands.length || new Set(hands.map(h=>h.side)).size!==hands.length) return null;
  if(hands.length===2 && hands.every(h=>h.g?.fingers.every(a=>a<120))) return 9;
  if(mode!=='auto' && hands.length!==1) return null;
  const candidates=hands.map(h=>classify(h.g,mode==='auto'?(h.side==='Left'?leftRole:'tools'):mode,center,previous));
  if(candidates.includes(null)) return null;
  const active=candidates.filter(Boolean);
  if(active.length>1) return reportConflict?'conflicto':null;
  return active[0]??0;
}
