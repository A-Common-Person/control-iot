import assert from 'node:assert/strict';
import {TwinModel} from '../assets/gemelo/twin-model.js';
import {TwinMotion} from '../assets/gemelo/twin-motion.js';
import {Box3,Vector3} from '../assets/vendor/three/three.module.min.js';
// El test de geometría no rasteriza las calcomanías.
globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})};
const model=new TwinModel();
const n=model.nodes;
for(const [a,b] of [['track_left','chassis'],['track_right','chassis'],['turret_pivot','chassis'],['boom_pivot','turret_pivot'],['stick_pivot','boom_pivot'],['bucket_pivot','stick_pivot']])assert.equal(n[a].parent,n[b]);
const size=new Box3().setFromObject(model.root,true).getSize(new Vector3());
console.log('Pose inicial, largo × ancho × alto (cm):',...[size.x,size.z,size.y].map(v=>(v*100).toFixed(2)));
for(const [actual,esperada] of [[size.x,.17],[size.z,.045],[size.y,.08]])assert.ok(Math.abs(actual-esperada)<1e-6);
let time=0,sounds=0;
const m=new TwinMotion(model,{now:()=>time,onSound:enabled=>{if(enabled)sounds++;}});
const tick=()=>{time+=40;m.update(.04);};
for(const [code,left,right] of [[1,1,1],[2,-1,-1],[10,1,1],[11,1,1]]){
 m.setCommand(code);tick();assert.equal(Math.sign(m.vLeft),left);assert.equal(Math.sign(m.vRight),right);
 if(code===10)assert.ok(m.vRight>m.vLeft);
 if(code===11)assert.ok(m.vLeft>m.vRight);
}
m.stop();const before=model.root.position.clone();
for(const c of [12,13,15]){assert.ok(m.setCommand(c));tick();assert.equal(m.activeCommand,9);}
assert.equal(sounds,0);assert.equal(m.soundEnabled,false);m.setCommand(13);assert.equal(m.soundEnabled,true);assert.equal(sounds,1);assert.equal(model.lightEnabled,false);assert.equal(m.speedMultiplier,1.6);
const faseInicial=m.digPhase;
m.setCommand(5);tick();assert.ok(m.digPhase<faseInicial);
m.setCommand(6);tick();assert.ok(Math.abs(m.digPhase-faseInicial)<1e-10);
for(const code of [3,4,5,6]){m.setCommand(code);tick();}
assert.ok(model.root.position.equals(before));
m.setCommand(1,120);time+=121;m.update(5);assert.equal(m.activeCommand,9);assert.ok(model.root.position.equals(before));
m.setCommand(1);m.setCommand(9);tick();assert.ok(model.root.position.equals(before));
assert.equal(m.setCommand(999),false);assert.equal(m.getEstimatedPose().tipo,'estimada');
console.log('Jerarquía, catálogo, auxiliares, STOP y vencimiento correctos.');

