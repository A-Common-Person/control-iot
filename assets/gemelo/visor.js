import * as T from '../vendor/three/three.module.min.js';
import {OrbitControls} from '../vendor/three/OrbitControls.js';
import {TwinModel} from './twin-model.js';
import {TwinMotion} from './twin-motion.js';

export function crearVisor(panel, mostrarLatencia) {
  const canvas=panel.querySelector('canvas');
  const renderer=new T.WebGLRenderer({canvas,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  renderer.shadowMap.enabled=true;
  const scene=new T.Scene();
  scene.background=new T.Color(0xdde1df);
  const camera=new T.PerspectiveCamera(36,1,.001,8);
  const orbit=new OrbitControls(camera,canvas);
  orbit.minDistance=.09; orbit.maxDistance=1.4;
  const model=new TwinModel();
  scene.add(model.root,new T.HemisphereLight(0xffffff,0x777363,2.4));
  const lamp=new T.DirectionalLight(0xffffff,3);
  lamp.position.set(.2,.4,.2);lamp.castShadow=true;
  Object.assign(lamp.shadow.camera,{near:.01,far:2,left:-.4,right:.4,top:.4,bottom:-.4});
  lamp.shadow.camera.updateProjectionMatrix();
  lamp.shadow.bias=-.0001;
  scene.add(lamp,new T.GridHelper(4,200,0x738380,0xb4c1bd));
  const suelo=new T.Mesh(new T.PlaneGeometry(4,4),new T.ShadowMaterial({opacity:.18}));
  suelo.rotation.x=-Math.PI/2;suelo.receiveShadow=true;scene.add(suelo);
  function centrar(){
    camera.position.copy(model.root.position).add(new T.Vector3(.18,.125,.23));
    orbit.target.copy(model.root.position).add(new T.Vector3(.024,.036,0));orbit.update();
  }
  panel.querySelector('[data-centrar]').onclick=centrar;
  let motion, recibido=null, sostenido=false, previous=0;
  let audio, dirty=true;
  function sonar(on){
    if(!on || !navigator.userActivation?.hasBeenActive)return;
    audio ??= new AudioContext();
    const tono=audio.createOscillator(), nivel=audio.createGain();
    tono.connect(nivel);nivel.connect(audio.destination);nivel.gain.value=.04;
    tono.frequency.value=540;tono.start();tono.stop(audio.currentTime+.15);
  }
  orbit.addEventListener('change',()=>{dirty=true;});
  function volverAlInicio(){
    model.root.position.set(0,0,0);model.root.rotation.set(0,0,0);
    motion.turretYaw=0;motion.digPhase=.55;
    model.nodes.turret_pivot.rotation.y=0;model.updateArmKinematics(motion.digPhase);
    dirty=true;recibido=null;centrar();
  }
  function reset(){
    model.setLight(true);
    motion=new TwinMotion(model,{onSound:sonar});sostenido=false;volverAlInicio();
  }
  reset();
  new ResizeObserver(()=>{
    if(!canvas.clientWidth || !canvas.clientHeight)return;
    dirty=true;renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
    camera.aspect=canvas.clientWidth/canvas.clientHeight;camera.updateProjectionMatrix();
  }).observe(canvas);
  function frame(now){
    if(panel.hidden || document.hidden)return;
    if(!dirty && motion.activeCommand===9){previous=now;return;}
    dirty=false;
    if(sostenido && motion.activeCommand!==9)motion.deadline=now+800;
    motion.update((now-previous)/1000);previous=now;
    renderer.render(scene,camera);
    if(recibido!==null){mostrarLatencia(Math.round(performance.now()-recibido));recibido=null;}
  }
  return {reset, volverAlInicio, auxiliar(code){return code===15?model.lightEnabled:motion.soundEnabled;}, visible(on){dirty=true;renderer.setAnimationLoop(on?frame:null);},
    orden(code, mantener, inicio=null){
      dirty=true;sostenido=mantener;recibido=inicio;
      motion.setCommand(code);
      return code===15?model.lightEnabled:code===13?motion.soundEnabled:null;
    }};
}
