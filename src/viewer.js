// 고친 뒤: npm i --no-save three@0.187.0 esbuild && npx esbuild src/viewer.js --bundle --minify --format=esm --target=safari15 --outfile=lib/app.js
import * as THREE from 'three';
import {GLTFLoader} from 'three/examples/jsm/loaders/GLTFLoader.js';
import {OrbitControls} from 'three/examples/jsm/controls/OrbitControls.js';
// 자료를 바꿔 올릴 때 index.html의 v 숫자를 올린다. 폰에 남은 이전 파일과 섞이면 화면이 빈다
const V=new URL(import.meta.url).searchParams.get('v')||'0',small=matchMedia('(pointer:coarse),(max-width:760px)').matches;
const $=id=>document.getElementById(id),info=await (await fetch('assets/folds.json?v='+V)).json(),N=info.steps;
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;
const lerp=(a,b,t)=>a+(b-a)*t,at=(arr,t)=>{const f=t*N,i=Math.min(N-1,Math.floor(f));return lerp(arr[i],arr[i+1],f-i)};
let t=0,goal=null,flip=0,flipGoal=0,up=0,upGoal=0,dirty=true,lead=0,side=false,st=[];
const soft=x=>x*x*(3-2*x),LIE=new THREE.Vector3(0,1,.46).normalize(),UP=new THREE.Vector3(0,.34,1).normalize();
const both=(n,k)=>lerp(at(info[n].lie[k],t),at(info[n].up[k],t),soft(up));
const tl=new THREE.TextureLoader(),gl=new GLTFLoader();
// 통신이 잠깐 끊기면 다시 받는다
const get=async(l,u,left=3)=>{try{return await l.loadAsync(u)}catch(e){if(!left)throw e;await new Promise(r=>setTimeout(r,500));return get(l,u,left-1)}};
// 접힘 단계를 그래픽 장치에 통째로 올리지 않고 여기서 섞는다(폰에서 가볍고 안정적)
function frames(o){const g=o.geometry,out={};for(const k of ['position','normal']){const b=g.attributes[k];b.setUsage(THREE.DynamicDrawUsage);
  out[k]=[b.array.slice(),...g.morphAttributes[k].map(d=>d.array.map((v,i)=>v+b.array[i]))]}
  g.morphAttributes={};o.morphTargetInfluences=undefined;o.morphTargetDictionary=undefined;return out}
function blend(ms,mix){const on=mix.filter(m=>m[1]>0);for(const m of ms)for(const k of ['position','normal']){const at=m.geometry.attributes[k],a=at.array,F=m.userData.f[k];a.fill(0);
  for(const [j,w] of on){const f=F[j];for(let i=0;i<a.length;i++)a[i]+=f[i]*w}at.needsUpdate=true}}
async function stage(n){
  const el=$('s'+n),msg=Object.assign(document.createElement('div'),{className:'msg',textContent:'불러오는 중'});el.append(msg);
  const still=()=>{el.querySelector('canvas')?.remove();msg.innerHTML=`<img src="assets/fold${n}-in-m.webp?v=${V}" alt="${n}단 안쪽 면"><p>3D가 열리지 않아 그림으로 보여 드립니다.</p>`;el.append(msg)};
  try{
    const r=new THREE.WebGLRenderer({antialias:true,alpha:true});
    r.setPixelRatio(Math.min(devicePixelRatio,2));r.shadowMap.enabled=true;r.shadowMap.type=THREE.PCFShadowMap;
    const sc=new THREE.Scene(),cam=new THREE.PerspectiveCamera(28,1,.1,100);
    sc.add(new THREE.HemisphereLight(0xffffff,0xeee4da,2));
    const sun=new THREE.DirectionalLight(0xfffaf4,1.35);sun.position.set(-3,6,-1.5);sun.castShadow=true;sun.shadow.mapSize.setScalar(small?1024:2048);
    Object.assign(sun.shadow.camera,{left:-3.2,right:3.2,top:3.2,bottom:-3.2,near:1,far:14});sun.shadow.radius=5;sun.shadow.bias=-.0004;sun.shadow.normalBias=.012;sc.add(sun);
    const floor=new THREE.Mesh(new THREE.PlaneGeometry(30,30),new THREE.ShadowMaterial({color:0x26302f,opacity:.3}));
    floor.rotation.x=-Math.PI/2;floor.position.y=-.004;floor.receiveShadow=true;sc.add(floor);
    const [g,...tx]=await Promise.all([get(gl,`assets/fold${n}.glb?v=${V}`),...['in','out'].map(s=>get(tl,`assets/fold${n}-${s}${small?'-m':''}.webp?v=${V}`))]);
    tx.forEach(x=>{x.colorSpace=THREE.SRGBColorSpace;x.flipY=false;x.anisotropy=r.capabilities.getMaxAnisotropy()});
    const tilt=new THREE.Group(),pivot=new THREE.Group(),meshes=[];pivot.add(g.scene);tilt.add(pivot);sc.add(tilt);
    g.scene.traverse(o=>{if(!o.isMesh)return;o.userData.f=frames(o);meshes.push(o);o.castShadow=o.receiveShadow=true;o.frustumCulled=false;
      const m=o.name.match(/in$|out$/);o.material=new THREE.MeshStandardMaterial({map:m?tx[m[0]==='in'?0:1]:null,color:m?0xffffff:0xeeeae4,roughness:.75,side:m?THREE.FrontSide:THREE.DoubleSide})});
    el.append(r.domElement);msg.remove();r.domElement.addEventListener('webglcontextlost',still);
    const oc=new OrbitControls(cam,r.domElement);oc.enableZoom=oc.enablePan=false;oc.enableDamping=!calm;oc.maxPolarAngle=1.5;
    oc.addEventListener('start',()=>lead=n);
    // 한쪽을 돌리면 다른 쪽도 같은 방향을 보게 한다
    oc.addEventListener('change',()=>{dirty=true;if(lead===n)for(const o of st)if(o.n!==n){const c=o.oc.object;c.position.copy(cam.position).sub(oc.target).setLength(c.position.distanceTo(o.oc.target)).add(o.oc.target);c.lookAt(o.oc.target)}if(lead)side=true});
    const home=()=>{lead=0;const u=soft(up);oc.target.set(0,u*.98,0);cam.position.copy(LIE).lerp(UP,u).setLength(9).add(oc.target);oc.update()};home();
    const size=()=>{const w=el.clientWidth,h=el.clientHeight;r.setSize(w,h,false);cam.aspect=w/h;dirty=true};new ResizeObserver(size).observe(el);size();
    return{n,home,oc,draw(){
      const f=t*N,i=Math.min(N-1,Math.floor(f)),k=f-i;
      const u0=soft(up);blend(meshes,[[i,(1-k)*(1-u0)],[i+1,k*(1-u0)],[N+1+i,(1-k)*u0],[N+2+i,k*u0]]);
      const h=both(n,'h'),q=soft(up)*Math.PI/2,f2=soft(flip)*Math.PI;g.scene.position.y=-h/2;pivot.rotation.z=f2;tilt.rotation.x=q;
      tilt.position.y=1.05*Math.sin(q)+Math.cos(q)*(h/2+Math.sin(f2)*.55*both(n,'w'));
      // 크기 비교가 아니라 모양을 보는 화면이라, 각자 칸에 꽉 차게 거리를 정한다
      const u=soft(up),w=both(n,'w')*1.06+.12,tan=Math.tan(cam.fov*Math.PI/360),d=Math.max(w/(2*tan*cam.aspect),lerp(2.2,2.45,u)/(2*tan))+.2+both(n,'h')*lerp(1.6,.6,u);
      const v=cam.position.clone().sub(oc.target);cam.position.copy(oc.target).add(v.setLength(d));cam.updateProjectionMatrix();
      // 세웠을 때는 빛이 보는 쪽을 따라와 뒷면도 밝게 보인다
      const az=oc.getAzimuthalAngle()*u,lx=lerp(-3,-1.3,u),lz=lerp(-1.5,5,u);sun.position.set(lx*Math.cos(az)+lz*Math.sin(az),lerp(6,5.5,u),lz*Math.cos(az)-lx*Math.sin(az));
      r.render(sc,cam);}};
  }catch(e){console.error(e);still()}
}
st=(await Promise.all([stage(3),stage(4)])).filter(Boolean);
const bar=$('t'),play=$('play');
const label=()=>play.textContent=(goal??t)>.5?'접어 보기':'펴 보기';
bar.oninput=()=>{goal=null;t=bar.value/1000;dirty=true;label()};
play.onclick=()=>{goal=(goal??t)>.5?0:1;if(calm){t=goal;goal=null;bar.value=t*1000}dirty=true;label()};
// 세운 채 끌어서 뒤로 돌아가면 '뒤'가 켜진다
const press=()=>{const back=!!flipGoal!==(!!upGoal&&!!st[0]&&Math.abs(st[0].oc.getAzimuthalAngle())>Math.PI/2);for(const [id,on] of [['lie',!upGoal],['up',upGoal],['front',!back],['back',back]])$(id).setAttribute('aria-pressed',!!on)};
const pose=v=>{upGoal=v;if(calm)up=v;st.forEach(s=>s.home());dirty=true;press()},face=v=>{flipGoal=v;if(calm)flip=v;st.forEach(s=>s.home());dirty=true;press()};
$('lie').onclick=()=>pose(0);$('up').onclick=()=>pose(1);$('front').onclick=()=>face(0);$('back').onclick=()=>face(1);
let last=performance.now();
function tick(now){const dt=Math.min(.05,(now-last)/1000);last=now;
  if(goal!==null){const s=dt/3.4;t=goal>t?Math.min(goal,t+s):Math.max(goal,t-s);bar.value=t*1000;if(t===goal)goal=null;dirty=true;label()}
  if(flip!==flipGoal){const s=dt/.9;flip=flipGoal>flip?Math.min(1,flip+s):Math.max(0,flip-s);dirty=true}
  if(up!==upGoal){const s=dt/1.1;up=upGoal>up?Math.min(1,up+s):Math.max(0,up-s);st.forEach(s=>s.home());dirty=true}
  st.forEach(s=>s.oc.update());if(side){side=false;press()}if(dirty){dirty=false;st.forEach(s=>s.draw())}requestAnimationFrame(tick)}
window.__set=(a,b=0,c=0)=>{goal=null;t=a;flip=flipGoal=b;up=upGoal=c;bar.value=a*1000;st.forEach(s=>s.home());dirty=true;label();press()};
requestAnimationFrame(tick);document.documentElement.dataset.ready=st.length;
