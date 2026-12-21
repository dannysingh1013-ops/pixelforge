import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js';

const canvas = document.querySelector('#pf-3d-bg');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
if (!canvas || reduceMotion.matches) {
  if (canvas) canvas.remove();
} else {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, innerWidth / innerHeight, 0.1, 100);
  camera.position.set(0, 0, 8);
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);

  const group = new THREE.Group();
  scene.add(group);
  const colors = [0x247dff, 0x845cff, 0xffae48];
  colors.forEach((color, index) => {
    const geometry = new THREE.IcosahedronGeometry(1.15 - index * 0.12, 2);
    const material = new THREE.MeshBasicMaterial({ color, wireframe: true, transparent: true, opacity: 0.13 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set((index - 1) * 2.6, index === 1 ? 0.3 : -0.25, -index * 0.5);
    mesh.rotation.set(index * 0.6, index * 0.9, index * 0.2);
    group.add(mesh);
  });
  const particles = new THREE.BufferGeometry();
  const points = new Float32Array(180 * 3);
  for (let i = 0; i < points.length; i += 3) {
    points[i] = (Math.random() - 0.5) * 13;
    points[i + 1] = (Math.random() - 0.5) * 8;
    points[i + 2] = (Math.random() - 0.5) * 5;
  }
  particles.setAttribute('position', new THREE.BufferAttribute(points, 3));
  group.add(new THREE.Points(particles, new THREE.PointsMaterial({ color: 0x78baff, size: 0.018, transparent: true, opacity: 0.42 })));

  let scrollTarget = 0;
  let scrollValue = 0;
  addEventListener('scroll', () => { scrollTarget = Math.min(scrollY / Math.max(innerHeight, 1), 3); }, { passive: true });
  addEventListener('resize', () => { camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

  const clock = new THREE.Clock();
  function frame() {
    const elapsed = clock.getElapsedTime();
    scrollValue += (scrollTarget - scrollValue) * 0.045;
    group.rotation.y = elapsed * 0.055 + scrollValue * 0.22;
    group.rotation.x = Math.sin(elapsed * 0.18) * 0.05 + scrollValue * 0.035;
    group.position.y = scrollValue * 0.42;
    camera.position.z = 8 - scrollValue * 0.22;
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  frame();
}
