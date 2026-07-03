import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import * as CANNON from 'cannon-es';
import { LEVELS } from './levels.js';

// ----- tunable constants -----
const GRAVITY = -20;
const SLING_ANCHOR = new THREE.Vector3(-14, 3.4, 0);
const MAX_PULL = 7;           // max drag distance from anchor
const LAUNCH_K = 4.4;         // pull distance -> launch speed (max range ~45u)
const BIRD_RADIUS = 0.7;
const POP_IMPACT = 6.5;       // impact speed that pops a pig
const SETTLE_TIME = 2.2;      // seconds of near-stillness before next bird
const OUT_OF_BOUNDS = 70;

const MAT = {
  wood:  new THREE.MeshStandardMaterial({ color: 0xb07a43, roughness: 0.85 }),
  woodL: new THREE.MeshStandardMaterial({ color: 0xc79a63, roughness: 0.85 }),
  bird:  new THREE.MeshStandardMaterial({ color: 0xe53935, roughness: 0.5 }),
  pig:   new THREE.MeshStandardMaterial({ color: 0x66bb3a, roughness: 0.55 }),
  white: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }),
  black: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.4 }),
  beak:  new THREE.MeshStandardMaterial({ color: 0xf9a825, roughness: 0.5 }),
};

export class Game {
  constructor(container, ui) {
    this.container = container;
    this.ui = ui;
    this.levelIndex = 0;
    this.score = 0;
    this.state = 'idle';        // idle | aiming | dragging | flying | done
    this.dynamic = [];          // { body, mesh, kind, health }
    this.pigs = [];
    this.birdsLeft = 0;
    this.settleTimer = 0;
    this._clock = new THREE.Clock();

    this._initThree();
    this._initPhysics();
    this._buildEnvironment();
    this._initInput();

    window.addEventListener('resize', () => this._onResize());
    this._animate = this._animate.bind(this);
    requestAnimationFrame(this._animate);
  }

  // ---------- three.js ----------
  _initThree() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xbfe0f5, 60, 140);

    // Side-on view: look down the +Z axis so X is horizontal (launch direction)
    // and Y is vertical. The 3D objects still read with depth and shadows.
    this.camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 500);
    this.camera.position.set(-1, 6.5, 40);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(-1, 4, 0);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 16;
    this.controls.maxDistance = 70;
    this.controls.minPolarAngle = Math.PI * 0.22;
    this.controls.maxPolarAngle = Math.PI * 0.5;
    this.controls.minAzimuthAngle = -Math.PI * 0.28;
    this.controls.maxAzimuthAngle = Math.PI * 0.28;
    // Free the LEFT button for the slingshot; orbit with RIGHT, dolly with MIDDLE.
    this.controls.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    this.controls.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_ROTATE };
    this.controls.update();
  }

  _buildSky() {
    const c = document.createElement('canvas');
    c.width = 16; c.height = 256;
    const g = c.getContext('2d').createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#3d7fc4');
    g.addColorStop(0.55, '#8fc0e8');
    g.addColorStop(1, '#d7ecfa');
    const ctx = c.getContext('2d');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 16, 256);
    const tex = new THREE.CanvasTexture(c);
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(260, 24, 16),
      new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false })
    );
    this.scene.add(sky);
  }

  _buildEnvironment() {
    this._buildSky();

    const hemi = new THREE.HemisphereLight(0xcfe8ff, 0x5a7a3a, 0.85);
    this.scene.add(hemi);
    const sun = new THREE.DirectionalLight(0xfff2d6, 1.35);
    sun.position.set(-30, 42, 26);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 140;
    const s = 44;
    Object.assign(sun.shadow.camera, { left: -s, right: s, top: s, bottom: -s });
    sun.shadow.bias = -0.0004;
    this.scene.add(sun);

    // ground
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(400, 400),
      new THREE.MeshStandardMaterial({ color: 0x6db24a, roughness: 1 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.scene.add(ground);

    // decorative rolling hills in the distance
    const hillMat = new THREE.MeshStandardMaterial({ color: 0x5aa03e, roughness: 1, fog: true });
    for (let i = 0; i < 10; i++) {
      const r = 10 + (i % 4) * 6;
      const hill = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), hillMat);
      const ang = (i / 10) * Math.PI * 2;
      hill.position.set(Math.cos(ang) * 90, -r * 0.55, Math.sin(ang) * 90 - 20);
      hill.receiveShadow = true;
      this.scene.add(hill);
    }
    // a few decorative trees
    for (let i = 0; i < 7; i++) {
      this._makeTree(-40 + Math.random() * 10 - 20, -30 + i * 9 + (Math.random() * 6));
    }

    this._buildSlingshot();
  }

  _makeTree(x, z) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.55, 3, 8), new THREE.MeshStandardMaterial({ color: 0x795548, roughness: 1 }));
    trunk.position.y = 1.5; trunk.castShadow = true;
    const leaves = new THREE.Mesh(new THREE.ConeGeometry(2.4, 5, 10), new THREE.MeshStandardMaterial({ color: 0x3f8f3a, roughness: 1 }));
    leaves.position.y = 5; leaves.castShadow = true;
    g.add(trunk, leaves);
    g.position.set(x, 0, z);
    this.scene.add(g);
  }

  _buildSlingshot() {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, 3.2, 10), MAT.wood);
    base.position.y = 1.6; base.castShadow = true;
    // Fork opens in the X-Y plane so it reads as a proper "Y" from the side view.
    const forkL = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 2, 10), MAT.wood);
    forkL.position.set(-0.5, 3.1, 0); forkL.rotation.z = 0.45; forkL.castShadow = true;
    const forkR = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.26, 2, 10), MAT.wood);
    forkR.position.set(0.5, 3.1, 0); forkR.rotation.z = -0.45; forkR.castShadow = true;
    g.add(base, forkL, forkR);
    g.position.set(SLING_ANCHOR.x, 0, SLING_ANCHOR.z);
    this.scene.add(g);

    // elastic band (updated while aiming)
    const bandMat = new THREE.LineBasicMaterial({ color: 0x3a2a1a });
    this.band = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]), bandMat);
    this.band.visible = false;
    this.scene.add(this.band);

    // trajectory preview dots
    this.traj = new THREE.Group();
    const dotGeo = new THREE.SphereGeometry(0.12, 8, 8);
    const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.7 });
    this.trajDots = [];
    for (let i = 0; i < 30; i++) {
      const d = new THREE.Mesh(dotGeo, dotMat);
      d.visible = false;
      this.traj.add(d);
      this.trajDots.push(d);
    }
    this.scene.add(this.traj);
  }

  // ---------- physics ----------
  _initPhysics() {
    this.world = new CANNON.World({ gravity: new CANNON.Vec3(0, GRAVITY, 0) });
    this.world.broadphase = new CANNON.SAPBroadphase(this.world);
    this.world.allowSleep = true;
    this.world.defaultContactMaterial.friction = 0.4;
    this.world.defaultContactMaterial.restitution = 0.15;

    const ground = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane() });
    ground.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
    this.world.addBody(ground);
  }

  // ---------- level building ----------
  loadLevel(index) {
    this.levelIndex = index;
    const def = LEVELS[index];

    // clear previous dynamic bodies/meshes
    for (const o of this.dynamic) {
      this.world.removeBody(o.body);
      this.scene.remove(o.mesh);
    }
    this.dynamic = [];
    this.pigs = [];
    if (this.bird) { this._removeBird(); }

    for (const b of def.blocks) this._addBlock(b);
    for (const p of def.pigs) this._addPig(p);

    this.birdsLeft = def.birds;
    this.state = 'idle';
    this._spawnBird();
    this.ui.setLevel(index + 1, def.name);
    this.ui.setBirds(this.birdsLeft);
    this.ui.hint('Click & drag the bird back, then release to launch');
  }

  _addBlock(b) {
    const geo = new THREE.BoxGeometry(b.w, b.h, b.d);
    const mesh = new THREE.Mesh(geo, Math.random() > 0.5 ? MAT.wood : MAT.woodL);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.position.set(b.x, b.y, b.z);
    this.scene.add(mesh);

    const body = new CANNON.Body({
      mass: b.w * b.h * b.d * 2.2,
      shape: new CANNON.Box(new CANNON.Vec3(b.w / 2, b.h / 2, b.d / 2)),
      position: new CANNON.Vec3(b.x, b.y, b.z),
    });
    body.sleepSpeedLimit = 0.25;
    this.world.addBody(body);
    this.dynamic.push({ body, mesh, kind: 'block' });
  }

  _addPig(p) {
    const g = new THREE.Group();
    const body3 = new THREE.Mesh(new THREE.SphereGeometry(p.r, 20, 16), MAT.pig.clone());
    body3.castShadow = true; g.add(body3);
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(p.r * 0.24, 10, 10), MAT.white);
    const eyeR = eyeL.clone();
    eyeL.position.set(p.r * 0.85, p.r * 0.35, p.r * 0.32);
    eyeR.position.set(p.r * 0.85, p.r * 0.35, -p.r * 0.32);
    const puL = new THREE.Mesh(new THREE.SphereGeometry(p.r * 0.11, 8, 8), MAT.black);
    const puR = puL.clone();
    puL.position.set(p.r * 1.02, p.r * 0.35, p.r * 0.32);
    puR.position.set(p.r * 1.02, p.r * 0.35, -p.r * 0.32);
    const snout = new THREE.Mesh(new THREE.CylinderGeometry(p.r * 0.4, p.r * 0.4, p.r * 0.25, 12), MAT.pig.clone());
    snout.rotation.z = Math.PI / 2; snout.position.set(p.r * 1.0, 0, 0);
    g.add(eyeL, eyeR, puL, puR, snout);
    g.position.set(p.x, p.y, p.z);
    this.scene.add(g);

    const body = new CANNON.Body({
      mass: 1.6,
      shape: new CANNON.Sphere(p.r),
      position: new CANNON.Vec3(p.x, p.y, p.z),
    });
    const obj = { body, mesh: g, kind: 'pig', health: 100, alive: true, baseMat: body3.material };
    body.addEventListener('collide', (e) => this._onPigCollide(obj, e));
    this.world.addBody(body);
    this.dynamic.push(obj);
    this.pigs.push(obj);
  }

  _onPigCollide(pig, e) {
    if (!pig.alive) return;
    const impact = Math.abs(e.contact.getImpactVelocityAlongNormal());
    if (impact > 3) {
      pig.health -= (impact - 3) * 9;
      // flash toward red as it takes damage
      const t = Math.max(0, Math.min(1, 1 - pig.health / 100));
      pig.baseMat.color.setRGB(0.4 + t * 0.5, 0.73 - t * 0.5, 0.23 - t * 0.1);
      if (pig.health <= 0) this._popPig(pig);
    }
  }

  _popPig(pig) {
    if (!pig.alive) return;
    pig.alive = false;
    this.addScore(1000);
    // Capture the pop position now; the mesh is removed during the flush.
    pig._popPos = pig.mesh.position.clone();
    // Defer physics-body removal and body spawning until after world.step().
    // Mutating the world from inside a 'collide' handler corrupts the current
    // step's contact equations (cannon-es throws on wakeUpAfterNarrowphase).
    (this._toRemove ||= []).push(pig);
  }

  _flushRemovals() {
    if (!this._toRemove || this._toRemove.length === 0) return;
    for (const pig of this._toRemove) {
      this._explode(pig._popPos || pig.mesh.position, 0x66bb3a);
      this.world.removeBody(pig.body);
      this.scene.remove(pig.mesh);
      this.dynamic = this.dynamic.filter((o) => o !== pig);
    }
    this._toRemove.length = 0;
    if (this.state !== 'won' && this.pigs.every((p) => !p.alive)) this._levelWon();
  }

  // A full explosion: rigid-body debris chunks + billowing smoke + ground dust.
  _explode(pos, color) {
    this._spawnDebris(pos, color);
    this._spawnSmoke(pos);
    this._spawnDust(pos);
  }

  _spawnDebris(pos, color) {
    this._debris ||= [];
    const n = 9;
    for (let i = 0; i < n; i++) {
      const s = 0.16 + Math.random() * 0.26;
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(s * 2, s * 2, s * 2),
        new THREE.MeshStandardMaterial({ color: i % 3 === 0 ? 0xb07a43 : color, roughness: 0.8 })
      );
      mesh.castShadow = true;
      mesh.position.set(pos.x, pos.y, pos.z);
      this.scene.add(mesh);

      const body = new CANNON.Body({ mass: 0.2, shape: new CANNON.Box(new CANNON.Vec3(s, s, s)) });
      body.position.set(pos.x, pos.y, pos.z);
      // burst outward and up
      const dir = new THREE.Vector3(Math.random() - 0.5, Math.random() * 0.9 + 0.3, Math.random() - 0.5).normalize();
      const speed = 5 + Math.random() * 7;
      body.velocity.set(dir.x * speed, dir.y * speed, dir.z * speed);
      body.angularVelocity.set((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12);
      this.world.addBody(body);
      this._debris.push({ body, mesh, life: 3.5 });
    }
  }

  _spawnSmoke(pos) {
    this._particles ||= [];
    const grp = new THREE.Group();
    for (let i = 0; i < 12; i++) {
      const shade = 0.55 + Math.random() * 0.35;
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.4 + Math.random() * 0.4, 7, 7),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(shade, shade, shade), transparent: true, opacity: 0.85, depthWrite: false })
      );
      m.position.set(pos.x + (Math.random() - 0.5), pos.y + (Math.random() - 0.5), pos.z + (Math.random() - 0.5));
      m.userData.vel = new THREE.Vector3((Math.random() - 0.5) * 2, 1.5 + Math.random() * 2, (Math.random() - 0.5) * 2);
      m.userData.grow = 1.5 + Math.random();
      grp.add(m);
    }
    grp.userData = { life: 1.3, maxLife: 1.3 };
    this.scene.add(grp);
    this._particles.push(grp);
  }

  _spawnDust(pos) {
    this._particles ||= [];
    const grp = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const m = new THREE.Mesh(
        new THREE.SphereGeometry(0.2 + Math.random() * 0.25, 6, 6),
        new THREE.MeshBasicMaterial({ color: 0xcbb389, transparent: true, opacity: 0.8, depthWrite: false })
      );
      m.position.set(pos.x, Math.max(0.2, pos.y - 0.4), pos.z);
      const ang = Math.random() * Math.PI * 2;
      const spd = 3 + Math.random() * 4;
      m.userData.vel = new THREE.Vector3(Math.cos(ang) * spd, 0.4 + Math.random() * 0.8, Math.sin(ang) * spd);
      m.userData.grow = 1.2 + Math.random();
      grp.add(m);
    }
    grp.userData = { life: 0.9, maxLife: 0.9 };
    this.scene.add(grp);
    this._particles.push(grp);
  }

  _updateParticles(dt) {
    if (!this._particles) return;
    for (let i = this._particles.length - 1; i >= 0; i--) {
      const grp = this._particles[i];
      grp.userData.life -= dt;
      const k = Math.max(0, grp.userData.life / grp.userData.maxLife);
      for (const m of grp.children) {
        m.position.addScaledVector(m.userData.vel, dt);
        m.userData.vel.multiplyScalar(0.9);
        const g = 1 + m.userData.grow * dt;
        m.scale.multiplyScalar(g);
        m.material.opacity = k * 0.85;
      }
      if (grp.userData.life <= 0) { this.scene.remove(grp); this._particles.splice(i, 1); }
    }
  }

  _updateDebris(dt) {
    if (!this._debris) return;
    for (let i = this._debris.length - 1; i >= 0; i--) {
      const d = this._debris[i];
      d.mesh.position.copy(d.body.position);
      d.mesh.quaternion.copy(d.body.quaternion);
      d.life -= dt;
      if (d.life <= 0) {
        if (d.life > -1) { d.mesh.material.transparent = true; d.mesh.material.opacity = Math.max(0, 1 + d.life); }
        if (d.life <= -1) {
          this.world.removeBody(d.body);
          this.scene.remove(d.mesh);
          this._debris.splice(i, 1);
        }
      }
    }
  }

  // ---------- bird ----------
  _spawnBird() {
    const g = new THREE.Group();
    const body3 = new THREE.Mesh(new THREE.SphereGeometry(BIRD_RADIUS, 20, 16), MAT.bird);
    body3.castShadow = true;
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(BIRD_RADIUS * 0.26, 10, 10), MAT.white);
    const eyeR = eyeL.clone();
    eyeL.position.set(BIRD_RADIUS * 0.7, BIRD_RADIUS * 0.42, BIRD_RADIUS * 0.32);
    eyeR.position.set(BIRD_RADIUS * 0.7, BIRD_RADIUS * 0.42, -BIRD_RADIUS * 0.32);
    const puL = new THREE.Mesh(new THREE.SphereGeometry(BIRD_RADIUS * 0.12, 8, 8), MAT.black);
    const puR = puL.clone();
    puL.position.set(BIRD_RADIUS * 0.9, BIRD_RADIUS * 0.42, BIRD_RADIUS * 0.32);
    puR.position.set(BIRD_RADIUS * 0.9, BIRD_RADIUS * 0.42, -BIRD_RADIUS * 0.32);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(BIRD_RADIUS * 0.3, BIRD_RADIUS * 0.6, 10), MAT.beak);
    beak.rotation.z = -Math.PI / 2; beak.position.set(BIRD_RADIUS * 1.05, 0, 0);
    g.add(body3, eyeL, eyeR, puL, puR, beak);
    g.position.copy(SLING_ANCHOR);
    this.scene.add(g);

    const body = new CANNON.Body({
      mass: 3.2,
      shape: new CANNON.Sphere(BIRD_RADIUS),
      position: new CANNON.Vec3(SLING_ANCHOR.x, SLING_ANCHOR.y, SLING_ANCHOR.z),
    });
    body.type = CANNON.Body.STATIC; // held in the sling until launched
    this.world.addBody(body);
    this.bird = { body, mesh: g };
    this.state = 'aiming';
    this.dragPoint = SLING_ANCHOR.clone();
  }

  _removeBird() {
    if (!this.bird) return;
    this.world.removeBody(this.bird.body);
    this.scene.remove(this.bird.mesh);
    this.bird = null;
  }

  // ---------- input ----------
  _initInput() {
    const el = this.renderer.domElement;
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();

    el.addEventListener('pointerdown', (e) => this._onDown(e));
    el.addEventListener('pointermove', (e) => this._onMove(e));
    window.addEventListener('pointerup', (e) => this._onUp(e));
    el.addEventListener('contextmenu', (e) => e.preventDefault());

    window.addEventListener('keydown', (e) => {
      if (e.key === 'r' || e.key === 'R') this.restartLevel();
      if (e.code === 'Space') { e.preventDefault(); if (this.state === 'flying') this._finishFlight(true); }
    });
  }

  _setPointer(e) {
    this.pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    this.pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  }

  _onDown(e) {
    if (e.button !== 0 || this.state !== 'aiming' || !this.bird) return;
    this._setPointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    // generous pick sphere around the bird
    const hit = this.raycaster.ray.distanceToPoint(this.bird.mesh.position) < BIRD_RADIUS * 2.2;
    if (!hit) return;
    this.state = 'dragging';
    this.controls.enabled = false;
    // aiming plane: through the anchor, facing the camera
    this._aimPlane = new THREE.Plane().setFromNormalAndCoplanarPoint(
      this.camera.getWorldDirection(new THREE.Vector3()).negate(),
      SLING_ANCHOR
    );
    this.ui.showPower(true);
  }

  _onMove(e) {
    if (this.state !== 'dragging') return;
    this._setPointer(e);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hitPt = new THREE.Vector3();
    if (!this.raycaster.ray.intersectPlane(this._aimPlane, hitPt)) return;

    // clamp pull distance from anchor
    const pull = hitPt.clone().sub(SLING_ANCHOR);
    if (pull.length() > MAX_PULL) pull.setLength(MAX_PULL);
    this.dragPoint = SLING_ANCHOR.clone().add(pull);

    this.bird.mesh.position.copy(this.dragPoint);
    this.bird.body.position.set(this.dragPoint.x, this.dragPoint.y, this.dragPoint.z);

    this._updateBand();
    this._updateTrajectory();
    this.ui.setPower(pull.length() / MAX_PULL);
  }

  _onUp(e) {
    if (this.state !== 'dragging') { return; }
    this.controls.enabled = true;
    this.ui.showPower(false);
    this._hideBand();
    this._hideTrajectory();

    const launch = this._launchVelocity();
    if (launch.length() < 1.5) {
      // negligible pull -> cancel back to anchor
      this.bird.mesh.position.copy(SLING_ANCHOR);
      this.bird.body.position.set(SLING_ANCHOR.x, SLING_ANCHOR.y, SLING_ANCHOR.z);
      this.state = 'aiming';
      return;
    }
    this.bird.body.type = CANNON.Body.DYNAMIC;
    this.bird.body.wakeUp();
    this.bird.body.velocity.set(launch.x, launch.y, launch.z);
    this.bird.body.angularVelocity.set(Math.random() * 4, Math.random() * 4, Math.random() * 4);
    this.state = 'flying';
    this.settleTimer = 0;
    this.birdsLeft -= 1;
    this.ui.setBirds(this.birdsLeft);
    this.ui.hint('');
  }

  _launchVelocity() {
    return SLING_ANCHOR.clone().sub(this.dragPoint).multiplyScalar(LAUNCH_K);
  }

  _updateBand() {
    const forkL = new THREE.Vector3(SLING_ANCHOR.x - 0.7, SLING_ANCHOR.y + 0.55, SLING_ANCHOR.z);
    const forkR = new THREE.Vector3(SLING_ANCHOR.x + 0.7, SLING_ANCHOR.y + 0.55, SLING_ANCHOR.z);
    this.band.geometry.setFromPoints([forkL, this.dragPoint, forkR]);
    this.band.visible = true;
  }
  _hideBand() { if (this.band) this.band.visible = false; }

  _updateTrajectory() {
    const v = this._launchVelocity();
    const p = this.dragPoint.clone();
    const vel = v.clone();
    const dt = 0.06;
    for (let i = 0; i < this.trajDots.length; i++) {
      vel.y += GRAVITY * dt;
      p.addScaledVector(vel, dt);
      const d = this.trajDots[i];
      d.position.copy(p);
      d.visible = p.y > 0.1 && i % 1 === 0;
      d.material.opacity = 0.75 * (1 - i / this.trajDots.length);
    }
  }
  _hideTrajectory() { for (const d of this.trajDots) d.visible = false; }

  // ---------- scoring / flow ----------
  addScore(n) { this.score += n; this.ui.setScore(this.score); }

  _levelWon() {
    if (this.state === 'won') return;
    this.state = 'won';
    const bonus = this.birdsLeft * 1500;
    if (bonus) this.addScore(bonus);
    setTimeout(() => {
      const isLast = this.levelIndex >= LEVELS.length - 1;
      this.ui.showOverlay({
        title: isLast ? 'You Win! 🏆' : 'Level Cleared! ⭐',
        sub: isLast
          ? `All levels beaten. Final score with a ${this.birdsLeft}-bird bonus.`
          : `Nice shot! +${bonus} bird bonus.`,
        stat: this.score,
        button: isLast ? 'Play Again' : 'Next Level',
        onClick: () => {
          this.ui.hideOverlay();
          if (isLast) { this.score = 0; this.ui.setScore(0); this.loadLevel(0); }
          else this.loadLevel(this.levelIndex + 1);
        },
      });
    }, 900);
  }

  _levelLost() {
    if (this.state === 'lost') return;
    this.state = 'lost';
    setTimeout(() => {
      this.ui.showOverlay({
        title: 'Out of Birds 😵',
        sub: 'The pigs are still standing. Give it another go!',
        stat: this.score,
        button: 'Retry Level',
        onClick: () => { this.ui.hideOverlay(); this.restartLevel(); },
      });
    }, 900);
  }

  restartLevel() {
    // reload same level; keep cumulative score
    this.ui.hideOverlay();
    this.loadLevel(this.levelIndex);
  }

  _finishFlight(force = false) {
    // called when the launched bird settles / leaves bounds
    this._removeBird();
    if (this.pigs.some((p) => p.alive)) {
      if (this.birdsLeft > 0) {
        this.state = 'idle';
        this._spawnBird();
        this.ui.hint('Click & drag the bird back, then release to launch');
      } else {
        this._levelLost();
      }
    }
  }

  // ---------- main loop ----------
  _syncMeshes() {
    for (const o of this.dynamic) {
      o.mesh.position.copy(o.body.position);
      o.mesh.quaternion.copy(o.body.quaternion);
      // pigs knocked far off the field also pop
      if (o.kind === 'pig' && o.alive && (o.body.position.y < -3 || Math.abs(o.body.position.z) > 24)) {
        this._popPig(o);
      }
    }
    if (this.bird && this.state === 'flying') {
      this.bird.mesh.position.copy(this.bird.body.position);
      this.bird.mesh.quaternion.copy(this.bird.body.quaternion);
    }
  }

  _updateFlight(dt) {
    if (this.state !== 'flying' || !this.bird) return;
    const b = this.bird.body;
    const speed = b.velocity.length();
    const out = b.position.y < -6 || Math.abs(b.position.x) > OUT_OF_BOUNDS || Math.abs(b.position.z) > OUT_OF_BOUNDS;
    if (speed < 0.6) this.settleTimer += dt; else this.settleTimer = 0;
    if (out || this.settleTimer > SETTLE_TIME) this._finishFlight();
  }

  _updatePuffs(dt) {
    if (!this._puffs) return;
    for (let i = this._puffs.length - 1; i >= 0; i--) {
      const grp = this._puffs[i];
      grp.userData.life -= dt;
      for (const m of grp.children) {
        m.position.addScaledVector(m.userData.vel, dt);
        m.userData.vel.multiplyScalar(0.92);
        m.material.opacity = Math.max(0, grp.userData.life / 0.6);
      }
      if (grp.userData.life <= 0) { this.scene.remove(grp); this._puffs.splice(i, 1); }
    }
  }

  _animate() {
    requestAnimationFrame(this._animate);
    const dt = Math.min(this._clock.getDelta(), 0.05);
    this.world.step(1 / 60, dt, 3);
    this._flushRemovals();
    this._syncMeshes();
    this._updateFlight(dt);
    this._updateParticles(dt);
    this._updateDebris(dt);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  _onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  start() {
    this.score = 0;
    this.ui.setScore(0);
    this.loadLevel(0);
  }
}
