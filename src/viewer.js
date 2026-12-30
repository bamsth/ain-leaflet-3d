// 고친 뒤: npm i --no-save three@0.187.0 esbuild && npx esbuild src/viewer.js --bundle --minify --format=esm --outfile=lib/viewer.js
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
const $=id=>document.getElementById(id),info=await (await fetch('assets/folds.json')).json(),N=info.steps;
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const lerp=(a,b,t)=>a+(b-a)*t,at=(arr,t)=>{const f=t*N,i=Math.min(N-1,Math.floor(f));return lerp(arr[i],arr[i+1],f-i)};
let t=0,goal=null,flip=0,flipGoal=0,dirty=true;
const DIR=new THREE.Vector3(0,1,.46).normalize();
const tl=new THREE.TextureLoader(),gl=new GLTFLoader();
async function stage(n){
  const el=$('s'+n),msg=Object.assign(document.createElement('div'),{className:'msg',textContent:'불러오는 중'});el.append(msg);
  try{
    const r=new THREE.WebGLRenderer({antialias:true,alpha:true});
    r.setPixelRatio(Math.min(devicePixelRatio,2));r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFShadowMap;
    const sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(28,1,.1,100);
    sc.add(new THREE.HemisphereLight(0xffffff,0xe6d8cb,1.75));
    const sun=new THREE.DirectionalLight(0xfffaf4,1.35);sun.position.set(-3,6,-1.5);sun.castShadow=true;sun.shadow.mapSize.set(2048,2048);
    Object.assign(sun.shadow.camera,{left:-3.2,right:3.2,top:3.2,bottom:-3.2,near:1,far:14});sun.shadow.radius=5;sun.shadow.bias=-.0004;sun.shadow.normalBias=.012;sc.add(sun);
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(30,30),new THREE.ShadowMaterial({color:0x4a3527,opacity:.3}));
    floor.rotation.x=-Math.PI/2;floor.position.y=-.004;floor.receiveShadow=true;sc.add(floor);
    const [g,...tx]=await Promise.all([gl.loadAsync(`assets/fold${n}.glb`),...['in','out'].map(s=>tl.loadAsync(`assets/fold${n}-${s}.webp`))]);
    tx.forEach(x=>{x.colorSpace=THREE.SRGBColorSpace;x.flipY=false;x.anisotropy=r.capabilities.getMaxAnisotropy()});
    const pivot=new THREE.Group(),meshes=[];pivot.add(g.scene);sc.add(pivot);
    g.scene.traverse(o=>{if(!o.isMesh)return;meshes.push(o);o.castShadow=o.receiveShadow=true;o.frustumCulled=false;
      const m=o.name.match(/in$|out$/);o.material=new THREE.MeshStandardMaterial({map:m?tx[m[0]==='in'?0:1]:null,color:m?0xffffff:0xeeeae4,roughness:.75,side:m?THREE.FrontSide:THREE.DoubleSide})});
    el.append(r.domElement);msg.remove();
    const oc=new OrbitControls(cam,r.domElement);oc.enableZoom=oc.enablePan=false;oc.enableDamping=!calm;oc.maxPolarAngle=1.5;r.domElement.style.touchAction='pan-y';
    oc.addEventListener('change',()=>dirty=true);
    const home=()=>{cam.position.copy(DIR).multiplyScalar(9);oc.target.set(0,0,0);oc.update()};home();
    const size=()=>{const w=el.clientWidth,h=el.clientHeight;r.setSize(w,h,false);cam.aspect=w/h;dirty=true};new ResizeObserver(size).observe(el);size();
    return{home,oc,draw(){
      const f=t*N,i=Math.min(N-1,Math.floor(f)),k=f-i;
      for(const m of meshes){const a=m.morphTargetInfluences;a.fill(0);if(i>0)a[i-1]=1-k;a[i]=k}
      const h=at(info[n].h,t);g.scene.position.y=-h/2;pivot.position.y=h/2+Math.sin(flip*Math.PI)*1.1*at(info[n].w,t)/2;pivot.rotation.z=flip*Math.PI;
      // 두 장을 같은 배율로 보여 주려고 4단 폭을 기준으로 거리를 정한다
      const w=lerp(1.9,at(info[4].w,t)+.35,Math.min(1,t*1.6)),tan=Math.tan(cam.fov*Math.PI/360),d=Math.max(w/(2*tan*cam.aspect),2.3/(2*tan))+.2+Math.max(at(info[3].h,t),at(info[4].h,t))*1.6;
      const v=cam.position.clone().sub(oc.target);cam.position.copy(oc.target).add(v.setLength(d));cam.updateProjectionMatrix();r.render(sc,cam);
      $('w'+n).textContent=`${t<.004?'접은 폭 100':t>.996?'펼친 폭 '+(n===3?297:400):'지금 폭 '+Math.round(at(info[n].w,t)*100)}mm`}};
  }catch(e){console.error(e);msg.textContent='3D를 불러오지 못했습니다. 아래 그림을 봐 주세요.'}
}
const st=(await Promise.all([stage(3),stage(4)])).filter(Boolean);
const bar=$('t'),play=$('play');
const label=()=>play.textContent=(goal??t)>.5?'접어 보기':'펴 보기';
bar.oninput=()=>{goal=null;t=bar.value/1000;dirty=true;label()};
play.onclick=()=>{goal=(goal??t)>.5?0:1;if(calm){t=goal;goal=null;bar.value=t*1000}dirty=true;label()};
$('flip').onclick=e=>{flipGoal=1-flipGoal;if(calm)flip=flipGoal;e.currentTarget.setAttribute('aria-pressed',flipGoal===1);dirty=true};
$('home').onclick=()=>{goal=calm?null:0;if(calm){t=0;bar.value=0}flipGoal=0;$('flip').setAttribute('aria-pressed',false);if(calm)flip=0;st.forEach(s=>s.home());dirty=true;label()};
let last=performance.now();
function tick(now){const dt=Math.min(.05,(now-last)/1000);last=now;
  if(goal!==null){const s=dt/3.4;t=goal>t?Math.min(goal,t+s):Math.max(goal,t-s);bar.value=t*1000;if(t===goal)goal=null;dirty=true;label()}
  if(flip!==flipGoal){const s=dt/.9;flip=flipGoal>flip?Math.min(1,flip+s):Math.max(0,flip-s);dirty=true}
  st.forEach(s=>s.oc.update());if(dirty){dirty=false;st.forEach(s=>s.draw())}requestAnimationFrame(tick)}
window.__set=(a,b=0)=>{goal=null;t=a;flip=flipGoal=b;bar.value=a*1000;dirty=true;label()};
requestAnimationFrame(tick);document.documentElement.dataset.ready=st.length;
