// Rebuild with npm run build:plans. Render directly to visible canvases without copying frames.
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function sculpture(index) {
  const group = new T.Group();
  const metal = new T.ShaderMaterial({
    uniforms: { tint: {value: new T.Vector3(...[[.68,.8,1],[.88,.89,1],[.78,1,.84]][index])} },
    vertexShader: `varying vec3 n;
      void main(){n=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 n; uniform vec3 tint;
      void main(){
        vec3 N=normalize(n), R=reflect(vec3(0,0,-1),N);
        float a=dot(R,normalize(vec3(.52,.85,.24)));
        float key=smoothstep(.64,.74,a);
        float strip=1.-smoothstep(.03,.09,abs(a+.58));
        float rim=pow(1.-abs(N.z),3.);
        float glow=.035+.28*pow(max(0.,a),3.)+.62*key+.5*strip+.76*rim
          +.36*pow(max(0.,R.z),16.)+.36*pow(max(0.,-R.x),12.);
        gl_FragColor=vec4(tint*glow+vec3(.16*key),1.);
      }`
  });
  function add(geo) {
    const mesh = new T.Mesh(geo, metal);
    group.add(mesh);
    return mesh;
  }
  if (!index) {
    const path = new T.Curve();
    path.getPoint = t => {
      const a=t*Math.PI*6;
      return new T.Vector3(.67*Math.cos(a),2.55*(t-.5),.67*Math.sin(a));
    };
    add(new T.TubeGeometry(path,200,.135,24,false));
    group.rotation.set(.34,.18,.84);
  } else if (index === 1) {
    const edges = new T.EdgesGeometry(new T.IcosahedronGeometry(1.07));
    const points = edges.attributes.position, seen = new Set();
    const sphere = new T.SphereGeometry(.09,20,14);
    const rod = new T.CylinderGeometry(.054,.054,1,20);
    for(let i=0;i<points.count;i+=2) {
      const a=new T.Vector3().fromBufferAttribute(points,i);
      const b=new T.Vector3().fromBufferAttribute(points,i+1);
      const bar=add(rod);
      bar.position.lerpVectors(a,b,.5);
      bar.scale.y=a.distanceTo(b);
      bar.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),b.clone().sub(a).normalize());
      for(const v of [a,b]) {
        const key=v.toArray().join();
        if (!seen.has(key)) add(sphere).position.copy(v);
        seen.add(key);
      }
    }
    // Bake the fixed struts and joints into one draw call.
    const parts=group.children.map(mesh=>{
      mesh.updateMatrix();
      return mesh.geometry.clone().applyMatrix4(mesh.matrix);
    });
    group.clear();
    add(mergeGeometries(parts));
    group.rotation.set(.33,.24,-.22);
  } else {
    add(new T.TorusKnotGeometry(.69,.148,220,24,2,3));
    group.rotation.set(.35,-.43,.65);
  }
  return group;
}

function init() {
  const camera=new T.OrthographicCamera(-1.25,1.25,1.25,-1.25,.1,10);
  camera.position.z=5;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  document.querySelectorAll(':is(#web-pro,#cards) .sb-card').forEach((card,index)=>{
    const scene=new T.Scene(), pivot=new T.Group();
    scene.add(pivot);
    pivot.add(sculpture(index));
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=480;
    canvas.className='plan-model';
    canvas.setAttribute('aria-hidden','true');
    const gl=canvas.getContext('webgl2',{alpha:true,antialias:true});
    if (!gl) return; // Keep the static model on unsupported devices.
    const renderer=new T.WebGLRenderer({canvas,context:gl,alpha:true,antialias:true});
    const size=Math.min(480,Math.ceil(244*devicePixelRatio));
    renderer.setSize(size,size,false);
    let x=0,y=0,yaw=0,phase=0,frame=0,last=0,visible=false;
    function draw(now){
      const dt=last ? Math.min((now-last)/1000,.08) : 0;
      last=now;
      const ease=1-Math.exp(-10*dt);
      phase=(phase+dt*Math.PI/8)%(2*Math.PI);
      pivot.rotation.x+=(x-pivot.rotation.x)*ease;
      yaw+=(y-yaw)*ease;
      pivot.rotation.y=phase+yaw;
      renderer.render(scene,camera);
      frame=requestAnimationFrame(draw);
    }
    function sync(){
      if(visible && !document.hidden && !reduced.matches){
        if(!frame) frame=requestAnimationFrame(draw);
      } else {
        cancelAnimationFrame(frame);
        frame=last=x=y=yaw=0;
        pivot.rotation.set(0,phase,0);
        if(visible && !document.hidden) renderer.render(scene,camera);
      }
    }
    card.querySelector('img.plan-model').replaceWith(canvas);
    new IntersectionObserver(([entry])=>{
      visible=entry.isIntersecting;
      sync();
    }).observe(canvas);
    document.addEventListener('visibilitychange',sync);
    reduced.addEventListener('change',sync);
    function aim(pitch,yawTarget){
      x=pitch;
      y=yawTarget;
    }
    card.addEventListener('pointermove',e=>{
      if(reduced.matches) return;
      const box=card.getBoundingClientRect();
      if(e.pointerType==='touch' && e.clientY-box.top>210) return;
      aim((e.clientY-box.top-90)/240,((e.clientX-box.left)/box.width-.5)*Math.PI);
    });
    for(const event of ['pointerleave','pointercancel']) card.addEventListener(event,()=>aim(0,0));
    card.addEventListener('pointerup',e=>{if(e.pointerType==='touch') aim(0,0)});
  });
}
const pricing=document.querySelector('#web-pro,#cards');
const observer=new IntersectionObserver(entries=>{
  if(entries.some(e=>e.isIntersecting)){observer.disconnect();init()}
},{rootMargin:'350px'});
observer.observe(pricing);
