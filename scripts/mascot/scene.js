// Rax, Corprax's mascot: a fluffy raven chick (Corvus corax), modelled in 3D and photographed frame by frame into
// src/assets/images/rax.webp by scripts/mascot/render.mjs. The moves and their frame counts match src/lib/mascot.ts
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const SIZE = 336;
const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
renderer.setSize(SIZE, SIZE);
renderer.setClearColor(0, 0);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;
const light = (c, i, x, y, z) => {
  const l = new THREE.DirectionalLight(c, i);
  l.position.set(x, y, z);
  scene.add(l);
  return l;
};
const key = light('#fff3e2', 3.2, 3, 6, 6);
key.castShadow = true;
key.shadow.mapSize.set(1024, 1024);
Object.assign(key.shadow.camera, { left: -3, right: 3, top: 4, bottom: -2 });
key.shadow.bias = -0.002;
key.shadow.normalBias = 0.05;
light('#9cc4ff', 2.6, -4, 4, -4);
light('#9cc4ff', 1.6, 4, 3, -5);
const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 50);
camera.position.set(0, 2.5, 13.3);
camera.lookAt(0, 1.98, 0);

let seed = 7;
const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const std = (color, o = {}) => new THREE.MeshPhysicalMaterial({ color, roughness: 0.5, ...o });
const mesh = (g, m, parent, p = [0, 0, 0], s = [1, 1, 1]) => {
  const x = new THREE.Mesh(g, m);
  x.position.set(...p);
  x.scale.set(...s);
  x.castShadow = x.receiveShadow = true;
  parent.add(x);
  return x;
};
const group = (parent, p = [0, 0, 0]) => {
  const g = new THREE.Group();
  g.position.set(...p);
  parent.add(g);
  return g;
};
const ball = new THREE.SphereGeometry(1, 48, 32);

// Down feathers over an ellipsoid: thousands of thin tufts, lit as the surface under them so it looks soft
const tuft = new THREE.ConeGeometry(0.022, 1, 4, 1);
tuft.translate(0, 0.5, 0);
tuft.attributes.normal.array.forEach((_, i, a) => (a[i] = i % 3 === 1 ? 1 : 0));
const furMat = new THREE.MeshStandardMaterial({ roughness: 0.85 });
function furry(parent, radii, count, length, colourAt, skip) {
  // The skin under it, coloured as the feathers over it
  const skin = ball.clone();
  const p = skin.attributes.position;
  skin.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => new THREE.Color(colourAt(new THREE.Vector3().fromBufferAttribute(p, i))).toArray()).flat(), 3));
  mesh(skin, std('#ffffff', { roughness: 0.9, vertexColors: true }), parent, [0, 0, 0], radii.map((r) => r * 0.98));
  const fur = new THREE.InstancedMesh(tuft, furMat, count);
  const m = new THREE.Matrix4();
  const up = new THREE.Vector3(0, 1, 0);
  let n = 0;
  while (n < count) {
    const d = new THREE.Vector3(rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1);
    if (d.length() > 1 || d.length() < 0.1) continue;
    d.normalize();
    if (skip?.(d)) continue;
    const at = new THREE.Vector3(d.x * radii[0], d.y * radii[1], d.z * radii[2]);
    const dir = new THREE.Vector3(d.x / radii[0], d.y / radii[1], d.z / radii[2]).normalize();
    dir.add(new THREE.Vector3((rand() - 0.5) * 0.5, -0.55 + (rand() - 0.5) * 0.4, (rand() - 0.5) * 0.5)).normalize();
    m.compose(at, new THREE.Quaternion().setFromUnitVectors(up, dir), new THREE.Vector3(1, length * (0.7 + rand() * 0.6), 1));
    fur.setMatrixAt(n, m);
    fur.setColorAt(n, new THREE.Color(colourAt(d)).multiplyScalar(0.82 + rand() * 0.4));
    n++;
  }
  fur.castShadow = false;
  fur.receiveShadow = true;
  parent.add(fur);
}

const NAVY = '#1f4a9c';
const DEEP = '#12306b';
const CREAM = '#f3ead9';
const amber = std('#ffa51f', { roughness: 0.35, clearcoat: 0.5 });
const amberDark = std('#e58a10', { roughness: 0.4, clearcoat: 0.4 });

const rax = group(scene);
const torso = group(rax, [0, 1.16, 0]);
const body = group(torso);
furry(body, [0.8, 0.82, 0.74], 9000, 0.16, (d) => (d.z > 0.42 && Math.hypot(d.x, (d.y + 0.15) * 0.8) < 0.62 ? CREAM : NAVY));
const tail = group(torso, [0, -0.25, -0.66]);
tail.rotation.x = -0.75;
furry(tail, [0.3, 0.12, 0.42], 1200, 0.13, () => DEEP);

// Scarf
const wool = std('#f0412f', { roughness: 0.95, sheen: 1, sheenColor: new THREE.Color('#ff8a70') });
const scarf = group(torso, [0, 0.64, 0.08]);
const loop = mesh(new THREE.TorusGeometry(0.7, 0.2, 20, 64), wool, scarf);
loop.rotation.x = Math.PI / 2;
loop.scale.set(1.08, 1, 0.95);
const end = group(scarf, [0.4, -0.06, 0.74]);
end.rotation.z = 0.22;
mesh(new THREE.CapsuleGeometry(0.17, 0.4, 8, 20), wool, end, [0, -0.24, 0.05], [1, 1, 0.55]);

const head = group(torso, [0, 1.4, 0.02]);
furry(head, [1.0, 0.9, 0.9], 13000, 0.16, (d) => (d.z > 0.3 && Math.hypot(Math.abs(d.x) - 0.36, d.y - 0.02) < 0.38 ? CREAM : NAVY), (d) => d.z > 0.3 && Math.hypot((Math.abs(d.x) - 0.36) / 0.27, (d.y - 0.05) / 0.33) < 1);
const crest = [-0.35, 0, 0.35].map((a, i) => {
  const g = group(head, [a * 0.35, 0.82, 0.05]);
  g.rotation.set(-0.35, 0, -a * 1.5);
  furry(group(g, [0, 0.2, 0]), [0.09, i === 1 ? 0.36 : 0.27, 0.09], 420, 0.12, () => NAVY);
  return g;
});

// Eyes, with lids that close
const eyes = [-1, 1].map((s) => {
  const g = group(head, [s * 0.36, 0.03, 0.76]);
  g.rotation.y = s * 0.24;
  mesh(ball, std('#ffffff', { roughness: 0.15, clearcoat: 1 }), g, [0, 0, 0], [0.27, 0.31, 0.2]);
  const look = group(g);
  mesh(ball, std('#101a33', { roughness: 0.08, clearcoat: 1 }), look, [0, 0, 0.1], [0.19, 0.225, 0.125]);
  const shine = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false });
  mesh(ball, shine, look, [0.07, 0.09, 0.2], [0.062, 0.062, 0.03]);
  mesh(ball, shine, look, [-0.06, -0.08, 0.205], [0.03, 0.03, 0.015]);
  const lid = mesh(new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2), std(NAVY, { roughness: 0.8, side: THREE.DoubleSide }), g, [0, 0, 0.01], [0.3, 0.345, 0.27]);
  return { look, lid };
});

// Beak
const beak = group(head, [0, -0.17, 0.84]);
const cone = new THREE.SphereGeometry(1, 40, 28);
const top = cone.clone();
for (let i = 0, p = top.attributes.position; i < p.count; i++) {
  const z = Math.max(0, p.getZ(i));
  p.setXYZ(i, p.getX(i) * (1 - z * 0.55), p.getY(i) * (1 - z * 0.45) - z * z * 0.35, p.getZ(i));
}
top.computeVertexNormals();
mesh(top, amber, beak, [0, 0.03, 0], [0.22, 0.15, 0.42]);
const jaw = group(beak, [0, -0.06, 0]);
mesh(top, amberDark, jaw, [0, -0.02, 0], [0.17, 0.085, 0.3]);

// Wings and legs, hung from their joints
const wings = [-1, 1].map((s) => {
  const g = group(torso, [s * 0.72, 0.38, 0]);
  furry(group(g, [s * 0.1, -0.42, 0]), [0.17, 0.52, 0.36], 3000, 0.15, (d) => (d.y < -0.35 ? DEEP : NAVY));
  return g;
});
const legs = [-1, 1].map((s) => {
  const g = group(rax, [s * 0.32, 0.5, 0]);
  mesh(new THREE.CapsuleGeometry(0.085, 0.36, 6, 16), amberDark, g, [0, -0.2, 0]);
  const foot = group(g, [0, -0.43, 0.02]);
  for (const a of [-0.5, 0, 0.5]) {
    const toe = mesh(new THREE.CapsuleGeometry(0.075, 0.24, 6, 16), amber, foot, [Math.sin(a) * 0.17, 0, Math.cos(a) * 0.17]);
    toe.rotation.set(Math.PI / 2, 0, -a);
  }
  return { g, foot };
});

const T = Math.PI * 2;
const bump = (t, at, w) => Math.max(0, 1 - Math.abs(t - at) / w);
const ease = (x) => x * x * (3 - 2 * x);
function rest() {
  rax.position.set(0, 0, 0);
  rax.rotation.set(0, 0, 0);
  rax.scale.set(1, 1, 1);
  torso.position.y = 1.16;
  torso.rotation.set(0, 0, 0);
  body.scale.set(1, 1, 1);
  head.rotation.set(0, 0, 0);
  head.position.set(0, 1.4, 0.02);
  end.rotation.set(0, 0, 0.22);
  jaw.rotation.x = 0.06;
  tail.rotation.x = -0.75;
  crest.forEach((c) => (c.rotation.x = -0.35));
  wings.forEach((w, i) => w.rotation.set(0, 0, i ? 0.12 : -0.12));
  legs.forEach((l) => (l.g.rotation.set(0, 0, 0), l.g.position.setY(0.5), l.foot.rotation.set(0, 0, 0)));
  look(0, 0);
  blink(0);
}
const look = (x, y) => eyes.forEach((e) => e.look.position.set(x * 0.075, y * 0.08, 0));
// 0 open, 1 shut
const blink = (n) => eyes.forEach((e) => ((e.lid.visible = n > 0.02), (e.lid.rotation.x = -1.35 + n * 2.75)));

const MOVES = {
  // Standing: breathes, blinks, glances to each side
  idle: (t) => {
    const b = Math.sin(t * T * 2);
    body.scale.set(1 + b * 0.012, 1 + b * 0.02, 1 + b * 0.012);
    head.position.y += b * 0.02;
    const side = ease(bump(t, 0.36, 0.14)) - ease(bump(t, 0.7, 0.14));
    look(side, 0);
    head.rotation.set(0, side * 0.35, -side * 0.08);
    blink(Math.max(bump(t, 0.1, 0.07), bump(t, 0.9, 0.07)));
  },
  // Waddling to the right, turned a little to us
  walk: (t) => {
    const s = Math.sin(t * T);
    rax.rotation.y = 0.95;
    rax.rotation.z = 0;
    torso.rotation.set(0.06, s * 0.12, s * 0.13);
    torso.position.y += Math.abs(Math.cos(t * T)) * 0.12;
    head.rotation.set(0.02, -0.3 - s * 0.1, -s * 0.1);
    legs.forEach((l, i) => {
      const p = t * T + (i ? Math.PI : 0);
      l.g.rotation.x = -Math.sin(p) * 1.05;
      l.g.position.y = 0.5 + Math.max(0, Math.cos(p)) * 0.2;
      l.foot.rotation.x = Math.sin(p) * 0.5;
    });
    wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * (0.22 + Math.abs(s) * 0.16)));
    end.rotation.x = -0.15 + s * 0.2;
    crest.forEach((c) => (c.rotation.x = -0.45 - Math.abs(s) * 0.15));
  },
  // A happy hop, wings out and beak open
  hop: (t) => {
    const up = t > 0.22 && t < 0.8 ? Math.sin(((t - 0.22) / 0.58) * Math.PI) : 0;
    const squash = bump(t, 0.13, 0.13) + bump(t, 0.87, 0.12);
    rax.position.y = up * 0.42;
    rax.scale.set(1 + squash * 0.09, 1 - squash * 0.13, 1 + squash * 0.09);
    wings.forEach((w, i) => (w.rotation.z = (i ? 1 : -1) * (0.12 + up * (1.55 + Math.sin(t * T * 3) * 0.35))));
    jaw.rotation.x = 0.06 + up * 0.55;
    head.rotation.x = -up * 0.14;
    legs.forEach((l) => (l.g.rotation.x = up * 0.45));
    crest.forEach((c) => (c.rotation.x = -0.35 + up * 0.4));
    look(0, 0.35);
  },
  // Watching what's typed below: leans over and reads along
  read: (t) => {
    torso.rotation.x = 0.1;
    const s = Math.sin(t * T);
    head.rotation.set(0.3, s * 0.2, 0.05);
    look(s, -0.9);
    blink(bump(t, 0.5, 0.09));
  },
  // Thinking: head tilted, eyes up, a wing to the chin
  think: (t) => {
    const s = Math.sin(t * T);
    head.rotation.set(-0.08, 0.2, 0.2 + s * 0.05);
    look(0.7, 0.8);
    wings[0].rotation.set(-1.75 + s * 0.06, 0.2, 0.55);
    legs[1].foot.rotation.x = -Math.max(0, Math.sin(t * T * 2)) * 0.4;
    blink(bump(t, 0.75, 0.09));
  },
};
window.shoot = (move, t) => {
  rest();
  MOVES[move](t);
  renderer.render(scene, camera);
  return renderer.domElement.toDataURL('image/png');
};
window.ready = true;
