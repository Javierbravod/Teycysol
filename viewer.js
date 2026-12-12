import {createBrakeMotion} from './brake-motion.js';
import * as T from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {RoomEnvironment} from 'three/addons/environments/RoomEnvironment.js';
const $=id=>document.getElementById(id),stage=$('stage'),panel=$('panel');
const mobile=matchMedia('(max-width:760px)');
function syncPanel(){panel.hidden=mobile.matches;$('panelToggle').setAttribute('aria-expanded',String(!panel.hidden))}
syncPanel();mobile.addEventListener('change',syncPanel);
$('panelToggle').onclick=()=>{panel.hidden=!panel.hidden;$('panelToggle').setAttribute('aria-expanded',String(!panel.hidden))};
const dialog=document.querySelector('dialog');
$('plate').onclick=()=>dialog.showModal();$('close').onclick=()=>dialog.close();
$('full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen();
const renderer=new T.WebGLRenderer({antialias:true,alpha:true});
renderer.setPixelRatio(Math.min(devicePixelRatio,2));renderer.localClippingEnabled=true;
renderer.toneMapping=T.ACESFilmicToneMapping;stage.append(renderer.domElement);
const scene=new T.Scene(),env=new T.PMREMGenerator(renderer),room=new RoomEnvironment();
scene.environment=env.fromScene(room,.04).texture;room.dispose();env.dispose();
const light=new T.DirectionalLight(0xfff7eb,1.65);light.position.set(2,4,3);scene.add(light);
const camera=new T.PerspectiveCamera(34,1,.005,60),controls=new OrbitControls(camera,renderer.domElement);
controls.enableDamping=true;controls.minDistance=.09;controls.maxDistance=9;
const bounds=new T.Box3(),center=new T.Vector3(),size=new T.Vector3(),plane=new T.Plane(new T.Vector3(0,-1,0),1);
const groups=Array.from({length:8},()=>[]),materials=new Set();
const names=['Bancada','Palancas y ejes','Zapatas y forros','Actuador hidráulico','Interior del actuador','Bielas y retenedores','Placa Johnson','Herrajes'];
const colors=['#afbd9d','#b9cddf','#ffd45b','#5cc7d5','#ef9885','#ba99e6','#efb551','#99acbd'];
let view='persp',ready=false;
function frame(next=view){
 if(!ready)return;view=next;
 const direction={persp:[1.3,.95,1.25],top:[0,1,.0001],front:[1,0,0]}[view];
 const radius=size.length()/2;
 const fov=T.MathUtils.degToRad(camera.fov)/2;
 const dist=radius/Math.sin(Math.min(fov,Math.atan(Math.tan(fov)*camera.aspect)))*.97;
 controls.target.copy(center);camera.position.copy(center).addScaledVector(new T.Vector3(...direction).normalize(),dist);
 controls.update();document.querySelectorAll('[data-camera]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.camera===view)));
}
function resize(){camera.aspect=stage.clientWidth/stage.clientHeight;camera.updateProjectionMatrix();renderer.setSize(stage.clientWidth,stage.clientHeight,false)}
new ResizeObserver(resize).observe(stage);resize();
const loader=new T.TextureLoader();
function texture(file,color){
 const tex=loader.load('/assets/'+file+'.jpg');tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.anisotropy=renderer.capabilities.getMaxAnisotropy();
 if(color)tex.colorSpace=T.SRGBColorSpace;return tex;
}
const skins=new Map();
function surface(mesh){
 const m=mesh.material;materials.add(m);m.side=T.DoubleSide;
 const key=m.name.startsWith('Fundici')?'fundicion':m.name.startsWith('Acero')?'acero':m.name.startsWith('Forro')?'forro':null;
 if(!key)return;
 if(!skins.has(key))skins.set(key,[texture(key,true),texture(key+'-relieve',false)]);
 [m.map,m.bumpMap]=skins.get(key);m.color.set(0xffffff);m.bumpScale=key==='acero'?.000025:.000075;
 m.metalness=key==='acero'?.76:key==='fundicion'?.34:.04;m.roughness=key==='acero'?.46:key==='fundicion'?.78:.9;
 const geom=mesh.geometry,pos=geom.attributes.position,norm=geom.attributes.normal,uv=new Float32Array(pos.count*2);
 for(let i=0;i<pos.count;i++){
  const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i),a=Math.abs(norm.getX(i)),b=Math.abs(norm.getY(i)),c=Math.abs(norm.getZ(i));
  uv[i*2]=(a>b&&a>c?z:x)*6;uv[i*2+1]=(b>=a&&b>c?z:y)*6;
 }
 geom.setAttribute('uv',new T.BufferAttribute(uv,2));m.needsUpdate=true;
}
function updateLayers(){
 const checks=[...$('layers').querySelectorAll('input')];checks.forEach((el,i)=>groups[i].forEach(mesh=>mesh.visible=el.checked));
 const n=checks.filter(el=>el.checked).length;$('count').textContent=n+' de '+groups.length+' visibles';$('all').disabled=n===groups.length;
}
function cut(){
 const value=Number($('slice').value);plane.constant=bounds.min.y+size.y*value/100;
 materials.forEach(m=>{m.clippingPlanes=value===100?[]:[plane];m.needsUpdate=true});
 $('level').textContent=value===100?'Completo':value+' %';$('cut').setAttribute('aria-pressed',String(value<100));
}
const modelLoader = new GLTFLoader();
const originalMesh = '/assets/TL250.glb';
async function loadModel() {
  try {
    const decoder = new DecompressionStream('brotli');
    const response = await fetch(originalMesh + '.br');
    if (!response.ok || !response.body) throw new Error('Modelo comprimido no disponible');
    const buffer = await new Response(response.body.pipeThrough(decoder)).arrayBuffer();
    return await modelLoader.parseAsync(buffer, '/assets/');
  } catch {
    return modelLoader.loadAsync(originalMesh);
  }
}
loadModel().then(gltf=>{
 scene.add(gltf.scene);bounds.setFromObject(gltf.scene);bounds.getCenter(center);bounds.getSize(size);
 gltf.scene.traverse(obj=>{if(obj.isMesh){groups[obj.userData.layer??0].push(obj);surface(obj)}});
 applyMotion=createBrakeMotion(gltf.scene,groups); $('motion').disabled=false;
 groups.forEach((meshes,i)=>{
 const label=document.createElement('label');label.innerHTML='<i></i><span>'+names[i]+' <em>'+meshes.length+'</em></span><input type="checkbox" checked>';
 label.firstChild.style.background=colors[i];label.querySelector('input').onchange=updateLayers;$('layers').append(label);
 });
 $('total').textContent='Teycysol · '+groups.flat().length+' elementos';ready=true;frame();updateLayers();cut();$('message').hidden=true;
}).catch(()=>{$('message').textContent='No se pudo cargar el modelo. Recarga la página.'});
$('fit').onclick=()=>frame();$('all').onclick=()=>{$('layers').querySelectorAll('input').forEach(el=>el.checked=true);updateLayers()};
$('wire').onchange=e=>materials.forEach(m=>m.wireframe=e.target.checked);
$('slice').oninput=()=>ready&&cut();$('cut').onclick=()=>{if(ready){$('slice').value=$('slice').value==='100'?50:100;cut()}};
document.querySelectorAll('[data-camera]').forEach(el=>el.onclick=()=>frame(el.dataset.camera));
let applyMotion, playing=false, started=0;
const motionButton=$('motion'), phase=$('motionPhase');
motionButton.onclick=()=>{
 playing=!playing;
 motionButton.setAttribute('aria-pressed',String(playing));
 phase.hidden=!playing;
 if(playing){
  started=performance.now();
  const jawCenter=new T.Vector3(.22,center.y,0);
  controls.target.copy(jawCenter);
  camera.position.copy(jawCenter).add(new T.Vector3(-1.28,.88,.56).multiplyScalar(Math.max(1,1/camera.aspect)));
  controls.update();
  document.querySelectorAll('[data-camera]').forEach(el=>el.setAttribute('aria-pressed','false'));
 }else{applyMotion(0);}
};
renderer.setAnimationLoop(now=>{
 if(playing){
  const t=((now-started)%7000)/1000;
  const progress=t<2.2?t/2.2:t<4?1:t<6.2?1-(t-4)/2.2:0;
  applyMotion((1-Math.cos(Math.PI*progress))/2);
  const label=t<2.2?'Abriendo':t<4?'Abierto':t<6.2?'Cerrando':'Cerrado';
  if(phase.textContent!==label)phase.textContent=label;
 }
 controls.update();renderer.render(scene,camera);
});
const documentsDialog=$('documents');
function showDrawing(){
 const selected=$('drawing').selectedOptions[0];
 const path='/planos/'+selected.value;
 $('docOpen').href=path;
 $('sheet').title=selected.textContent;
 $('sheet').src=path+'#view=Fit';
}
$('plans').onclick=()=>{documentsDialog.showModal();if(!$('sheet').hasAttribute('src'))showDrawing()};
$('drawing').onchange=showDrawing;
$('docClose').onclick=()=>documentsDialog.close();
