// NameBattler 3D — エフェクト
// 斬撃の軌跡、魔法陣、飛翔体、雷、爆発、回復の光。全部その場で生成する。

import * as THREE from "three";

let SPRITE_TEXTURE = null;

function radialTexture(inner = "rgba(255,255,255,1)", mid = "rgba(255,255,255,0.35)") {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  grad.addColorStop(0, inner);
  grad.addColorStop(0.35, mid);
  grad.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}


function getSprite() {
  if (!SPRITE_TEXTURE) SPRITE_TEXTURE = radialTexture();
  return SPRITE_TEXTURE;
}


const ELEMENT_COLORS = {
  physical: 0xfff0d0,
  slash: 0xcfe8ff,
  impact: 0xffc46a,
  shadow: 0x8a5cff,
  wind: 0xa8f0d8,
  stone: 0xc8a878,
  power: 0xff9a4a,
  arcane: 0x9a7bff,
  fire: 0xff6a2a,
  dark: 0xb02cf0,
  lightning: 0x8ab4ff,
  holy: 0xffe6a0,
  star: 0xa8e0ff,
  mist: 0x8fd8e8,
  barrier: 0x7ad8ff,
  curse: 0x9b2f7a
};

export function elementColor(element) {
  return new THREE.Color(ELEMENT_COLORS[element] || ELEMENT_COLORS.physical);
}

export class VfxSystem {
  constructor(scene) {
    this.scene = scene;
    this.effects = [];
    this.lightPool = [];
    for (let i = 0; i < 4; i += 1) {
      const light = new THREE.PointLight(0xffffff, 0, 14, 2);
      light.visible = false;
      scene.add(light);
      this.lightPool.push({ light, busy: false });
    }
    this.shakeAmount = 0;
    this.timeScale = 1;
  }

  add(effect) {
    this.effects.push(effect);
    return effect;
  }

  flash(position, color, intensity = 30, duration = 0.4) {
    const slot = this.lightPool.find((item) => !item.busy) || this.lightPool[0];
    slot.busy = true;
    slot.light.visible = true;
    slot.light.color.set(color);
    slot.light.position.copy(position);
    slot.light.intensity = intensity;
    let t = 0;
    this.add({
      update: (dt) => {
        t += dt;
        const k = 1 - t / duration;
        slot.light.intensity = intensity * Math.max(0, k * k);
        if (t >= duration) {
          slot.light.visible = false;
          slot.busy = false;
          return false;
        }
        return true;
      }
    });
  }

  update(dt) {
    const scaled = dt * this.timeScale;
    for (let i = this.effects.length - 1; i >= 0; i -= 1) {
      if (!this.effects[i].update(scaled, dt)) {
        this.effects[i].dispose?.();
        this.effects.splice(i, 1);
      }
    }
  }

  clear() {
    this.effects.forEach((effect) => effect.dispose?.());
    this.effects.length = 0;
    this.lightPool.forEach((slot) => { slot.busy = false; slot.light.visible = false; });
  }

  // --- 個別のエフェクト ---

  /** 粒子。爆ぜる火花・魔力の粒。 */
  particles(origin, {
    color = 0xffffff, count = 40, speed = 6, spread = 1, size = 0.14,
    gravity = -9, life = 0.8, drag = 2.4, direction = null, additive = true, sizeDecay = true
  } = {}) {
    const positions = new Float32Array(count * 3);
    const velocities = [];
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = origin.x;
      positions[i * 3 + 1] = origin.y;
      positions[i * 3 + 2] = origin.z;
      const dir = new THREE.Vector3(
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2,
        (Math.random() - 0.5) * 2
      ).normalize();
      if (direction) dir.lerp(direction, 0.6).normalize();
      dir.multiplyScalar(speed * (0.4 + Math.random() * 0.6) * spread);
      velocities.push(dir);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color, size, map: getSprite(), transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      sizeAttenuation: true, opacity: 1
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    let t = 0;
    return this.add({
      update: (dt) => {
        t += dt;
        const k = t / life;
        const attr = geo.attributes.position;
        for (let i = 0; i < count; i += 1) {
          const v = velocities[i];
          v.y += gravity * dt;
          v.multiplyScalar(Math.max(0, 1 - drag * dt));
          attr.array[i * 3] += v.x * dt;
          attr.array[i * 3 + 1] += v.y * dt;
          attr.array[i * 3 + 2] += v.z * dt;
        }
        attr.needsUpdate = true;
        mat.opacity = Math.max(0, 1 - k);
        if (sizeDecay) mat.size = size * Math.max(0.1, 1 - k * 0.7);
        return t < life;
      },
      dispose: () => { this.scene.remove(points); geo.dispose(); mat.dispose(); }
    });
  }

  /** 衝撃の輪。地面や当たった場所に広がる。 */
  ring(position, {
    color = 0xffffff, radius = 2.4, thickness = 0.06, life = 0.55,
    orientation = "billboard", camera = null, startScale = 0.12, opacity = 1
  } = {}) {
    const geo = new THREE.RingGeometry(radius * 0.86, radius, 48);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(position);
    if (orientation === "ground") mesh.rotation.x = -Math.PI / 2;
    mesh.scale.setScalar(startScale);
    this.scene.add(mesh);
    let t = 0;
    return this.add({
      update: (dt) => {
        t += dt;
        const k = Math.min(1, t / life);
        mesh.scale.setScalar(startScale + (1 - startScale) * (1 - Math.pow(1 - k, 3)));
        mat.opacity = opacity * Math.max(0, 1 - k * k);
        if (orientation === "billboard" && camera) mesh.quaternion.copy(camera.quaternion);
        return t < life;
      },
      dispose: () => { this.scene.remove(mesh); geo.dispose(); mat.dispose(); }
    });
  }

  /** 斬撃の弧。剣の通り道を面で描く。 */
  slashArc(position, {
    color = 0xffffff, radius = 1.15, arc = Math.PI * 1.05, width = 0.34,
    life = 0.3, tilt = 0.5, spin = 0, thickness = 26
  } = {}) {
    const segments = thickness;
    const positions = [];
    const colors = [];
    const indices = [];
    const base = new THREE.Color(color);
    for (let i = 0; i <= segments; i += 1) {
      const t = i / segments;
      const a = -arc / 2 + arc * t;
      const inner = radius - width * (0.35 + 0.65 * Math.sin(Math.PI * t));
      const outer = radius + width * 0.25 * Math.sin(Math.PI * t);
      positions.push(Math.cos(a) * inner, Math.sin(a) * inner, 0);
      positions.push(Math.cos(a) * outer, Math.sin(a) * outer, 0);
      const fade = Math.sin(Math.PI * t);
      colors.push(base.r * fade, base.g * fade, base.b * fade);
      colors.push(base.r * fade * 1.6, base.g * fade * 1.6, base.b * fade * 1.6);
      if (i < segments) {
        const o = i * 2;
        indices.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity: 1,
      side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(position);
    mesh.rotation.z = tilt;
    mesh.rotation.y = spin;
    this.scene.add(mesh);
    let t = 0;
    return this.add({
      update: (dt) => {
        t += dt;
        const k = t / life;
        mat.opacity = Math.max(0, 1 - k * k);
        mesh.scale.setScalar(1 + k * 0.32);
        return t < life;
      },
      dispose: () => { this.scene.remove(mesh); geo.dispose(); mat.dispose(); }
    });
  }

  /** 魔法陣。詠唱中に足元へ出す。 */
  magicCircle(position, { color = 0x9a7bff, radius = 1.5, life = 1.6, rings = 3 } = {}) {
    const group = new THREE.Group();
    group.position.copy(position);
    group.position.y += 0.02;
    group.rotation.x = -Math.PI / 2;
    const mats = [];
    for (let i = 0; i < rings; i += 1) {
      const r = radius * (0.5 + i * 0.28);
      const geo = new THREE.RingGeometry(r * 0.94, r, 64, 1, 0, Math.PI * (1.4 + Math.random() * 0.5));
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      mats.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.userData.spin = (i % 2 === 0 ? 1 : -1) * (0.6 + i * 0.4);
      group.add(mesh);
    }
    // ルーン代わりの小さな四角を円周に並べる
    const runeMat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
    });
    mats.push(runeMat);
    const runeGroup = new THREE.Group();
    for (let i = 0; i < 12; i += 1) {
      const a = (i / 12) * Math.PI * 2;
      const geo = new THREE.PlaneGeometry(0.09, 0.16 + Math.random() * 0.1);
      const mesh = new THREE.Mesh(geo, runeMat);
      mesh.position.set(Math.cos(a) * radius * 1.06, Math.sin(a) * radius * 1.06, 0.01);
      mesh.rotation.z = a;
      runeGroup.add(mesh);
    }
    runeGroup.userData.spin = -0.9;
    group.add(runeGroup);
    this.scene.add(group);
    let t = 0;
    return this.add({
      update: (dt) => {
        t += dt;
        const k = t / life;
        const fade = k < 0.18 ? k / 0.18 : k > 0.82 ? Math.max(0, (1 - k) / 0.18) : 1;
        mats.forEach((mat) => { mat.opacity = fade * 0.92; });
        group.children.forEach((child) => {
          child.rotation.z += (child.userData.spin || 0) * dt;
        });
        group.scale.setScalar(0.6 + 0.4 * Math.min(1, k * 4));
        return t < life;
      },
      dispose: () => { this.scene.remove(group); group.traverse((o) => o.geometry?.dispose?.()); mats.forEach((m) => m.dispose()); }
    });
  }

  /** 飛翔体。魔法弾。到達時に onArrive を呼ぶ。 */
  projectile(from, to, {
    color = 0xff6a2a, size = 0.22, duration = 0.42, arcHeight = 0.6,
    trail = true, onArrive = null, spin = true, shape = "sphere"
  } = {}) {
    const group = new THREE.Group();
    const coreGeo = shape === "shard"
      ? new THREE.OctahedronGeometry(size, 1)
      : new THREE.IcosahedronGeometry(size, 2);
    const coreMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
    const core = new THREE.Mesh(coreGeo, coreMat);
    group.add(core);
    const haloGeo = new THREE.SphereGeometry(size * 2.1, 16, 12);
    const haloMat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false
    });
    group.add(new THREE.Mesh(haloGeo, haloMat));
    group.position.copy(from);
    this.scene.add(group);

    const trailPositions = [];
    let trailMesh = null; let trailGeo = null; let trailMat = null;
    if (trail) {
      trailGeo = new THREE.BufferGeometry();
      const arr = new Float32Array(48 * 3);
      trailGeo.setAttribute("position", new THREE.BufferAttribute(arr, 3));
      trailMat = new THREE.PointsMaterial({
        color, size: size * 1.7, map: getSprite(), transparent: true, opacity: 0.7,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      trailMesh = new THREE.Points(trailGeo, trailMat);
      trailMesh.frustumCulled = false;
      this.scene.add(trailMesh);
    }

    let t = 0;
    let arrived = false;
    const mid = from.clone().lerp(to, 0.5);
    mid.y += arcHeight;
    return this.add({
      update: (dt) => {
        t += dt;
        const k = Math.min(1, t / duration);
        // 2次ベジエで少し弧を描かせる
        const a = from.clone().lerp(mid, k);
        const b = mid.clone().lerp(to, k);
        group.position.copy(a.lerp(b, k));
        if (spin) { core.rotation.x += dt * 6; core.rotation.y += dt * 8; }
        if (trailMesh) {
          trailPositions.unshift(group.position.clone());
          if (trailPositions.length > 48) trailPositions.pop();
          const attr = trailGeo.attributes.position;
          for (let i = 0; i < 48; i += 1) {
            const p = trailPositions[Math.min(i, trailPositions.length - 1)] || group.position;
            attr.array[i * 3] = p.x; attr.array[i * 3 + 1] = p.y; attr.array[i * 3 + 2] = p.z;
          }
          attr.needsUpdate = true;
        }
        if (k >= 1 && !arrived) {
          arrived = true;
          onArrive?.(group.position.clone());
          group.visible = false;
          if (trailMat) trailMat.opacity = 0.4;
        }
        if (arrived && trailMat) {
          trailMat.opacity = Math.max(0, trailMat.opacity - dt * 2.4);
          return trailMat.opacity > 0.01;
        }
        return true;
      },
      dispose: () => {
        this.scene.remove(group);
        coreGeo.dispose(); coreMat.dispose(); haloGeo.dispose(); haloMat.dispose();
        if (trailMesh) { this.scene.remove(trailMesh); trailGeo.dispose(); trailMat.dispose(); }
      }
    });
  }

  /** 雷。空から落として相手に当てる。 */
  lightning(from, to, { color = 0x8ab4ff, life = 0.42, branches = 3, jitter = 0.5 } = {}) {
    const group = new THREE.Group();
    const mats = [];
    const makeBolt = (a, b, width, segments) => {
      const pts = [];
      for (let i = 0; i <= segments; i += 1) {
        const k = i / segments;
        const p = a.clone().lerp(b, k);
        if (i > 0 && i < segments) {
          p.x += (Math.random() - 0.5) * jitter;
          p.z += (Math.random() - 0.5) * jitter;
          p.y += (Math.random() - 0.5) * jitter * 0.3;
        }
        pts.push(p);
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, segments * 2, width, 5, false);
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 1, blending: THREE.AdditiveBlending, depthWrite: false
      });
      mats.push(mat);
      group.add(new THREE.Mesh(geo, mat));
    };
    makeBolt(from, to, 0.05, 10);
    makeBolt(from, to, 0.11, 8);
    for (let i = 0; i < branches; i += 1) {
      const k = 0.3 + Math.random() * 0.5;
      const start = from.clone().lerp(to, k);
      const end = start.clone().add(new THREE.Vector3(
        (Math.random() - 0.5) * 2.4, -Math.random() * 1.2, (Math.random() - 0.5) * 2.4
      ));
      makeBolt(start, end, 0.028, 5);
    }
    this.scene.add(group);
    let t = 0;
    return this.add({
      update: (dt) => {
        t += dt;
        const k = t / life;
        const flicker = Math.random() > 0.25 ? 1 : 0.25;
        mats.forEach((mat) => { mat.opacity = Math.max(0, 1 - k) * flicker; });
        return t < life;
      },
      dispose: () => { this.scene.remove(group); group.traverse((o) => o.geometry?.dispose?.()); mats.forEach((m) => m.dispose()); }
    });
  }

  /** 回復・聖光の柱。 */
  pillar(position, { color = 0xffe6a0, radius = 0.9, height = 5, life = 1.2, rising = true } = {}) {
    const group = new THREE.Group();
    group.position.copy(position);
    const geo = new THREE.CylinderGeometry(radius * 0.6, radius, height, 24, 1, true);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0.22, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const cyl = new THREE.Mesh(geo, mat);
    cyl.position.y = height / 2;
    group.add(cyl);
    this.scene.add(group);
    const motes = this.particles(position.clone().add(new THREE.Vector3(0, 0.2, 0)), {
      color, count: 60, speed: 2.2, gravity: rising ? 3.4 : -2, life: life * 0.9, size: 0.13, spread: 0.7, drag: 0.6
    });
    let t = 0;
    return this.add({
      update: (dt) => {
        t += dt;
        const k = t / life;
        mat.opacity = 0.26 * Math.sin(Math.PI * Math.min(1, k));
        cyl.rotation.y += dt * 1.4;
        cyl.scale.set(1 + k * 0.2, 1, 1 + k * 0.2);
        return t < life;
      },
      dispose: () => { this.scene.remove(group); geo.dispose(); mat.dispose(); }
    });
  }

  /** 空から降る光の刃。星詠み用。 */
  starfall(position, { color = 0xa8e0ff, count = 7, life = 1.0, onEachHit = null } = {}) {
    const group = new THREE.Group();
    const mats = [];
    const beams = [];
    for (let i = 0; i < count; i += 1) {
      const geo = new THREE.CylinderGeometry(0.05, 0.16, 9, 8, 1, true);
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0, side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending, depthWrite: false
      });
      mats.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      const angle = Math.random() * Math.PI * 2;
      const dist = Math.random() * 1.6;
      mesh.position.set(
        position.x + Math.cos(angle) * dist,
        position.y + 6,
        position.z + Math.sin(angle) * dist
      );
      group.add(mesh);
      beams.push({ mesh, mat, delay: i * (life * 0.55 / count), fired: false });
    }
    this.scene.add(group);
    let t = 0;
    return this.add({
      update: (dt) => {
        t += dt;
        beams.forEach((beam) => {
          const local = t - beam.delay;
          if (local < 0) return;
          const k = Math.min(1, local / 0.32);
          beam.mesh.position.y = position.y + 6 - k * 6;
          beam.mat.opacity = Math.sin(Math.PI * k) * 0.95;
          if (k >= 1 && !beam.fired) {
            beam.fired = true;
            onEachHit?.(new THREE.Vector3(beam.mesh.position.x, position.y, beam.mesh.position.z));
          }
        });
        return t < life;
      },
      dispose: () => { this.scene.remove(group); group.traverse((o) => o.geometry?.dispose?.()); mats.forEach((m) => m.dispose()); }
    });
  }

  /** 闇の触手。呪い・闇属性用。 */
  tendrils(position, { color = 0xb02cf0, count = 6, life = 0.9, radius = 1.2 } = {}) {
    const group = new THREE.Group();
    group.position.copy(position);
    const mats = [];
    const arms = [];
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const pts = [];
      for (let s = 0; s <= 5; s += 1) {
        const k = s / 5;
        pts.push(new THREE.Vector3(
          Math.cos(a + k * 1.6) * radius * k,
          k * 2.1 + Math.sin(k * 3) * 0.2,
          Math.sin(a + k * 1.6) * radius * k
        ));
      }
      const curve = new THREE.CatmullRomCurve3(pts);
      const geo = new THREE.TubeGeometry(curve, 22, 0.055, 6, false);
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false
      });
      mats.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.scale.y = 0.1;
      group.add(mesh);
      arms.push(mesh);
    }
    this.scene.add(group);
    let t = 0;
    return this.add({
      update: (dt) => {
        t += dt;
        const k = t / life;
        const grow = Math.min(1, k * 2.4);
        arms.forEach((mesh, i) => {
          mesh.scale.y = 0.1 + grow * 0.9;
          mesh.rotation.y = Math.sin(t * 2 + i) * 0.28;
        });
        mats.forEach((mat) => { mat.opacity = Math.sin(Math.PI * Math.min(1, k)) * 0.9; });
        group.rotation.y += dt * 0.8;
        return t < life;
      },
      dispose: () => { this.scene.remove(group); group.traverse((o) => o.geometry?.dispose?.()); mats.forEach((m) => m.dispose()); }
    });
  }

  /** 結界・バフのドーム。 */
  dome(position, { color = 0x7ad8ff, radius = 1.25, life = 1.1 } = {}) {
    const geo = new THREE.SphereGeometry(radius, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const mat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0, side: THREE.DoubleSide, wireframe: false,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.copy(position);
    const wireGeo = new THREE.SphereGeometry(radius * 1.01, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const wireMat = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0, wireframe: true, blending: THREE.AdditiveBlending, depthWrite: false
    });
    const wire = new THREE.Mesh(wireGeo, wireMat);
    wire.position.copy(position);
    this.scene.add(mesh); this.scene.add(wire);
    let t = 0;
    return this.add({
      update: (dt) => {
        t += dt;
        const k = t / life;
        const fade = Math.sin(Math.PI * Math.min(1, k));
        mat.opacity = fade * 0.22;
        wireMat.opacity = fade * 0.5;
        const s = 0.4 + 0.6 * Math.min(1, k * 3);
        mesh.scale.setScalar(s); wire.scale.setScalar(s);
        wire.rotation.y += dt * 0.9;
        return t < life;
      },
      dispose: () => {
        this.scene.remove(mesh); this.scene.remove(wire);
        geo.dispose(); mat.dispose(); wireGeo.dispose(); wireMat.dispose();
      }
    });
  }

  /** 地面のひび・衝撃。 */
  groundCrack(position, { color = 0xffa050, count = 8, life = 0.9, length = 2.2 } = {}) {
    const group = new THREE.Group();
    group.position.copy(position);
    group.position.y += 0.03;
    const mats = [];
    for (let i = 0; i < count; i += 1) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const len = length * (0.5 + Math.random() * 0.7);
      const geo = new THREE.PlaneGeometry(0.09, len);
      geo.translate(0, len / 2, 0);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        color, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide
      });
      mats.push(mat);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.rotation.y = a;
      mesh.scale.y = 0.1;
      group.add(mesh);
    }
    this.scene.add(group);
    let t = 0;
    return this.add({
      update: (dt) => {
        t += dt;
        const k = t / life;
        const grow = Math.min(1, k * 4);
        group.children.forEach((child) => { child.scale.y = grow; });
        mats.forEach((mat) => { mat.opacity = Math.max(0, 1 - k) * 0.9; });
        return t < life;
      },
      dispose: () => { this.scene.remove(group); group.traverse((o) => o.geometry?.dispose?.()); mats.forEach((m) => m.dispose()); }
    });
  }

  /** ステータス変化の上昇・下降矢印風リング。 */
  statusSpiral(position, { color = 0xffd070, up = true, life = 1.0, count = 22 } = {}) {
    const positions = new Float32Array(count * 3);
    const phases = [];
    for (let i = 0; i < count; i += 1) {
      phases.push({ angle: Math.random() * Math.PI * 2, radius: 0.4 + Math.random() * 0.5, offset: Math.random() });
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color, size: 0.2, map: getSprite(), transparent: true, opacity: 1,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    let t = 0;
    return this.add({
      update: (dt) => {
        t += dt;
        const k = t / life;
        const attr = geo.attributes.position;
        phases.forEach((p, i) => {
          const local = (k + p.offset) % 1;
          const y = up ? local * 2.4 : (1 - local) * 2.4;
          const a = p.angle + local * (up ? 5.5 : -5.5);
          attr.array[i * 3] = position.x + Math.cos(a) * p.radius;
          attr.array[i * 3 + 1] = position.y + y;
          attr.array[i * 3 + 2] = position.z + Math.sin(a) * p.radius;
        });
        attr.needsUpdate = true;
        mat.opacity = Math.max(0, 1 - k);
        return t < life;
      },
      dispose: () => { this.scene.remove(points); geo.dispose(); mat.dispose(); }
    });
  }
}

/**
 * 武器の軌跡。毎フレーム刃先と根元をサンプリングして帯を作る。
 * 振っているあいだだけ enable する。
 */
export class WeaponTrail {
  constructor(scene, color, { length = 14, opacity = 0.9 } = {}) {
    this.scene = scene;
    this.length = length;
    this.samples = [];
    this.enabled = false;
    this.fade = 0;
    const positions = new Float32Array(length * 2 * 3);
    const colors = new Float32Array(length * 2 * 3);
    const indices = [];
    for (let i = 0; i < length - 1; i += 1) {
      const o = i * 2;
      indices.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    this.geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    this.geometry.setIndex(indices);
    this.material = new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, opacity, side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending, depthWrite: false
    });
    this.mesh = new THREE.Mesh(this.geometry, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.color = new THREE.Color(color);
    scene.add(this.mesh);
  }

  setColor(color) {
    this.color.set(color);
  }

  start() {
    this.enabled = true;
    this.samples.length = 0;
    this.fade = 1;
    this.mesh.visible = true;
  }

  stop() {
    this.enabled = false;
  }

  update(dt, tipPosition, basePosition) {
    if (this.enabled && tipPosition && basePosition) {
      this.samples.unshift({ tip: tipPosition.clone(), base: basePosition.clone() });
      if (this.samples.length > this.length) this.samples.pop();
    } else if (this.samples.length) {
      this.fade = Math.max(0, this.fade - dt * 4);
      if (this.fade <= 0) {
        this.samples.length = 0;
        this.mesh.visible = false;
        return;
      }
    } else {
      this.mesh.visible = false;
      return;
    }
    if (this.samples.length < 2) return;
    const pos = this.geometry.attributes.position;
    const col = this.geometry.attributes.color;
    for (let i = 0; i < this.length; i += 1) {
      const s = this.samples[Math.min(i, this.samples.length - 1)];
      const k = 1 - i / this.length;
      const strength = k * k * this.fade;
      pos.array[i * 6] = s.base.x; pos.array[i * 6 + 1] = s.base.y; pos.array[i * 6 + 2] = s.base.z;
      pos.array[i * 6 + 3] = s.tip.x; pos.array[i * 6 + 4] = s.tip.y; pos.array[i * 6 + 5] = s.tip.z;
      col.array[i * 6] = this.color.r * strength * 0.5;
      col.array[i * 6 + 1] = this.color.g * strength * 0.5;
      col.array[i * 6 + 2] = this.color.b * strength * 0.5;
      col.array[i * 6 + 3] = this.color.r * strength * 1.8;
      col.array[i * 6 + 4] = this.color.g * strength * 1.8;
      col.array[i * 6 + 5] = this.color.b * strength * 1.8;
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    this.mesh.visible = true;
  }

  dispose() {
    this.scene.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }
}

export { getSprite };
