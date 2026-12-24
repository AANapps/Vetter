import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { BoardState, CABLES, DEVICES, EARTH_BAR, EXISTING_WAYS, End, LOOSE_TERMINAL, NEUTRAL_BAR, SPARE_WAYS, WIRE_IDS, WireId, canTake, termExists, wireExists } from '../../lib/fuseBoard';

/**
 * The 3D picture of the fuse board job: a board on a plywood backing, its cover, the cable run and the garage socket.
 * It draws whatever BoardState says and reports what's under the pointer; every rule lives in src/lib/fuseBoard.ts.
 * Everything is made here from simple shapes and drawn labels, so there are no model or image files to load.
 */

export type Pick =
  | { kind: 'term'; id: string }
  | { kind: 'wire'; id: WireId }
  | { kind: 'sheath'; end: End }
  | { kind: 'way'; way: number }
  | { kind: 'main' | 'cover' | 'toggle' | 'plate' | 'link' };

export type Tool = 'hand' | 'driver' | 'torque' | 'lock' | 'volt' | 'strip' | 'sleeve' | 'link' | 'mft';
export type View = 'job' | 'board' | 'socket';

// What each tool can be used on; anything else is looked through, so a wire in front never blocks a screw behind it
const REACH: Record<Tool, Pick['kind'][]> = {
  hand: ['wire', 'term', 'way', 'main', 'toggle', 'link'],
  driver: ['term', 'cover', 'plate'],
  torque: ['term'],
  lock: ['main'],
  volt: ['term'],
  strip: ['sheath'],
  sleeve: ['sheath'],
  link: ['term', 'link'],
  mft: ['term', 'plate'],
};

const BOARD = new THREE.Vector3(-1.25, 0.5, 0);
const SOCKET = new THREE.Vector3(3.15, -0.75, 0);
const wayX = (way: number) => 0.9 - (way - 1) * 0.34;
const barX = (i: number) => 0.8 - i * 0.25;
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const COLOURS = { brown: 0x6b3a1e, blue: 0x2563c9, copper: 0xc77b43, sheath: 0xb9bdc2, green: 0x3f9a46, steel: 0xc9ced4, plastic: 0xf1f2f0 };

const VIEWS: Record<View, { at: THREE.Vector3; from: THREE.Vector3 }> = {
  job: { at: v3(0.1, 0.05, 0), from: v3(0.4, 0.9, 10.8) },
  board: { at: v3(-1.2, 0.5, 0.3), from: v3(-1.05, 0.75, 6.3) },
  socket: { at: v3(3.15, -0.95, 0.4), from: v3(3.05, -0.6, 4.6) },
};

// ---------- Drawn surfaces ----------

function canvasTexture(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

const plywood = () =>
  canvasTexture(1024, 768, (c) => {
    c.fillStyle = '#d5b688';
    c.fillRect(0, 0, 1024, 768);
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 230; i++) {
      const y = rand() * 768;
      c.strokeStyle = `rgba(${rand() > 0.5 ? '139,96,51' : '236,208,164'},${0.05 + rand() * 0.16})`;
      c.lineWidth = 0.6 + rand() * 2.6;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(300, y + rand() * 36 - 18, 700, y + rand() * 36 - 18, 1024, y + rand() * 18 - 9);
      c.stroke();
    }
    for (const [x, y] of [[180, 610], [800, 120]]) {
      const g = c.createRadialGradient(x, y, 2, x, y, 26);
      g.addColorStop(0, 'rgba(96,58,26,.75)');
      g.addColorStop(1, 'rgba(96,58,26,0)');
      c.fillStyle = g;
      c.fillRect(x - 30, y - 30, 60, 60);
    }
  });

const label = (lines: [text: string, size: number, colour?: string][], w = 128, h = 160, back = '#f7f7f5') =>
  canvasTexture(w, h, (c) => {
    c.fillStyle = back;
    c.fillRect(0, 0, w, h);
    c.textAlign = 'center';
    c.textBaseline = 'top';
    const total = lines.reduce((n, [, size]) => n + size * 1.2, 0);
    let y = (h - total) / 2;
    for (const [text, size, colour] of lines) {
      c.fillStyle = colour ?? '#1f2937';
      c.font = `800 ${size}px Inter, system-ui, sans-serif`;
      c.fillText(text, w / 2, y, w - 6);
      y += size * 1.2;
    }
  });

// ---------- The scene ----------

interface Wire {
  root: THREE.Group;
  tube: THREE.Mesh;
  tip: THREE.Mesh;
  hit: THREE.Mesh;
  from: THREE.Vector3;
  end: THREE.Vector3;
  goal: THREE.Vector3;
  // Whether it's in a terminal, so it bends down or up into it
  seated: 'top' | 'bottom' | null;
  drawn: string;
}

export interface SceneEvents {
  // The pointer moved over something the tool can be used on, or off it
  onHover: (pick: Pick | null, x: number, y: number) => void;
  onUse: (pick: Pick | null) => void;
  // A wire was dragged and let go over a terminal, or over nothing
  onDrop: (wire: WireId, term: string | null) => void;
}

export function createBoardScene(canvas: HTMLCanvasElement, events: SceneEvents) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xdfe3e7);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = env;
  scene.environmentIntensity = 0.55;
  const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
  camera.position.copy(VIEWS.job.from);
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(VIEWS.job.at);
  controls.enableDamping = true;
  controls.dampingFactor = 0.12;
  controls.minDistance = 1.6;
  controls.maxDistance = 22;
  controls.minAzimuthAngle = -1.15;
  controls.maxAzimuthAngle = 1.15;
  controls.minPolarAngle = 0.5;
  controls.maxPolarAngle = 2.5;
  controls.screenSpacePanning = true;

  const sun = new THREE.DirectionalLight(0xfff4e2, 2.1);
  sun.position.set(-3.5, 6, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 5, bottom: -5, near: 1, far: 22 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  sun.shadow.radius = 5;
  scene.add(sun, new THREE.HemisphereLight(0xffffff, 0xb9b2a6, 0.45));

  const std = (color: number, roughness = 0.5, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });
  const M = {
    wall: std(0xe9e7e2, 0.95),
    case: std(0xf0f1f2, 0.42, 0.15),
    inside: std(0xd4d8dc, 0.5, 0.35),
    plastic: std(COLOURS.plastic, 0.45),
    dark: std(0x2a2f36, 0.55),
    red: std(0xc62828, 0.4),
    steel: std(COLOURS.steel, 0.28, 0.9),
    brass: std(0xd0a350, 0.3, 0.9),
    copper: std(COLOURS.copper, 0.32, 0.9),
    brown: std(COLOURS.brown, 0.5),
    blue: std(COLOURS.blue, 0.5),
    earth: std(COLOURS.green, 0.5),
    scorched: std(0x23365e, 0.8),
    sheath: std(COLOURS.sheath, 0.6),
    yellow: std(0xf2c521, 0.5),
    hit: new THREE.MeshBasicMaterial({ visible: false }),
  };
  // Green and yellow sleeving: stripes along the wire
  const stripes = canvasTexture(64, 16, (c) => {
    c.fillStyle = '#3f9a46';
    c.fillRect(0, 0, 64, 16);
    c.fillStyle = '#f2d021';
    c.fillRect(0, 0, 64, 6);
  });
  stripes.wrapS = stripes.wrapT = THREE.RepeatWrapping;
  const sleeved = std(0xffffff, 0.5, 0, { map: stripes });

  const targets: THREE.Object3D[] = [];
  const mesh = (geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, parent: THREE.Object3D = scene) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    parent.add(m);
    return m;
  };
  const box = (w: number, h: number, d: number, r = 0.02) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
  const pickable = <T extends THREE.Object3D>(o: T, pick: Pick) => {
    o.userData.pick = pick;
    targets.push(o);
    return o;
  };
  const hitBox = (w: number, h: number, d: number, x: number, y: number, z: number, pick: Pick, parent: THREE.Object3D) => {
    const m = mesh(new THREE.BoxGeometry(w, h, d), M.hit, x, y, z, parent);
    m.castShadow = m.receiveShadow = false;
    return pickable(m, pick);
  };
  const tube = (points: THREE.Vector3[], r: number, mat: THREE.Material, parent: THREE.Object3D = scene, segments = 40) =>
    mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0.35), segments, r, 12), mat, 0, 0, 0, parent);

  // The wall, with the plywood the board is fixed to
  mesh(new THREE.PlaneGeometry(40, 24), M.wall, 0, 0, -0.16);
  mesh(box(5.5, 4.3, 0.14, 0.03), new THREE.MeshStandardMaterial({ map: plywood(), roughness: 0.8 }), BOARD.x - 0.05, BOARD.y, -0.08);

  // ---------- Screws: a head with a cross slot, that turns and sinks as it's tightened ----------
  const screwGeo = new THREE.CylinderGeometry(0.052, 0.052, 0.04, 20).rotateX(Math.PI / 2);
  const slotGeo = new THREE.BoxGeometry(0.075, 0.013, 0.012);
  const screw = (x: number, y: number, z: number, parent: THREE.Object3D, mat: THREE.Material = M.steel) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    mesh(screwGeo, mat, 0, 0, 0, g);
    mesh(slotGeo, M.dark, 0, 0, 0.018, g);
    const cross = mesh(slotGeo, M.dark, 0, 0, 0.018, g);
    cross.rotation.z = Math.PI / 2;
    g.rotation.z = (x * 7 + y * 3) % 3;
    parent.add(g);
    return g;
  };

  // ---------- The board ----------
  const board = new THREE.Group();
  board.position.copy(BOARD);
  scene.add(board);
  const W = 4.1;
  const H = 3.1;
  const D = 0.95;
  mesh(box(W, H, 0.06), M.inside, 0, 0, 0.03, board);
  for (const [w, h, x, y] of [[W, 0.06, 0, H / 2], [W, 0.06, 0, -H / 2], [0.06, H, -W / 2, 0], [0.06, H, W / 2, 0]] as const) mesh(box(w, h, D), M.case, x, y, D / 2, board);
  // DIN rail
  mesh(box(3.5, 0.3, 0.05), M.steel, 0.05, 0, 0.12, board);
  mesh(box(3.5, 0.06, 0.09), M.steel, 0.05, 0.15, 0.14, board);
  mesh(box(3.5, 0.06, 0.09), M.steel, 0.05, -0.15, 0.14, board);

  const termAt = new Map<string, THREE.Vector3>(); // In the world
  const screws = new Map<string, THREE.Group>();
  const addTerm = (id: string, x: number, y: number, z: number, parent: THREE.Group, size = 0.2, mat: THREE.Material = M.steel) => {
    screws.set(id, screw(x, y, z, parent, mat));
    termAt.set(id, v3(x, y, z).add(parent.position));
    return hitBox(size, size, 0.12, x, y, z + 0.02, { kind: 'term', id }, parent);
  };
  // The neutral and earth bars
  const bar = (ids: string[], y: number, mat: THREE.Material, text: string, colour: string) => {
    mesh(box(2.15, 0.17, 0.16), mat, barX(3.5), y, 0.5, board);
    for (const x of [barX(0) + 0.17, barX(7) - 0.17]) mesh(box(0.12, 0.26, 0.46), M.plastic, x, y, 0.28, board);
    ids.forEach((id, i) => addTerm(id, barX(i), y, 0.59, board, 0.21));
    const strip = mesh(
      new THREE.PlaneGeometry(2.0, 0.1),
      new THREE.MeshStandardMaterial({
        roughness: 0.6,
        map: canvasTexture(1024, 52, (c) => {
          c.fillStyle = '#f7f7f5';
          c.fillRect(0, 0, 1024, 52);
          c.fillStyle = colour;
          c.font = '700 36px Inter, system-ui, sans-serif';
          c.textAlign = 'center';
          c.textBaseline = 'middle';
          ids.forEach((_, i) => c.fillText(i === 0 ? text : String(i), 1024 * (1 - (i + 0.5) / 8), 28));
        }),
      }),
      barX(3.5), y + (y > 0 ? 0.15 : -0.15), 0.56, board
    );
    strip.castShadow = false;
  };
  bar(EARTH_BAR, 1.08, M.brass, 'E', '#2f7d36');
  bar(NEUTRAL_BAR, -1.08, M.brass, 'N', '#1d4fa8');

  // The main switch
  const mainX = 1.45;
  mesh(box(0.66, 1.1, 0.52), M.plastic, mainX, 0, 0.44, board);
  mesh(box(0.66, 0.62, 0.24), M.plastic, mainX, 0, 0.78, board);
  const mainPlate = mesh(new THREE.PlaneGeometry(0.6, 0.18), new THREE.MeshStandardMaterial({ map: label([['MAIN SWITCH', 26], ['100 A', 22]], 200, 60), roughness: 0.6 }), mainX, 0.2, 0.902, board);
  mainPlate.castShadow = false;
  const lever = (w: number, mat: THREE.Material, x: number, y: number, parent: THREE.Object3D) => {
    const g = new THREE.Group();
    g.position.set(x, y, 0.88);
    mesh(box(w, 0.13, 0.26, 0.03), mat, 0, 0, 0.09, g);
    parent.add(g);
    return g;
  };
  const mainLever = lever(0.44, M.red, mainX, -0.07, board);
  hitBox(0.64, 0.62, 0.36, mainX, 0, 0.93, { kind: 'main' }, board);
  addTerm('ms-Lin', mainX + 0.16, 0.44, 0.71, board);
  addTerm('ms-Nin', mainX - 0.16, 0.44, 0.71, board);
  addTerm('ms-Lout', mainX + 0.16, -0.44, 0.71, board);
  addTerm('ms-Nout', mainX - 0.16, -0.44, 0.71, board);
  for (const [text, x, y] of [['L', 0.16, 0.32], ['N', -0.16, 0.32], ['L', 0.16, -0.325], ['N', -0.16, -0.325]] as const) {
    const m = mesh(new THREE.PlaneGeometry(0.07, 0.07), new THREE.MeshStandardMaterial({ map: label([[text, 50]], 64, 64), roughness: 0.6 }), mainX + x, y * 1.03, 0.905, board);
    m.castShadow = false;
    m.visible = false;
  }
  // The lock and its tag
  const lock = new THREE.Group();
  lock.position.set(mainX, -0.12, 1.12);
  mesh(box(0.5, 0.2, 0.2, 0.03), M.red, 0, 0.05, -0.06, lock);
  mesh(new THREE.TorusGeometry(0.1, 0.022, 10, 24, Math.PI), M.steel, 0.42, -0.02, 0.0, lock);
  mesh(box(0.5, 0.05, 0.05, 0.01), M.steel, 0.2, 0.05, 0.0, lock);
  mesh(box(0.3, 0.25, 0.13, 0.03), M.red, 0.42, -0.14, 0.0, lock);
  mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 16).rotateX(Math.PI / 2), M.steel, 0.42, -0.16, 0.07, lock);
  const tag = mesh(box(0.42, 0.6, 0.012, 0.005), new THREE.MeshStandardMaterial({ roughness: 0.7, map: null, color: 0xffffff }), 0.42, -0.6, -0.02, lock);
  tag.rotation.z = 0.06;
  const tagFace = mesh(new THREE.PlaneGeometry(0.4, 0.57), new THREE.MeshStandardMaterial({ roughness: 0.7, map: label([['DANGER', 34, '#c62828'], ['Do not', 24], ['switch on', 24], ['Person at', 18], ['work', 18]], 160, 228) }), 0.42, -0.6, -0.012, lock);
  tagFace.rotation.z = 0.06;
  board.add(lock);

  // A device one way wide: body, nose, label, lever and its two terminals
  const makeDevice = (way: number, face: THREE.Texture, own: boolean) => {
    const g = new THREE.Group();
    g.position.set(wayX(way), 0, 0);
    mesh(box(0.33, 1.1, 0.52), M.plastic, 0, 0, 0.44, g);
    mesh(box(0.33, 0.62, 0.24), M.plastic, 0, 0, 0.78, g);
    const f = mesh(new THREE.PlaneGeometry(0.28, 0.26), new THREE.MeshStandardMaterial({ map: face, roughness: 0.6 }), 0, 0.16, 0.902, g);
    f.castShadow = false;
    const l = lever(0.17, own ? M.dark : M.dark, 0, -0.12, g);
    board.add(g);
    return { g, lever: l };
  };
  for (const w of EXISTING_WAYS) {
    const { lever: l } = makeDevice(w.way, label([[w.label, 44], ['RCBO', 32], ['30 mA', 30]]), false);
    l.rotation.x = -0.38;
    const x = wayX(w.way);
    screw(x + 0.075, 0.44, 0.71, board);
    screw(x - 0.075, 0.44, 0.71, board);
  }
  const deviceFaces = new Map(DEVICES.map((d) => [d.kind, label([[`B${d.kind.match(/\d+/)![0]}`, 44], [d.rcd ? 'RCBO' : 'MCB', 32], [d.rcd ? '30 mA' : '6 kA', 30]])]));
  let device: { g: THREE.Group; lever: THREE.Group; key: string } | null = null;
  const deviceTerms: THREE.Object3D[] = [];
  // The empty ways: where a new device goes
  const spare = SPARE_WAYS.map((way) => {
    const ghost = mesh(box(0.31, 1.06, 0.6), new THREE.MeshBasicMaterial({ color: 0x4f46e5, transparent: true, opacity: 0 }), wayX(way), 0, 0.5, board);
    ghost.castShadow = ghost.receiveShadow = false;
    pickable(ghost, { kind: 'way', way });
    return { way, ghost };
  });
  // The copper busbar feeding every way, in its shroud
  mesh(box(2.5, 0.1, 0.1), M.copper, 0.33, -0.6, 0.42, board);
  mesh(box(2.52, 0.16, 0.05), M.dark, 0.33, -0.62, 0.34, board);
  for (let w = 1; w <= 6; w++) mesh(box(0.1, 0.12, 0.05), M.copper, wayX(w), -0.53, 0.46, board);

  // ---------- The wiring that's already there ----------
  // Tails from the meter, the main earth, and the main neutral link
  tube([v3(mainX + 0.16, 2.6, 0.35), v3(mainX + 0.16, 1.5, 0.35), v3(mainX + 0.16, 0.9, 0.5), v3(mainX + 0.16, 0.52, 0.66)], 0.085, M.sheath, board);
  tube([v3(mainX - 0.16, 2.6, 0.35), v3(mainX - 0.16, 1.5, 0.35), v3(mainX - 0.16, 0.9, 0.5), v3(mainX - 0.16, 0.52, 0.66)], 0.085, M.sheath, board);
  tube([v3(mainX + 0.16, 0.78, 0.55), v3(mainX + 0.16, 0.62, 0.62), v3(mainX + 0.16, 0.48, 0.67)], 0.07, M.brown, board, 12).scale.setScalar(1.001);
  tube([v3(mainX - 0.16, 0.78, 0.55), v3(mainX - 0.16, 0.62, 0.62), v3(mainX - 0.16, 0.48, 0.67)], 0.07, M.blue, board, 12);
  for (const [dx, m] of [[0.16, M.brown], [-0.16, M.blue]] as const) mesh(new THREE.CylinderGeometry(0.093, 0.093, 0.2, 20), m, mainX + dx, 1.0, 0.475, board).rotation.x = 0.28;
  tube([v3(barX(0), 2.6, 0.3), v3(barX(0), 1.6, 0.3), v3(barX(0), 1.3, 0.45), v3(barX(0), 1.14, 0.56)], 0.06, M.earth, board);
  tube([v3(mainX - 0.16, -0.5, 0.67), v3(mainX - 0.18, -0.8, 0.68), v3(1.05, -0.98, 0.68), v3(barX(0), -1.04, 0.6)], 0.06, M.blue, board);
  tube([v3(mainX + 0.16, -0.5, 0.67), v3(mainX + 0.1, -0.68, 0.6), v3(1.52, -0.62, 0.46)], 0.06, M.brown, board, 16);
  // Each existing circuit: its cable in at the top, cores to its device, neutral lead and earth to the bars
  for (const { way } of EXISTING_WAYS) {
    const x = wayX(way);
    const r = way === 1 ? 0.045 : 0.03;
    tube([v3(x + 0.02, 2.6, 0.17), v3(x + 0.02, 1.32, 0.17)], way === 1 ? 0.12 : 0.085, M.sheath, board, 8);
    tube([v3(x + 0.06, 1.34, 0.17), v3(x + 0.08, 0.95, 0.24), v3(x + 0.075, 0.72, 0.55), v3(x + 0.075, 0.46, 0.68)], r, M.brown, board);
    tube([v3(x - 0.02, 1.34, 0.17), v3(x - 0.06, 0.95, 0.24), v3(x - 0.075, 0.72, 0.55), v3(x - 0.075, 0.46, 0.68)], r, M.blue, board);
    tube([v3(x + 0.02, 1.34, 0.2), v3(x + 0.03, 1.3, 0.42), v3(barX(way), 1.27, 0.6), v3(barX(way), 1.13, 0.58)], 0.028, sleeved, board);
    const loose = `n${way}` === LOOSE_TERMINAL;
    if (!loose) tube([v3(x - 0.05, -0.5, 0.6), v3(x - 0.04, -0.72, 0.64), v3(barX(way), -0.88, 0.66), v3(barX(way), -1.03, 0.6)], 0.03, M.blue, board);
  }
  // The loose neutral: backed out of its terminal, its end browned by heat, until it's tightened
  const looseWay = Number(LOOSE_TERMINAL.slice(1));
  const looseWire = (out: number) => {
    const x = wayX(looseWay);
    const bx = barX(looseWay);
    const g = new THREE.Group();
    tube([v3(x - 0.05, -0.5, 0.6), v3(x - 0.04, -0.72, 0.64), v3(bx, -0.88 + out * 0.3, 0.66 + out), v3(bx, -1.0 + out * 0.6, 0.62 + out * 0.8)], 0.03, M.blue, g);
    if (out) tube([v3(bx, -0.9 + out * 0.4, 0.65 + out), v3(bx, -0.985 + out * 0.6, 0.625 + out * 0.85)], 0.034, M.scorched, g, 6);
    tube([v3(bx, -0.99 + out * 0.6, 0.62 + out * 0.8), v3(bx, -1.07, 0.6)], 0.018, M.copper, g, 6);
    board.add(g);
    return g;
  };
  const looseOut = looseWire(0.12);
  const looseIn = looseWire(0);

  // ---------- The cover ----------
  const cover = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(-W / 2 - 0.03, -H / 2 - 0.03);
  shape.lineTo(W / 2 + 0.03, -H / 2 - 0.03);
  shape.lineTo(W / 2 + 0.03, H / 2 + 0.03);
  shape.lineTo(-W / 2 - 0.03, H / 2 + 0.03);
  shape.closePath();
  const cut = new THREE.Path();
  const [cl, cr, cb, ct] = [wayX(6) - 0.17, mainX + 0.34, -0.32, 0.32];
  cut.moveTo(cl, cb);
  cut.lineTo(cl, ct);
  cut.lineTo(cr, ct);
  cut.lineTo(cr, cb);
  cut.closePath();
  shape.holes.push(cut);
  mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 3 }), M.case, 0, 0, 0, cover);
  const coverScrews = [[-1.85, 1.35], [1.85, 1.35], [-1.85, -1.35], [1.85, -1.35]].map(([x, y]) => screw(x, y, 0.085, cover));
  // Plastic blanks filling the spare ways
  const blanks = SPARE_WAYS.map((way) => ({ way, m: mesh(box(0.33, 0.62, 0.05), M.plastic, wayX(way), 0, 0.02, cover) }));
  const ways: [string, string][] = [['6', 'Spare'], ['5', 'Spare'], ...[...EXISTING_WAYS].reverse().map((w): [string, string] => [String(w.way), w.circuit === 'Immersion heater' ? 'Immersion' : w.circuit === 'Kitchen sockets' ? 'Kitchen' : w.circuit])];
  const chart = mesh(
    new THREE.PlaneGeometry(2.1, 0.3),
    new THREE.MeshStandardMaterial({
      roughness: 0.6,
      map: canvasTexture(1050, 150, (c) => {
        c.fillStyle = '#fbfbf9';
        c.fillRect(0, 0, 1050, 150);
        c.textAlign = 'center';
        ways.forEach(([n, name], i) => {
          c.strokeStyle = '#9ca3af';
          c.strokeRect(i * 175 + 2, 2, 171, 146);
          c.fillStyle = '#111827';
          c.font = '800 60px Inter, system-ui, sans-serif';
          c.fillText(n, i * 175 + 87, 62);
          c.font = '700 36px Inter, system-ui, sans-serif';
          c.fillText(name, i * 175 + 87, 118, 164);
        });
      }),
    }),
    0.05, -0.56, 0.069, cover
  );
  chart.castShadow = false;
  const warn = mesh(new THREE.PlaneGeometry(0.5, 0.34), new THREE.MeshStandardMaterial({ roughness: 0.6, map: label([['⚡ 230 V', 40, '#111827'], ['Isolate before', 24], ['removing cover', 24]], 240, 160, '#f6cf2e') }), -1.45, 0.9, 0.069, cover);
  warn.castShadow = false;
  scene.add(cover);
  cover.traverse((o) => o instanceof THREE.Mesh && pickable(o, { kind: 'cover' }));
  const coverOnAt = v3(BOARD.x, BOARD.y, D + 0.01);
  // Off, it leans against the wall on the workbench below
  const coverOffAt = v3(BOARD.x, -2.02, 1.42);
  const COVER_LEAN = -1.0;
  const bench = plywood();
  mesh(box(11, 0.14, 3.4, 0.03), new THREE.MeshStandardMaterial({ map: bench, roughness: 0.7, color: 0xd8c4a8 }), 0.2, -3.0, 1.55);

  // ---------- The cable run and the garage socket ----------
  const cableGroup = new THREE.Group();
  scene.add(cableGroup);
  const boardEnd = v3(-1.4, 1.3, 0.3).add(BOARD);
  const socketEnd = v3(0, 0.36, 0.16).add(SOCKET);
  const runTop = 2.95;
  const conduit = mesh(new THREE.CylinderGeometry(0.15, 0.15, 2.35, 24), std(0xf4f4f2, 0.5), SOCKET.x, 1.35, 0.03);
  const drawCable = (kind: string | null) => {
    cableGroup.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    cableGroup.clear();
    if (!kind) return;
    const r = { '1.5': 0.07, '2.5': 0.088, '6.0': 0.12 }[kind]!;
    const run = tube(
      [boardEnd, v3(boardEnd.x, 2.15, 0.22), v3(boardEnd.x, runTop - 0.25, 0.1), v3(boardEnd.x + 0.3, runTop, 0.08), v3(0.8, runTop, 0.08), v3(SOCKET.x - 0.3, runTop, 0.08), v3(SOCKET.x, runTop - 0.3, 0.05), v3(SOCKET.x, 1.2, 0.03), v3(SOCKET.x, 0.1, 0.05), socketEnd],
      r, M.sheath, cableGroup, 160
    );
    run.scale.z = 1;
    for (const x of [-1.7, -0.7, 0.3, 1.3, 2.3]) mesh(box(0.09, r * 2 + 0.1, r * 2 + 0.03, 0.02), M.plastic, x, runTop, 0.06, cableGroup);
    for (const [end, at] of [['board', boardEnd], ['socket', socketEnd]] as const) {
      const stub = mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.5, 16), M.sheath, at.x, at.y - (end === 'board' ? 0.18 : 0.05), at.z, cableGroup);
      stub.name = `stub-${end}`;
      const hit = mesh(new THREE.BoxGeometry(0.5, 0.95, 0.5), M.hit, at.x, at.y - 0.1, at.z + 0.1, cableGroup);
      hit.castShadow = false;
      hit.userData.pick = { kind: 'sheath', end };
    }
  };

  mesh(box(2.0, 1.2, 0.32, 0.04), M.plastic, SOCKET.x, SOCKET.y, 0.02);
  const boxInside = mesh(box(1.85, 1.05, 0.02, 0.01), std(0x9aa1a8, 0.6), SOCKET.x, SOCKET.y, 0.185);
  boxInside.castShadow = false;
  const plate = new THREE.Group();
  scene.add(plate);
  mesh(box(2.05, 1.22, 0.09, 0.04), M.plastic, 0, 0, 0, plate);
  // The front: two outlets with their switches and screws
  const front = new THREE.Group();
  front.position.z = 0.046;
  plate.add(front);
  for (const x of [-0.5, 0.5]) {
    for (const [dx, dy, w, h] of [[0, 0.03, 0.075, 0.19], [-0.17, -0.22, 0.17, 0.075], [0.17, -0.22, 0.17, 0.075]] as const) mesh(box(w, h, 0.012, 0.005), M.dark, x + dx, dy, 0.002, front);
    const rocker = mesh(box(0.17, 0.27, 0.05, 0.02), M.plastic, x > 0 ? 0.13 : -0.13, 0.36, 0.01, front);
    rocker.rotation.x = 0.12;
  }
  screw(-0.88, 0, 0.012, front);
  screw(0.88, 0, 0.012, front);
  // The back: a moulded block with the three terminals
  const back = new THREE.Group();
  back.position.z = -0.045;
  back.rotation.y = Math.PI;
  plate.add(back);
  mesh(box(1.7, 0.86, 0.22, 0.04), std(0xe3e5e6, 0.55), 0, -0.03, 0.09, back);
  const socketTerms: THREE.Object3D[] = [];
  const plateOffAt = v3(SOCKET.x, SOCKET.y - 0.42, 0.95);
  const plateOnAt = v3(SOCKET.x, SOCKET.y, 0.23);
  for (const [id, x, text, colour] of [['s-L', -0.55, 'L', '#6b3a1e'], ['s-E', 0, 'E', '#2f7d36'], ['s-N', 0.55, 'N', '#1d4fa8']] as const) {
    mesh(box(0.3, 0.3, 0.12, 0.02), M.brass, x, 0.12, 0.2, back);
    screws.set(id, screw(x, 0.12, 0.275, back));
    termAt.set(id, v3(x, 0.12, 0.33).add(plateOffAt));
    const m = mesh(new THREE.PlaneGeometry(0.16, 0.16), new THREE.MeshStandardMaterial({ map: label([[text, 56, colour]], 80, 80), roughness: 0.6 }), x, -0.2, 0.202, back);
    m.castShadow = false;
    socketTerms.push(hitBox(0.36, 0.36, 0.14, x, 0.12, 0.3, { kind: 'term', id }, back));
  }
  plate.traverse((o) => o instanceof THREE.Mesh && !o.userData.pick && pickable(o, { kind: 'plate' }));

  // ---------- The wires the candidate handles ----------
  const LOOSE_END: Record<Exclude<WireId, 'fN'>, THREE.Vector3> = {
    bL: v3(-1.2, 0.55, 0.85).add(BOARD),
    bN: v3(-1.45, 0.42, 0.95).add(BOARD),
    bE: v3(-1.7, 0.6, 0.85).add(BOARD),
    sL: v3(-0.55, 0.3, 0.95).add(SOCKET),
    sN: v3(0.55, 0.3, 0.95).add(SOCKET),
    sE: v3(0, 0.22, 1.05).add(SOCKET),
  };
  const wireMat = (s: BoardState, w: WireId) => (w.endsWith('L') ? M.brown : w.endsWith('N') ? M.blue : s.sleeved[w === 'bE' ? 'board' : 'socket'] ? sleeved : M.copper);
  const wires = new Map<WireId, Wire>();
  for (const id of WIRE_IDS) {
    const root = new THREE.Group();
    scene.add(root);
    const t = mesh(new THREE.BufferGeometry(), M.brown, 0, 0, 0, root);
    const tip = mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.13, 10), M.copper, 0, 0, 0, root);
    const hit = mesh(new THREE.SphereGeometry(0.17, 10, 8), M.hit, 0, 0, 0, root);
    hit.castShadow = false;
    pickable(hit, { kind: 'wire', id });
    wires.set(id, { root, tube: t, tip, hit, from: v3(0, 0, 0), end: v3(0, 0, 0), goal: v3(0, 0, 0), seated: null, drawn: '' });
  }
  const drawWire = (w: Wire, id: WireId, thick: number) => {
    const { from, end, seated } = w;
    const key = [...from.toArray(), ...end.toArray(), seated, thick].map((n) => (typeof n === 'number' ? n.toFixed(3) : n)).join();
    if (key === w.drawn) return;
    w.drawn = key;
    const up = seated === 'bottom' ? -1 : 1;
    const drop = id === 'fN' ? -1 : 1;
    const span = from.distanceTo(end);
    const points = [
      from.clone(),
      from.clone().add(v3(0, -0.22 * Math.min(1, span), id.startsWith('s') ? 0.32 : 0.06)),
      ...(seated ? [end.clone().add(v3(0, 0.34 * up * (id === 'fN' ? 0.7 : 1), 0.12))] : [from.clone().lerp(end, 0.65).add(v3(0, 0.05 * drop, 0.1))]),
      ...(seated ? [end.clone().add(v3(0, 0.12 * up, 0.03))] : []),
      end.clone(),
    ];
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
    w.tube.geometry.dispose();
    w.tube.geometry = new THREE.TubeGeometry(curve, 48, thick, 10);
    const dir = curve.getTangent(1);
    w.tip.position.copy(end).addScaledVector(dir, 0.05);
    w.tip.quaternion.setFromUnitVectors(v3(0, 1, 0), dir);
    w.hit.position.copy(end).addScaledVector(dir, -0.06);
  };

  // ---------- Meter probes, the link lead and the screwdriver ----------
  const probe = (colour: number) => {
    const g = new THREE.Group();
    const m = std(colour, 0.45);
    mesh(new THREE.CylinderGeometry(0.008, 0.012, 0.16, 10), M.steel, 0, 0.08, 0, g);
    mesh(new THREE.CylinderGeometry(0.05, 0.035, 0.62, 16), m, 0, 0.47, 0, g);
    mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.04, 16), m, 0, 0.2, 0, g);
    g.rotation.set(0.95, 0, 0.35);
    g.visible = false;
    scene.add(g);
    return g;
  };
  const probes = [probe(0xc62828), probe(0x1f2430)];
  probes[1].rotation.z = -0.35;
  const linkGroup = new THREE.Group();
  scene.add(linkGroup);
  const spinner = new THREE.Group();
  mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 12).rotateX(Math.PI / 2), M.steel, 0, 0, 0.32, spinner);
  mesh(new THREE.CylinderGeometry(0.1, 0.085, 0.62, 8).rotateX(Math.PI / 2), std(0xd9480f, 0.45), 0, 0, 0.92, spinner);
  mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.08, 16).rotateX(Math.PI / 2), M.dark, 0, 0, 0.6, spinner);
  spinner.visible = false;
  scene.add(spinner);
  let spin: { t: number; dir: number } | null = null;

  // The ring drawn round whatever the tool is over, and round every place a carried wire fits
  const ringGeo = new THREE.TorusGeometry(0.125, 0.012, 8, 40);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0x4f46e5, depthTest: false, transparent: true });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  ring.renderOrder = 5;
  ring.visible = false;
  scene.add(ring);

  // ---------- State ----------
  let state: BoardState | null = null;
  let tool: Tool = 'hand';
  let carried: WireId | null = null;
  let hovered: Pick | null = null;
  let placing = false;
  let dirty = true;
  const wake = () => (dirty = true);
  const levers: { g: THREE.Group; on: boolean }[] = [];
  const mainL = { g: mainLever, on: true };
  levers.push(mainL);
  let deviceL: { g: THREE.Group; on: boolean } | null = null;

  const update = (s: BoardState, points: (string | undefined)[], isPlacing: boolean) => {
    const first = !state;
    const was = state;
    state = s;
    placing = isPlacing;
    mainL.on = s.mainOn;
    lock.visible = s.locked;
    // The device on the rail
    const key = s.device ? `${s.device.kind}@${s.device.way}` : '';
    if ((device?.key ?? '') !== key) {
      if (device) {
        board.remove(device.g);
        for (const t of deviceTerms) targets.splice(targets.indexOf(t), 1);
        deviceTerms.length = 0;
        for (const id of ['r-L', 'r-N']) (screws.get(id)?.removeFromParent(), screws.delete(id), termAt.delete(id));
        device = deviceL = null;
      }
      if (s.device) {
        const d = makeDevice(s.device.way, deviceFaces.get(s.device.kind)!, true);
        device = { ...d, key };
        deviceL = { g: d.lever, on: s.deviceOn };
        const x = wayX(s.device.way);
        const poles: [string, number][] = s.device.kind === 'B20-MCB' ? [['r-L', 0]] : [['r-L', 0.08], ['r-N', -0.08]];
        for (const [id, dx] of poles) {
          const sc = screw(dx, 0.44, 0.71, d.g);
          screws.set(id, sc);
          termAt.set(id, v3(x + dx, 0.44, 0.71).add(BOARD));
          deviceTerms.push(hitBox(0.155, 0.24, 0.12, dx, 0.45, 0.74, { kind: 'term', id }, d.g));
          if (s.device.kind !== 'B20-MCB') {
            const m = mesh(new THREE.PlaneGeometry(0.075, 0.075), new THREE.MeshStandardMaterial({ map: label([[id.slice(2), 50]], 64, 64), roughness: 0.6 }), dx, 0.345, 0.706, d.g);
            m.castShadow = false;
          }
        }
        deviceTerms.push(hitBox(0.3, 0.6, 0.36, 0, 0, 0.94, { kind: 'toggle' }, d.g));
      }
    }
    if (deviceL) deviceL.on = s.deviceOn;
    blanks.forEach((b) => (b.m.visible = s.device?.way !== b.way));
    // The cable
    if (first || was?.cable !== s.cable) drawCable(s.cable);
    for (const end of ['board', 'socket'] as const) {
      const stub = cableGroup.getObjectByName(`stub-${end}`);
      if (stub) stub.visible = !s.stripped[end];
    }
    looseOut.visible = !s.tight[LOOSE_TERMINAL];
    looseIn.visible = !looseOut.visible;
    // The plate's terminals can only be reached with it off the wall
    socketTerms.forEach((t) => (t.visible = !s.plateOn));
    placeWires(first);
    // Probes on the last points touched
    probes.forEach((p, i) => {
      const at = points[i] ? termAt.get(points[i]!) : undefined;
      p.visible = !!at;
      if (at) p.position.copy(at).add(v3(0, 0, 0.03));
    });
    linkGroup.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    linkGroup.clear();
    if (s.link) {
      const [a, b] = s.link.map((t) => termAt.get(t) ?? BOARD);
      const m = a.clone().lerp(b, 0.5).add(v3(0, 0.12, 0.75));
      const lead = [a.clone().add(v3(0, 0, 0.05)), a.clone().add(v3(0, 0.03, 0.3)), m, b.clone().add(v3(0, 0.03, 0.3)), b.clone().add(v3(0, 0, 0.05))];
      tube(lead, 0.025, M.yellow, linkGroup);
      // Easier to catch than the lead is thick, along the part that hangs clear of the terminals
      const grab = pickable(tube([lead[1], m, lead[3]], 0.08, M.hit, linkGroup, 20), { kind: 'link' });
      grab.castShadow = false;
      grab.userData.at = m;
      for (const p of [a, b]) mesh(new THREE.ConeGeometry(0.045, 0.2, 12).rotateX(-Math.PI / 2), M.yellow, p.x, p.y, p.z + 0.12, linkGroup);
    }
    for (let i = targets.length - 1; i >= 0; i--) if (targets[i].userData.pick.kind === 'link' && targets[i].parent !== linkGroup) targets.splice(i, 1);
    if (first) {
      cover.position.copy(s.coverOn ? coverOnAt : coverOffAt);
      cover.rotation.x = s.coverOn ? 0 : COVER_LEAN;
      plate.position.copy(s.plateOn ? plateOnAt : plateOffAt);
      plate.rotation.y = s.plateOn ? 0 : Math.PI;
      levers.concat(deviceL ?? []).forEach((l) => (l.g.rotation.x = l.on ? -0.38 : 0.38));
      for (const [id, sc] of screws) sc.userData.out = screwOut(id);
    }
    wake();
  };
  // How far a screw stands out of its terminal: the ones not yet tightened, and the loose one
  const screwOut = (id: string) => {
    if (!state) return 0;
    const mine = id === LOOSE_TERMINAL || id.startsWith('r-') || id.startsWith('s-') || /^[ne][567]$/.test(id);
    return mine && !state.tight[id] ? 0.045 : 0;
  };
  const placeWires = (jump: boolean) => {
    const s = state!;
    const dead = CABLES.find((c) => c.kind === s.cable);
    const thick = dead ? { '1.5': 0.026, '2.5': 0.031, '6.0': 0.043 }[dead.kind] : 0.03;
    for (const [id, w] of wires) {
      w.root.visible = wireExists(s, id);
      if (!w.root.visible) continue;
      const term = s.wires[id];
      if (id === 'fN') {
        const x = wayX(s.device!.way);
        w.from.copy(v3(x - 0.06, -0.5, 0.58).add(BOARD));
        w.goal.copy(term ? termAt.get(term)! : v3(x - 0.12, -0.92, 0.95).add(BOARD));
      } else {
        const at = id.startsWith('b') ? boardEnd : socketEnd;
        const dx = id.endsWith('L') ? 0.05 : id.endsWith('N') ? -0.05 : 0;
        w.from.copy(at).add(v3(id.startsWith('s') ? -dx * 1.0 : dx, id.startsWith('b') ? 0.02 : -0.02, 0.01));
        w.goal.copy(term ? termAt.get(term)! : LOOSE_END[id]);
        // Folded back in behind the socket once it's on the wall
        if (id.startsWith('s') && s.plateOn) w.root.visible = false;
      }
      if (id === 'sL') w.from.x = socketEnd.x - 0.05;
      if (id === 'sN') w.from.x = socketEnd.x + 0.05;
      w.seated = term ? (id === 'fN' || (!term.startsWith('n') && term !== '') ? 'top' : 'top') : null;
      if (term) w.goal.add(v3(0, 0.05, -0.02));
      w.tube.material = wireMat(s, id);
      w.tip.visible = !term;
      w.tube.userData.thick = id === 'fN' ? 0.03 : id.endsWith('E') && !s.sleeved[id === 'bE' ? 'board' : 'socket'] ? thick * 0.62 : id.endsWith('E') ? thick * 0.95 : thick;
      if (jump || !w.drawn) w.end.copy(w.goal);
    }
  };

  // ---------- The pointer ----------
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2(-2, -2);
  const at = { x: 0, y: 0 };
  const shown = (o: THREE.Object3D | null): boolean => !o || (o.visible && shown(o.parent));
  const cast = (): Pick | null => {
    if (!state) return null;
    ray.setFromCamera(mouse, camera);
    const all = [...targets, ...cableGroup.children.filter((c) => c.userData.pick)];
    const reach = REACH[tool];
    for (const hit of ray.intersectObjects(all, false)) {
      if (!shown(hit.object)) continue;
      const pick = hit.object.userData.pick as Pick;
      if (pick.kind === 'way' && !placing) continue;
      if (pick.kind === 'plate' && tool === 'mft' && !state.plateOn) continue;
      if (carried && (pick.kind !== 'term' || !canTake(state, carried, pick.id))) {
        if (pick.kind === 'cover') return null;
        continue;
      }
      if (pick.kind === 'term' && tool === 'hand' && !carried) continue;
      if (reach.includes(pick.kind) || (carried && pick.kind === 'term')) return pick;
      // Whatever is behind the cover or the fitted socket can't be reached
      if (pick.kind === 'cover' && state.coverOn) return null;
    }
    return null;
  };
  const samePick = (a: Pick | null, b: Pick | null) => JSON.stringify(a) === JSON.stringify(b);
  const move = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    at.x = e.clientX - r.left;
    at.y = e.clientY - r.top;
    mouse.set((at.x / r.width) * 2 - 1, -(at.y / r.height) * 2 + 1);
    const pick = cast();
    if (!samePick(pick, hovered) || pick) events.onHover(pick, at.x, at.y);
    hovered = pick;
    canvas.style.cursor = carried ? 'grabbing' : pick ? 'pointer' : 'grab';
    wake();
  };
  let press: { x: number; y: number; wire: WireId | null; lifted: boolean } | null = null;
  const down = (e: PointerEvent) => {
    if (e.button !== 0) return;
    move(e);
    const wire = !carried && hovered?.kind === 'wire' && tool === 'hand' ? hovered.id : null;
    press = { x: e.clientX, y: e.clientY, wire, lifted: false };
    if (wire || carried) controls.enabled = false;
  };
  const dragging = (e: PointerEvent) => {
    if (press?.wire && !press.lifted && Math.hypot(e.clientX - press.x, e.clientY - press.y) > 6) {
      press.lifted = true;
      events.onUse({ kind: 'wire', id: press.wire });
    }
    move(e);
  };
  const up = (e: PointerEvent) => {
    controls.enabled = true;
    if (!press) return;
    const still = Math.hypot(e.clientX - press.x, e.clientY - press.y) <= 6;
    const p = press;
    press = null;
    move(e);
    if (p.lifted && carried) events.onDrop(carried, hovered?.kind === 'term' ? hovered.id : null);
    else if (still && carried) events.onDrop(carried, hovered?.kind === 'term' ? hovered.id : null);
    else if (still) events.onUse(hovered);
  };
  const leave = () => {
    hovered = null;
    events.onHover(null, 0, 0);
    wake();
  };
  // OrbitControls captures the pointer on the canvas, so moves and lifts are heard there either way
  canvas.addEventListener('pointerdown', down, true);
  canvas.addEventListener('pointermove', dragging);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointerleave', leave);
  controls.addEventListener('change', wake);

  // ---------- Moving the camera to a view ----------
  let flight: { at: THREE.Vector3; from: THREE.Vector3; t: number; a0: THREE.Vector3; f0: THREE.Vector3 } | null = null;
  // Further back when the window is tall and narrow, so the view still fits
  const fit = (view: View) => {
    const v = VIEWS[view];
    const back = Math.max(1, (view === 'job' ? 1.25 : 1.3) / camera.aspect);
    return { at: v.at.clone(), from: v.at.clone().add(v.from.clone().sub(v.at).multiplyScalar(back)) };
  };
  const goTo = (view: View) => {
    flight = { ...fit(view), t: 0, a0: controls.target.clone(), f0: camera.position.clone() };
    wake();
  };
  const cancelFlight = () => (flight = null);
  controls.addEventListener('start', cancelFlight);

  // ---------- Every frame ----------
  let last = performance.now();
  const near = (a: number, b: number) => Math.abs(a - b) < 0.0015;
  let raf = 0;
  const plane = new THREE.Plane();
  // Everything moves on by dt seconds; says whether anything still has further to go
  const step = (dt: number) => {
    if (!state) return false;
    let moving = false;
    const ease = 1 - Math.exp(-dt * 9);
    const slide = (p: THREE.Vector3, to: THREE.Vector3) => {
      if (p.distanceTo(to) < 0.002) p.copy(to);
      else (p.lerp(to, ease), (moving = true));
    };
    const turn = (v: number, to: number) => (near(v, to) ? to : ((moving = true), v + (to - v) * ease));
    if (flight) {
      flight.t = Math.min(1, flight.t + dt / 0.75);
      const k = flight.t * flight.t * (3 - 2 * flight.t);
      controls.target.lerpVectors(flight.a0, flight.at, k);
      camera.position.lerpVectors(flight.f0, flight.from, k);
      if (flight.t >= 1) flight = null;
      moving = true;
    }
    slide(cover.position, state.coverOn ? coverOnAt : coverOffAt);
    cover.rotation.x = turn(cover.rotation.x, state.coverOn ? 0 : COVER_LEAN);
    slide(plate.position, state.plateOn ? plateOnAt : plateOffAt);
    plate.rotation.y = turn(plate.rotation.y, state.plateOn ? 0 : Math.PI);
    for (const l of deviceL ? [...levers, deviceL] : levers) l.g.rotation.x = turn(l.g.rotation.x, l.on ? -0.38 : 0.38);
    coverScrews.forEach((sc) => (sc.position.z = turn(sc.position.z, state!.coverOn ? 0.075 : 0.1)));
    for (const [id, sc] of screws) {
      const out = screwOut(id);
      const nowOut = (sc.userData.out ?? out) as number;
      const next = turn(nowOut, out);
      sc.rotation.z -= (nowOut - next) * 160;
      sc.children.forEach((c, i) => (c.position.z = (i ? 0.018 : 0) + next));
      sc.userData.out = next;
    }
    for (const [id, w] of wires) {
      if (!w.root.visible) continue;
      if (carried === id) {
        // Held in the hand: it follows the pointer just in front of the terminals, and snaps to one it can go in
        const over = hovered?.kind === 'term' ? termAt.get(hovered.id) : undefined;
        const goal = over ? over.clone().add(v3(0, 0.05, 0.12)) : v3(0, 0, 0);
        if (!over) {
          const depth = id.startsWith('s') ? 1.35 : 0.95;
          plane.setFromNormalAndCoplanarPoint(v3(0, 0, 1), v3(0, 0, depth));
          ray.setFromCamera(mouse, camera);
          if (!ray.ray.intersectPlane(plane, goal)) goal.copy(w.end);
          // No further than the wire is long
          const reach = goal.clone().sub(w.from);
          if (reach.length() > 3.2) goal.copy(w.from).add(reach.setLength(3.2));
        }
        const was = w.seated;
        w.seated = over ? 'top' : null;
        if (was !== w.seated) w.drawn = '';
        slide(w.end, goal);
      } else slide(w.end, w.goal);
      drawWire(w, id, w.tube.userData.thick);
    }
    if (spin) {
      spin.t += dt;
      spinner.rotation.z += dt * 13 * spin.dir;
      moving = true;
      if (spin.t > 0.65) ((spin = null), (spinner.visible = false));
    }
    for (const g of spare) (g.ghost.material as THREE.MeshBasicMaterial).opacity = placing && state.device?.way !== g.way && !state.coverOn ? (hovered?.kind === 'way' && hovered.way === g.way ? 0.6 : 0.28) : 0;
    const spot = hovered?.kind === 'term' ? termAt.get(hovered.id) : hovered?.kind === 'wire' ? wires.get(hovered.id)!.hit.position : undefined;
    ring.visible = !!spot;
    if (spot) {
      ring.position.copy(spot).add(v3(0, 0, 0.06));
      ring.scale.setScalar(hovered?.kind === 'term' && hovered.id.startsWith('r-') ? 0.7 : 1);
    }
    return moving;
  };
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const now = performance.now();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    controls.update();
    if (!dirty || !state) return;
    dirty = step(dt);
    renderer.render(scene, camera);
  };

  const resize = () => {
    const { clientWidth: w, clientHeight: h } = canvas.parentElement!;
    if (!w || !h) return;
    const first = camera.aspect === 1;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (first) {
      const v = fit('job');
      camera.position.copy(v.from);
      controls.target.copy(v.at);
    }
    wake();
  };
  const watch = new ResizeObserver(resize);
  watch.observe(canvas.parentElement!);
  resize();
  frame();

  return {
    update,
    goTo,
    setTool: (t: Tool) => ((tool = t), (hovered = null), wake()),
    carry: (w: WireId | null) => ((carried = w), (hovered = null), wake()),
    // Turn a screwdriver in a terminal
    drive: (term: string, dir: 1 | -1) => {
      const p = termAt.get(term);
      if (!p) return;
      spinner.position.copy(p).add(v3(0, 0, 0.03));
      spinner.visible = true;
      spin = { t: 0, dir: -dir };
      wake();
    },
    // Finish every movement at once, for the automated walk-through
    settle: () => {
      for (let i = 0; i < 200 && step(0.05); i++);
      controls.update();
      scene.updateMatrixWorld();
      camera.updateMatrixWorld();
      wake();
    },
    // Where a thing is on the canvas, for the automated walk-through
    locate: (pick: Pick): { x: number; y: number } | null => {
      const o = pick.kind === 'term' ? null : [...targets, ...cableGroup.children].find((t) => samePick(t.userData.pick ?? null, pick));
      const p =
        pick.kind === 'term'
          ? termAt.get(pick.id)?.clone()
          : pick.kind === 'cover'
          ? cover.localToWorld(v3(1.2, 1.0, 0.07))
          : pick.kind === 'plate'
          ? plate.localToWorld(v3(0, -0.53, 0))
          : (o?.userData.at as THREE.Vector3 | undefined)?.clone() ?? o?.getWorldPosition(v3(0, 0, 0));
      if (!p || (pick.kind === 'term' && state && !termExists(state, pick.id))) return null;
      p.project(camera);
      return { x: ((p.x + 1) / 2) * canvas.clientWidth, y: ((1 - p.y) / 2) * canvas.clientHeight };
    },
    dispose: () => {
      cancelAnimationFrame(raf);
      watch.disconnect();
      canvas.removeEventListener('pointerdown', down, true);
      canvas.removeEventListener('pointermove', dragging);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointerleave', leave);
      controls.dispose();
      scene.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        for (const m of [o.material].flat() as THREE.MeshStandardMaterial[]) (m.map?.dispose(), m.dispose());
      });
      env.dispose();
      pmrem.dispose();
      renderer.dispose();
    },
  };
}

export type BoardScene = ReturnType<typeof createBoardScene>;
