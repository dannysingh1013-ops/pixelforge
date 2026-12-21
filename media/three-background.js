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
  // Three floating processing tiles echo the site's Optimize, Enhance and Studio tools.
  const tileGroup = new THREE.Group();
  [-1, 0, 1].forEach((position, index) => {
    const tile = new THREE.Mesh(
      new THREE.BoxGeometry(1.05, 1.05, 0.16),
      new THREE.MeshBasicMaterial({ color: colors[index], wireframe: true, transparent: true, opacity: 0.2 })
    );
    tile.position.set(position * 2.2, 1.6 - index * 0.35, -1.2);
    tile.rotation.set(0.4 + index * 0.15, -0.35 + index * 0.25, index * 0.18);
    tileGroup.add(tile);
  });
  group.add(tileGroup);
  const connector = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-3.1, 1.6, -1.15), new THREE.Vector3(0, 1.25, -1.15), new THREE.Vector3(3.1, .9, -1.15)]),
    new THREE.LineBasicMaterial({ color: 0x78baff, transparent: true, opacity: 0.16 })
  );
  group.add(connector);
  const temporalGroup = new THREE.Group();
  [0, 1, 2, 3].forEach((index) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.75 + index * 0.32, 0.008, 8, 96),
      new THREE.MeshBasicMaterial({ color: colors[index % colors.length], transparent: true, opacity: 0.12 - index * 0.018 })
    );
    ring.rotation.set(0.7 + index * 0.08, index * 0.32, index * 0.2);
    ring.position.set(0, -0.5 + index * 0.05, -2.2 - index * 0.2);
    temporalGroup.add(ring);
  });
  group.add(temporalGroup);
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
    tileGroup.rotation.z = Math.sin(elapsed * 0.22) * 0.035;
    tileGroup.position.x = Math.sin(elapsed * 0.16) * 0.08;
    temporalGroup.rotation.z = elapsed * 0.018 + scrollValue * 0.12;
    temporalGroup.rotation.x = Math.sin(elapsed * 0.11) * 0.04;
    camera.position.z = 8 - scrollValue * 0.22;
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  frame();
}
