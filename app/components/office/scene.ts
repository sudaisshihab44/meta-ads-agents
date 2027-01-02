import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { LOOKS, ROOM_LOOKS, type Look } from "./looks";

// The 3D office. Everything is drawn from simple rounded shapes; no pictures are loaded.
export interface PersonState { working: boolean; off: boolean; selected: boolean }
interface Person { root: THREE.Group; body: THREE.Group; head: THREE.Group; arms: [THREE.Group, THREE.Group]; eyes: THREE.Object3D[]; look: Look; state: PersonState; seed: number; top: THREE.Vector3; materials: Set<THREE.MeshStandardMaterial> }

const WOOD = "#e3c6a0", PALE = "#f4ece2", WHITE = "#ffffff", DARK = "#2a2438", LEAF = "#5fa463", METAL = "#c9c5d2";
const CAMERA_SIDE = new THREE.Vector3(1, 0.98, 1).normalize();
const FRAME = 1000 / 30;

export class OfficeScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(20, 1, 1, 200);
  private people = new Map<string, Person>();
  private ring: THREE.Mesh;
  private paints = new Map<string, THREE.MeshStandardMaterial>();
  private view = { target: new THREE.Vector3(), distance: 50 };
  private goal = { target: new THREE.Vector3(), distance: 50 };
  private room: string | null = null;
  private loop = 0;
  private last = 0;
  private frames = 0;
  private dirty = true;
  private visible = true;
  private still = matchMedia("(prefers-reduced-motion: reduce)");
  private watchSize: ResizeObserver;
  private watchView: IntersectionObserver;

  constructor(private box: HTMLElement, private labels: Map<string, HTMLElement>, private onPick: (id: string) => void) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "low-power" });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.domElement.setAttribute("aria-hidden", "true");
    this.renderer.domElement.style.cssText = "display:block;position:absolute;inset:0";
    box.prepend(this.renderer.domElement);

    this.scene.add(new THREE.HemisphereLight("#ffffff", "#eadbe8", 2.1));
    const sun = new THREE.DirectionalLight("#fff3e6", 2.1);
    sun.position.set(3, 19, 13);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.radius = 5;
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.04;
    Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 50 });
    this.scene.add(sun);

    this.build();
    for (const [id, look] of Object.entries(LOOKS)) this.people.set(id, this.person(id, look));
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.76, 48), new THREE.MeshBasicMaterial({ color: "#7c3aed", transparent: true, opacity: 0.9 }));
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.scene.add(this.ring);

    this.renderer.domElement.addEventListener("click", this.click);
    this.renderer.domElement.addEventListener("pointermove", this.hover);
    this.watchSize = new ResizeObserver(() => { this.resize(); });
    this.watchSize.observe(box);
    this.watchView = new IntersectionObserver(([e]) => { this.visible = e.isIntersecting; });
    this.watchView.observe(box);
    this.resize();
    Object.assign(this.view, { target: this.goal.target.clone(), distance: this.goal.distance * 1.12 });
    this.loop = requestAnimationFrame(this.tick);
  }

  focus(room: string | null) { this.room = room; this.aim(); }

  set(id: string, state: PersonState) {
    const p = this.people.get(id);
    if (!p) return;
    p.state = state;
    for (const m of p.materials) { m.transparent = state.off; m.opacity = state.off ? 0.35 : 1; m.needsUpdate = true; }
    if (state.selected) { this.ring.position.set(p.look.x, 0.06, p.look.z); this.ring.visible = true; }
    this.dirty = true;
  }

  dispose() {
    cancelAnimationFrame(this.loop);
    this.watchSize.disconnect();
    this.watchView.disconnect();
    this.renderer.domElement.removeEventListener("click", this.click);
    this.renderer.domElement.removeEventListener("pointermove", this.hover);
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); } });
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  // ---- camera ----

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.box;
    if (!w || !h) return;
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.aim();
  }

  // Picks the nearest distance from which every corner of the room fits on screen.
  private aim() {
    const spot = this.room ? ROOM_LOOKS[this.room] : { x: 0, z: 0 };
    const [hx, hz] = this.room ? [4, 3.6] : [10, 8.6];
    const target = new THREE.Vector3(spot.x, this.room ? 1.1 : 0.6, spot.z);
    const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), CAMERA_SIDE).normalize();
    const up = new THREE.Vector3().crossVectors(CAMERA_SIDE, right);
    const tall = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * 0.9, wide = tall * this.camera.aspect;
    let distance = 0;
    for (const x of [-hx, hx]) for (const z of [-hz, hz]) for (const y of [0, this.room ? 3 : 2.6]) {
      const corner = new THREE.Vector3(spot.x + x, y, spot.z + z).sub(target);
      const near = corner.dot(CAMERA_SIDE);
      distance = Math.max(distance, Math.abs(corner.dot(right)) / wide + near, Math.abs(corner.dot(up)) / tall + near);
    }
    this.goal = { target, distance };
    this.dirty = true;
  }

  private tick = (now: number) => {
    this.loop = requestAnimationFrame(this.tick);
    if (!this.visible || now - this.last < FRAME) return;
    const step = Math.min((now - this.last) / 1000, 0.1);
    this.last = now;
    const still = this.still.matches;
    const k = still ? 1 : 1 - Math.exp(-step * 4.5);
    const moving = this.view.target.distanceTo(this.goal.target) > 0.004 || Math.abs(this.view.distance - this.goal.distance) > 0.01;
    if (still && !moving && !this.dirty) return;
    this.view.target.lerp(this.goal.target, k);
    this.view.distance += (this.goal.distance - this.view.distance) * k;
    this.camera.position.copy(CAMERA_SIDE).multiplyScalar(this.view.distance).add(this.view.target);
    this.camera.lookAt(this.view.target);
    if (!still) this.animate(now / 1000);
    if (this.dirty || this.frames++ % 5 === 0) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
    this.place();
    this.dirty = false;
  };

  private place() {
    const { clientWidth: w, clientHeight: h } = this.box;
    const v = new THREE.Vector3();
    for (const [id, label] of this.labels) {
      const p = this.people.get(id);
      if (!p) continue;
      v.copy(p.top).project(this.camera);
      label.style.transform = `translate(${((v.x + 1) / 2 * w).toFixed(1)}px, ${((1 - v.y) / 2 * h).toFixed(1)}px)`;
    }
  }

  private animate(t: number) {
    for (const p of this.people.values()) {
      if (p.state.off) continue;
      const a = t + p.seed, { working } = p.state;
      p.body.scale.y = 1 + Math.sin(a * 1.8) * 0.008;
      p.head.rotation.y = working ? Math.sin(a * 0.9) * 0.08 : Math.sin(a * 0.35) * 0.28;
      p.head.rotation.x = working ? 0.13 + Math.sin(a * 2.4) * 0.03 : 0.02;
      const blink = a % 4.2 < 0.13 ? 0.12 : 1.25;
      for (const e of p.eyes) e.scale.y = blink;
      const rest = p.look.pose === "sit" ? -1.02 : -0.12;
      const [l, r] = p.arms;
      if (working) { l.rotation.x = rest - 0.12 + Math.sin(a * 13) * 0.09; r.rotation.x = rest - 0.12 + Math.cos(a * 11) * 0.09; }
      else { l.rotation.x = rest + Math.sin(a) * 0.02; r.rotation.x = rest - Math.sin(a) * 0.02; }
    }
  }

  // ---- choosing a person ----

  private personAt(e: MouseEvent): string | null {
    const r = this.renderer.domElement.getBoundingClientRect();
    const ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera);
    let found: string | null = null, near = Infinity;
    for (const [id, p] of this.people) {
      const hit = ray.intersectObject(p.root, true)[0];
      if (hit && hit.distance < near) { near = hit.distance; found = id; }
    }
    return found;
  }
  private click = (e: MouseEvent) => { const id = this.personAt(e); if (id) this.onPick(id); };
  private hover = (e: PointerEvent) => { this.renderer.domElement.style.cursor = this.personAt(e) ? "pointer" : ""; };

  // ---- shapes ----

  private paint(color: string, rough = 0.78): THREE.MeshStandardMaterial {
    const key = `${color}${rough}`;
    let m = this.paints.get(key);
    if (!m) { m = new THREE.MeshStandardMaterial({ color, roughness: rough }); this.paints.set(key, m); }
    return m;
  }

  private add(parent: THREE.Object3D, geometry: THREE.BufferGeometry, color: string | THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, typeof color === "string" ? this.paint(color) : color);
    mesh.position.set(x, y, z);
    mesh.castShadow = mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }
  private block(parent: THREE.Object3D, w: number, h: number, d: number, color: string, x: number, y: number, z: number, round = 0.06) {
    return this.add(parent, new RoundedBoxGeometry(w, h, d, 3, Math.min(round, w / 2, h / 2, d / 2)), color, x, y, z);
  }
  private tube(parent: THREE.Object3D, top: number, bottom: number, h: number, color: string, x: number, y: number, z: number) {
    return this.add(parent, new THREE.CylinderGeometry(top, bottom, h, 32), color, x, y, z);
  }
  private group(x: number, z: number, turn = 0) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = turn;
    this.scene.add(g);
    return g;
  }

  // ---- people ----

  private person(id: string, look: Look): Person {
    const root = this.group(look.x, look.z, look.turn);
    const materials = new Set<THREE.MeshStandardMaterial>();
    const own = (color: string, rough = 0.72) => { const m = new THREE.MeshStandardMaterial({ color, roughness: rough }); materials.add(m); return m; };
    const skin = own(look.skin, 0.62), hair = own(look.hair, 0.85), top = own(look.top), legs = own(look.legs), ink = own("#1b1420", 0.35), shoe = own("#f6f1ea"), blush = own("#e07b6c", 0.9);
    const sit = look.pose === "sit", hip = sit ? 0.62 : 0.72;
    const body = new THREE.Group();
    body.position.y = hip;
    root.add(body);

    for (const s of [-1, 1]) {
      if (sit) {
        this.add(root, new THREE.CapsuleGeometry(0.15, 0.34, 6, 16), legs, s * 0.17, hip, 0.24).rotation.x = Math.PI / 2;
        this.add(root, new THREE.CapsuleGeometry(0.13, 0.3, 6, 16), legs, s * 0.17, 0.36, 0.5);
        this.add(root, new RoundedBoxGeometry(0.22, 0.16, 0.36, 3, 0.07), shoe, s * 0.17, 0.09, 0.57);
      } else {
        this.add(root, new THREE.CapsuleGeometry(0.15, 0.44, 6, 16), legs, s * 0.17, 0.42, 0);
        this.add(root, new RoundedBoxGeometry(0.23, 0.16, 0.38, 3, 0.07), shoe, s * 0.17, 0.09, 0.06);
      }
    }
    const torso = this.add(body, new THREE.CapsuleGeometry(0.32, 0.3, 8, 24), top, 0, 0.32, 0);
    torso.scale.set(1.05, 1, 0.86);
    this.add(body, new THREE.TorusGeometry(0.16, 0.055, 10, 24), top, 0, 0.66, 0.02).rotation.x = Math.PI / 2;

    const arms = [-1, 1].map((s) => {
      const arm = new THREE.Group();
      arm.position.set(s * 0.37, 0.52, 0.02);
      arm.rotation.set(sit ? -1.02 : -0.12, 0, s * (sit ? -0.16 : 0.16));
      this.add(arm, new THREE.CapsuleGeometry(0.105, 0.34, 6, 16), top, 0, -0.2, 0);
      this.add(arm, new THREE.SphereGeometry(0.105, 16, 12), skin, 0, -0.5, 0);
      body.add(arm);
      return arm;
    }) as [THREE.Group, THREE.Group];

    const head = new THREE.Group();
    head.position.y = 1.08;
    body.add(head);
    const R = 0.44;
    this.add(head, new THREE.SphereGeometry(R, 36, 28), skin).scale.set(1, 0.97, 0.95);
    const eyes: THREE.Object3D[] = [];
    for (const s of [-1, 1]) {
      this.add(head, new THREE.SphereGeometry(0.085, 16, 12), skin, s * 0.43, -0.04, 0);
      const eye = this.add(head, new THREE.SphereGeometry(0.05, 16, 12), ink, s * 0.155, 0.0, 0.385);
      eye.scale.set(1, 1.25, 0.6);
      eyes.push(eye);
      const brow = this.add(head, new THREE.CapsuleGeometry(0.014, 0.08, 4, 8), hair, s * 0.16, 0.115, 0.395);
      brow.rotation.z = Math.PI / 2 - s * 0.14;
      this.add(head, new THREE.SphereGeometry(0.055, 14, 10), blush, s * 0.245, -0.115, 0.325).scale.set(1, 0.7, 0.35);
      if (look.glasses) this.add(head, new THREE.TorusGeometry(0.108, 0.015, 8, 28), ink, s * 0.155, 0.0, 0.43);
    }
    if (look.glasses) this.add(head, new THREE.CapsuleGeometry(0.012, 0.06, 4, 8), ink, 0, 0.01, 0.45).rotation.z = Math.PI / 2;
    if (look.beard) {
      const beard = this.add(head, new THREE.SphereGeometry(R * 1.05, 32, 16, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38), hair, 0, 0.0, 0.0);
      beard.scale.set(0.98, 0.98, 0.96);
    }
    this.add(head, new THREE.SphereGeometry(0.045, 14, 10), skin, 0, -0.07, 0.43);
    this.add(head, new THREE.TorusGeometry(0.075, 0.014, 8, 20, Math.PI * 0.8), look.beard ? shoe : ink, 0, -0.145, look.beard ? 0.43 : 0.398).rotation.z = Math.PI * 1.1;
    this.hair(head, look, hair, top, R);

    root.traverse((o) => { o.userData.person = id; });
    const person: Person = { root, body, head, arms, eyes, look, seed: this.people.size * 1.7, materials, state: { working: false, off: false, selected: false }, top: new THREE.Vector3(look.x, hip + (look.style === "bun" ? 1.95 : 1.68), look.z) };
    return person;
  }

  private hair(head: THREE.Group, look: Look, hair: THREE.Material, top: THREE.Material, R: number) {
    // A shell over the skull, tipped back so the forehead shows.
    const shell = (size: number, reach: number, tip: number, material = hair) => {
      const m = this.add(head, new THREE.SphereGeometry(R * size, 36, 20, 0, Math.PI * 2, 0, Math.PI * reach), material);
      m.rotation.x = -tip;
      return m;
    };
    const ball = (r: number, x: number, y: number, z: number) => this.add(head, new THREE.SphereGeometry(r, 20, 14), hair, x, y, z);
    if (look.style === "curls") {
      shell(1.06, 0.54, 0.8);
      for (let i = 0; i < 46; i++) { // spread evenly over the top and back
        const y = 1 - (i / 46) * 1.25, r = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4;
        const x = Math.cos(a) * r, z = Math.sin(a) * r;
        if (z > 0.2 && y < 0.74) continue;
        ball(0.135, x * R * 1.08, y * R * 1.1, z * R * 1.06 - 0.02);
      }
      return;
    }
    if (look.style === "cap") {
      shell(1.05, 0.54, 0.75);
      shell(1.12, 0.42, 0.28, top);
      const brim = this.add(head, new THREE.CylinderGeometry(0.3, 0.3, 0.045, 32), top, 0, 0.2, 0.34);
      brim.scale.z = 0.85;
      return;
    }
    shell(1.09, look.style === "bob" || look.style === "long" ? 0.62 : 0.54, look.style === "bob" || look.style === "long" ? 0.98 : 0.78);
    const fringe = this.add(head, new THREE.SphereGeometry(0.2, 20, 14), hair, 0.13, 0.38, 0.2);
    fringe.scale.set(1.35, 0.62, 0.8);
    fringe.rotation.z = -0.35;
    if (look.style === "bun") { ball(0.2, 0, 0.55, -0.1); }
    if (look.style === "ponytail") { ball(0.11, 0, 0.18, -0.48); const tail = this.add(head, new THREE.CapsuleGeometry(0.12, 0.4, 6, 16), hair, 0, -0.1, -0.6); tail.rotation.x = 0.25; }
    if (look.style === "spiky") for (const [x, y, z, rx, rz] of [[0, 0.47, 0.1, 0.35, 0], [-0.19, 0.42, 0.08, 0.3, 0.45], [0.19, 0.42, 0.08, 0.3, -0.45], [0, 0.47, -0.16, -0.3, 0], [-0.2, 0.38, -0.18, -0.3, 0.5], [0.2, 0.38, -0.18, -0.3, -0.5]]) {
      this.add(head, new THREE.ConeGeometry(0.14, 0.3, 14), hair, x, y, z).rotation.set(rx, 0, rz);
    }
    if (look.style === "bob" || look.style === "long") {
      const drop = look.style === "long" ? 0.52 : 0.22;
      for (const s of [-1, 1]) this.add(head, new THREE.CapsuleGeometry(0.13, drop, 6, 16), hair, s * 0.38, -0.08 - drop / 3, -0.06);
      const back = this.add(head, new THREE.CapsuleGeometry(0.3, drop, 8, 20), hair, 0, -0.1 - drop / 3, -0.2);
      back.scale.z = 0.62;
    }
  }

  // ---- furniture ----

  private build() {
    const base = this.group(0, 0);
    this.block(base, 21, 0.5, 18, "#e9d3b4", 0, -0.27, 0, 0.24);
    for (let i = 1; i < 12; i++) this.block(base, 20.4, 0.012, 0.03, "#dcc19c", 0, -0.018, -9 + i * 1.5, 0.005); // floorboards
    // Two low back walls, so the office stays open to the viewer.
    this.block(base, 21, 2.5, 0.28, PALE, 0, 1.2, -8.95, 0.12);
    this.block(base, 0.28, 2.5, 18, PALE, -10.45, 1.2, 0, 0.12);
    for (const x of [-7.9, 1.6]) this.window(x, -8.79, 0);
    for (const z of [-6, 2.8, 6.4]) this.window(-10.29, z, Math.PI / 2);
    for (const r of Object.values(ROOM_LOOKS)) {
      const rug = this.tube(base, 3.55, 3.55, 0.03, r.tint, r.x, 0.005, r.z);
      rug.scale.z = 0.86;
      rug.castShadow = false;
    }

    // Strategy: round table and a planning board.
    const table = this.group(-4.7, -4.5);
    this.tube(table, 1.15, 1.15, 0.12, WOOD, 0, 0.88, 0);
    this.tube(table, 0.16, 0.16, 0.8, WHITE, 0, 0.42, 0);
    this.tube(table, 0.55, 0.6, 0.08, WHITE, 0, 0.05, 0);
    this.laptop(table, -0.55, 0.94, 0.05, Math.PI / 2);
    this.mug(table, 0.3, 0.94, -0.55, "#7c3aed");
    this.papers(table, 0.45, 0.945, 0.35);
    this.chair(-6.5, -4.5, Math.PI / 2, "#ffffff");
    this.chair(-4.5, -2.7, Math.PI, "#ffffff");
    this.board(-4.9, -8.2, 0, "plan");

    // Creative: writing desk, easel and mood wall.
    this.desk(3.3, -5.25, 0, "#ffffff", "laptop", "#e8527d");
    this.chair(3.3, -6.2, 0, "#f3e3ea");
    this.desk(4.05, -2.3, Math.PI / 2, "#ffffff", "screen", "#12a58c");
    this.chair(3.1, -2.3, Math.PI / 2, "#dff3ee");
    this.easel(7.05, -5.9, 0.5);
    for (const [i, c] of ["#e8527d", "#ffb224", "#7c3aed", "#12a58c", "#2f6fde"].entries()) this.block(base, 0.72, i % 2 ? 0.62 : 0.85, 0.05, c, 5 + i * 0.92, 1.35 + (i % 2 ? 0.16 : 0), -8.77, 0.03);

    // Account health: a shared bench, a sofa and a cabinet.
    this.desk(-7.3, 3.15, 0, "#ffffff", "screen", "#ef6c35");
    this.chair(-7.3, 2.2, 0, "#fbe6dc");
    this.desk(-3.9, 3.15, 0, "#ffffff", "screen", "#4f8f3a");
    this.chair(-3.9, 2.2, 0, "#e5f1df");
    this.sofa(-7.55, 6.1, Math.PI / 2, "#8fcbb8");
    this.lowTable(-5.7, 6.1);

    // Results: analyst desk, big chart and a reading corner.
    this.desk(4.1, 3.15, 0, "#ffffff", "screen", "#1f3b73");
    this.chair(4.1, 2.2, 0, "#dde6f7");
    this.board(7.5, 1.0, -0.12, "chart");
    this.sofa(2.35, 6.2, Math.PI / 2, "#9dbbee");
    this.lowTable(4.2, 6.2);

    this.shelf(0, -7.9, 0); this.shelf(-0.1, 0.1, Math.PI / 2);
    for (const [x, z, s] of [[-9.6, -8.1, 1.15], [9.5, -8, 1.1], [-9.6, 8, 1], [9.5, 7.9, 1.15], [0, 7.9, 0.9], [-9.6, 0, 0.95], [9.5, -0.2, 1]]) this.plant(x, z, s);
  }

  private window(x: number, z: number, turn: number) {
    const g = this.group(x, z, turn);
    this.block(g, 1.9, 1.5, 0.08, WHITE, 0, 1.35, 0, 0.05);
    for (const s of [-1, 1]) this.block(g, 0.8, 1.3, 0.05, "#cfe6fb", s * 0.44, 1.35, 0.04, 0.03);
  }

  private desk(x: number, z: number, turn: number, color: string, kit: "laptop" | "screen", accent: string) {
    const g = this.group(x, z, turn);
    this.block(g, 2.3, 0.1, 1.05, WOOD, 0, 0.9, 0);
    for (const s of [-1, 1]) this.block(g, 0.1, 0.86, 0.92, color, s * 1.05, 0.43, 0);
    this.block(g, 2, 0.42, 0.06, color, 0, 0.64, 0.45);
    if (kit === "laptop") this.laptop(g, 0, 0.95, -0.12, Math.PI);
    else { // beside the face, so the person stays in view
      this.block(g, 0.95, 0.6, 0.06, DARK, 0.62, 1.42, 0.16).rotation.y = -0.25;
      this.block(g, 0.08, 0.2, 0.06, METAL, 0.62, 1.05, 0.2);
      this.block(g, 0.34, 0.03, 0.22, METAL, 0.62, 0.965, 0.18);
      this.block(g, 0.62, 0.035, 0.22, WHITE, -0.05, 0.97, -0.24, 0.015);
    }
    this.mug(g, -0.85, 0.95, 0.12, accent);
    this.papers(g, -0.5, 0.955, 0.22);
  }

  private laptop(g: THREE.Object3D, x: number, y: number, z: number, turn: number) {
    const l = new THREE.Group();
    l.position.set(x, y, z);
    l.rotation.y = turn;
    g.add(l);
    this.block(l, 0.62, 0.035, 0.42, METAL, 0, 0.02, 0, 0.015);
    const lid = this.block(l, 0.62, 0.42, 0.03, METAL, 0, 0.21, -0.25, 0.015);
    lid.rotation.x = -0.28;
  }

  private mug(g: THREE.Object3D, x: number, y: number, z: number, color: string) {
    this.tube(g, 0.075, 0.065, 0.16, color, x, y + 0.08, z);
    this.add(g, new THREE.TorusGeometry(0.05, 0.014, 8, 16), color, x + 0.085, y + 0.08, z);
  }

  private papers(g: THREE.Object3D, x: number, y: number, z: number) {
    this.block(g, 0.34, 0.015, 0.45, WHITE, x, y, z, 0.006).rotation.y = 0.25;
    this.block(g, 0.34, 0.015, 0.45, "#fdf6e4", x + 0.05, y + 0.014, z + 0.03, 0.006).rotation.y = -0.1;
  }

  private chair(x: number, z: number, turn: number, color: string) {
    const g = this.group(x, z, turn);
    this.block(g, 0.84, 0.14, 0.78, color, 0, 0.44, 0.04, 0.07);
    this.block(g, 0.82, 0.82, 0.14, color, 0, 0.92, -0.42, 0.07);
    this.tube(g, 0.05, 0.05, 0.34, METAL, 0, 0.24, 0);
    this.tube(g, 0.36, 0.4, 0.05, METAL, 0, 0.05, 0);
  }

  private sofa(x: number, z: number, turn: number, color: string) {
    const g = this.group(x, z, turn);
    this.block(g, 2.4, 0.42, 1, color, 0, 0.27, 0.06, 0.14);
    this.block(g, 2.4, 0.95, 0.32, color, 0, 0.68, -0.5, 0.14);
    for (const s of [-1, 1]) this.block(g, 0.3, 0.68, 1.1, color, s * 1.2, 0.42, 0.02, 0.13);
    this.block(g, 0.5, 0.46, 0.2, WHITE, 0.72, 0.72, -0.22, 0.09).rotation.x = -0.25;
  }

  private lowTable(x: number, z: number) {
    const g = this.group(x, z);
    this.tube(g, 0.62, 0.62, 0.08, WOOD, 0, 0.46, 0);
    this.tube(g, 0.09, 0.3, 0.42, WHITE, 0, 0.22, 0);
    this.papers(g, -0.1, 0.505, 0);
    this.mug(g, 0.3, 0.5, 0.2, "#ffb224");
  }

  private board(x: number, z: number, turn: number, kind: "plan" | "chart") {
    const g = this.group(x, z, turn);
    this.block(g, 3, 1.75, 0.1, WHITE, 0, 1.62, 0, 0.06);
    for (const s of [-1, 1]) this.block(g, 0.09, 1.6, 0.09, METAL, s * 1.1, 0.8, -0.1, 0.03);
    if (kind === "chart") {
      for (const [i, h] of [0.35, 0.55, 0.45, 0.8, 1.05].entries()) this.block(g, 0.28, h, 0.05, i === 4 ? "#ffb224" : "#7ea4ec", -1 + i * 0.5, 0.95 + h / 2, 0.06, 0.03);
    } else {
      for (const [x2, y, w, c] of [[-0.95, 2.1, 0.7, "#7c3aed"], [0, 2.1, 0.7, "#ffb224"], [0.95, 2.1, 0.7, "#12a58c"]] as const) this.block(g, w, 0.16, 0.05, c, x2, y, 0.06, 0.03);
      for (const [x2, y, c] of [[-0.95, 1.7, "#e6dcfb"], [-0.95, 1.28, "#e6dcfb"], [0, 1.7, "#ffe6b8"], [0.95, 1.7, "#cdeee5"], [0.95, 1.28, "#cdeee5"]] as const) this.block(g, 0.7, 0.32, 0.04, c, x2, y, 0.06, 0.02);
    }
  }

  private easel(x: number, z: number, turn: number) {
    const g = this.group(x, z, turn);
    for (const s of [-1, 1]) this.block(g, 0.07, 1.9, 0.07, WOOD, s * 0.38, 0.92, 0, 0.02).rotation.z = s * 0.1;
    this.block(g, 1.15, 1.25, 0.07, WHITE, 0, 1.4, 0.09, 0.03);
    this.add(g, new THREE.CircleGeometry(0.28, 32), "#ffb224", 0.12, 1.58, 0.135);
    this.block(g, 0.9, 0.3, 0.02, "#7c3aed", 0, 1.05, 0.135, 0.008);
  }

  private shelf(x: number, z: number, turn: number) {
    const g = this.group(x, z, turn);
    this.block(g, 2.3, 1.25, 0.55, WHITE, 0, 0.64, 0, 0.08);
    const books = ["#7c3aed", "#ffb224", "#e8527d", "#2f6fde", "#12a58c", "#ef6c35"];
    for (const y of [0.34, 0.9]) {
      this.block(g, 2.06, 0.46, 0.1, "#eadfd2", 0, y, 0.24, 0.02);
      for (let i = 0; i < 8; i++) this.block(g, 0.13, 0.28 + ((i * 7) % 4) * 0.035, 0.12, books[(i + (y > 0.5 ? 2 : 0)) % 6], -0.85 + i * 0.17 + (i > 4 ? 0.42 : 0), y - 0.05, 0.3, 0.02);
    }
    this.pot(g, 0.75, 1.27, 0, 0.45);
  }

  private plant(x: number, z: number, size: number) { this.pot(this.group(x, z), 0, 0, 0, size); }
  private pot(g: THREE.Object3D, x: number, y: number, z: number, s: number) {
    this.tube(g, 0.3 * s, 0.22 * s, 0.45 * s, "#f0b48f", x, y + 0.22 * s, z);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4, lean = 0.25 + (i % 3) * 0.22;
      const leaf = this.add(g, new THREE.SphereGeometry(0.2 * s, 14, 10), i % 2 ? LEAF : "#7dbb74", x + Math.cos(a) * lean * 0.75 * s, y + (0.95 + (i % 4) * 0.16 - lean * 0.3) * s, z + Math.sin(a) * lean * 0.75 * s);
      leaf.scale.set(0.55, 1.7, 0.55);
      leaf.rotation.set(Math.sin(a) * lean, 0, -Math.cos(a) * lean);
    }
  }
}
