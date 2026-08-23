// NameBattler 3D — 戦場
// ステージ帯ごとに地形・空・光・小物を組み立てる。テクスチャ画像は使わない。

import * as THREE from "three";

function hash2(x, y) {
  let h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

function valueNoise(x, y) {
  const xi = Math.floor(x); const yi = Math.floor(y);
  const xf = x - xi; const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hash2(xi, yi);
  const b = hash2(xi + 1, yi);
  const c = hash2(xi, yi + 1);
  const d = hash2(xi + 1, yi + 1);
  return THREE.MathUtils.lerp(THREE.MathUtils.lerp(a, b, u), THREE.MathUtils.lerp(c, d, u), v);
}

function fbm(x, y, octaves = 4) {
  let sum = 0; let amp = 0.5; let freq = 1;
  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise(x * freq, y * freq) * amp;
    freq *= 2; amp *= 0.5;
  }
  return sum;
}

const SKY_VERT = `
varying vec3 vWorld;
void main() {
  vWorld = normalize((modelMatrix * vec4(position, 1.0)).xyz - cameraPosition);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const SKY_FRAG = `
uniform vec3 topColor;
uniform vec3 midColor;
uniform vec3 horizonColor;
uniform float time;
uniform float starAmount;
varying vec3 vWorld;

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

void main() {
  float h = normalize(vWorld).y;
  float t = clamp(h * 0.5 + 0.5, 0.0, 1.0);
  vec3 color = mix(horizonColor, midColor, smoothstep(0.42, 0.62, t));
  color = mix(color, topColor, smoothstep(0.58, 0.95, t));
  if (starAmount > 0.0 && h > 0.02) {
    vec2 sp = vWorld.xz / max(0.08, vWorld.y) * 6.0;
    vec2 cell = floor(sp);
    float rnd = hash(cell);
    float star = step(0.9965 - starAmount * 0.004, rnd);
    float twinkle = 0.6 + 0.4 * sin(time * 2.0 + rnd * 40.0);
    color += vec3(star * twinkle * smoothstep(0.0, 0.4, h)) * 1.4;
  }
  gl_FragColor = vec4(color, 1.0);
}`;

function buildSky(config) {
  const geo = new THREE.SphereGeometry(240, 32, 20);
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      horizonColor: { value: new THREE.Color(config.sky[2]) },
      midColor: { value: new THREE.Color(config.sky[1]) },
      topColor: { value: new THREE.Color(config.sky[0]) },
      time: { value: 0 },
      starAmount: { value: config.id === "castle" || config.id === "void" || config.id === "duel" ? 1 : 0 }
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  return { mesh, mat };
}

// 地面の高さ。地形生成と小物の設置で同じ式を使い、浮き・埋まりを防ぐ。
const FLAT_RADIUS = 9.5;

function terrainHeight(x, z, config) {
  const dist = Math.hypot(x, z);
  const falloff = THREE.MathUtils.smoothstep(dist, FLAT_RADIUS, FLAT_RADIUS + 22);
  const n = fbm(x * 0.045 + 7.3, z * 0.045 - 3.1, 4);
  const ridge = fbm(x * 0.012, z * 0.012, 3);
  if (config.id === "void") return (n - 0.5) * 1.2 * falloff - Math.pow(falloff, 1.6) * 16;
  return (n - 0.5) * 3.4 * falloff + (ridge - 0.5) * 12 * Math.pow(falloff, 2.2);
}

function buildGround(config, quality) {
  const size = 140;
  const segments = quality === "low" ? 48 : quality === "medium" ? 80 : 128;
  const geo = new THREE.PlaneGeometry(size, size, segments, segments);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const base = new THREE.Color(config.ground);
  const accent = new THREE.Color(config.groundAccent);
  const tmp = new THREE.Color();
  for (let i = 0; i < pos.count; i += 1) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    // 戦う場所は平らにして、外側に向かって起伏をつける。
    const height = terrainHeight(x, z, config);
    const n = fbm(x * 0.045 + 7.3, z * 0.045 - 3.1, 4);
    pos.setY(i, height);
    const mix = THREE.MathUtils.clamp(n * 0.85 + (height + 2) * 0.05, 0, 1);
    tmp.copy(base).lerp(accent, mix);
    const shade = 0.86 + hash2(x * 3.1, z * 2.7) * 0.28;
    colors[i * 3] = tmp.r * shade;
    colors[i * 3 + 1] = tmp.g * shade;
    colors[i * 3 + 2] = tmp.b * shade;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: config.id === "frost" ? 0.42 : config.id === "lava" ? 0.94 : 0.88,
    metalness: config.id === "frost" ? 0.1 : 0.04,
    flatShading: false
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.receiveShadow = true;
  return mesh;
}

function scatter(parent, geometry, material, count, placer) {
  const mesh = new THREE.InstancedMesh(geometry, material, count);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i += 1) {
    placer(dummy, i);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  parent.add(mesh);
  return mesh;
}

// y は地面からの持ち上げ量。地形の高さに乗せて置く。
function ringPlacement(dummy, i, count, { min = 12, max = 34, y = 0, config } = {}) {
  const angle = (i / count) * Math.PI * 2 + hash2(i, 3) * 0.9;
  const dist = min + hash2(i, 7) * (max - min);
  const x = Math.cos(angle) * dist;
  const z = Math.sin(angle) * dist;
  dummy.position.set(x, (config ? terrainHeight(x, z, config) : 0) + y, z);
  dummy.rotation.set(0, hash2(i, 11) * Math.PI * 2, 0);
  const s = 0.6 + hash2(i, 13) * 0.9;
  dummy.scale.set(s, s, s);
}

function buildProps(group, config, quality) {
  const dense = quality === "low" ? 0.4 : quality === "medium" ? 0.7 : 1;
  const lights = [];
  const animated = [];

  if (config.props === "grass") {
    const rockGeo = new THREE.DodecahedronGeometry(0.8, 0);
    const rockMat = new THREE.MeshStandardMaterial({ color: config.rock, roughness: 0.94, flatShading: true });
    scatter(group, rockGeo, rockMat, Math.round(40 * dense), (d, i) => {
      ringPlacement(d, i, Math.round(40 * dense), { min: 11, max: 40, y: -0.2, config });
    });
    const treeGeo = new THREE.ConeGeometry(1.5, 5.4, 7);
    const treeMat = new THREE.MeshStandardMaterial({ color: 0x1c3a24, roughness: 0.95, flatShading: true });
    scatter(group, treeGeo, treeMat, Math.round(46 * dense), (d, i) => {
      ringPlacement(d, i, Math.round(46 * dense), { min: 22, max: 58, y: 2, config });
      d.scale.multiplyScalar(1 + hash2(i, 17) * 0.7);
    });
    // 草。戦う場所を隠さないよう、低くして外側にだけ生やす。
    const bladeGeo = new THREE.ConeGeometry(0.07, 0.34, 3);
    const bladeMat = new THREE.MeshStandardMaterial({ color: 0x4f8a3c, roughness: 0.9, flatShading: true });
    scatter(group, bladeGeo, bladeMat, Math.round(420 * dense), (d, i) => {
      const angle = hash2(i, 21) * Math.PI * 2;
      const dist = 7.5 + hash2(i, 23) * 15;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      d.position.set(x, terrainHeight(x, z, config) + 0.14, z);
      d.rotation.set(hash2(i, 29) * 0.24 - 0.12, hash2(i, 31) * 3, hash2(i, 37) * 0.24 - 0.12);
      d.scale.setScalar(0.6 + hash2(i, 41) * 0.7);
    });
  }

  if (config.props === "pillars" || config.props === "arena") {
    const pillarGeo = new THREE.CylinderGeometry(0.62, 0.78, 6.4, 10);
    const pillarMat = new THREE.MeshStandardMaterial({ color: config.rock, roughness: 0.86, metalness: 0.06, flatShading: false });
    const count = config.props === "arena" ? 16 : 14;
    scatter(group, pillarGeo, pillarMat, count, (d, i) => {
      const angle = (i / count) * Math.PI * 2;
      const dist = config.props === "arena" ? 13.5 : 12 + hash2(i, 5) * 5;
      const broken = hash2(i, 9);
      const px = Math.cos(angle) * dist;
      const pz = Math.sin(angle) * dist;
      d.position.set(px, terrainHeight(px, pz, config) + 3.2 - (broken > 0.6 ? 1.8 : 0), pz);
      d.rotation.set(broken > 0.8 ? 0.12 : 0, angle, 0);
      d.scale.set(1, broken > 0.6 ? 0.5 : 1, 1);
    });
    // 篝火
    const braziers = config.props === "arena" ? 8 : 6;
    for (let i = 0; i < braziers; i += 1) {
      const angle = (i / braziers) * Math.PI * 2 + 0.3;
      const dist = 10.5;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      const base = terrainHeight(x, z, config);
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.34, 0.2, 0.4, 8),
        new THREE.MeshStandardMaterial({ color: 0x3a3138, roughness: 0.8, metalness: 0.5 })
      );
      bowl.position.set(x, base + 1.6, z);
      bowl.castShadow = true;
      group.add(bowl);
      const stand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.16, 1.5, 6),
        new THREE.MeshStandardMaterial({ color: 0x2c262c, roughness: 0.85, metalness: 0.4 })
      );
      stand.position.set(x, base + 0.75, z);
      stand.castShadow = true;
      group.add(stand);
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.26, 0.7, 8),
        new THREE.MeshBasicMaterial({ color: 0xffa03c, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      flame.position.set(x, base + 2.1, z);
      group.add(flame);
      animated.push({ obj: flame, kind: "flame", seed: i });
      if (quality !== "low" && i % 2 === 0) {
        const light = new THREE.PointLight(0xff9040, 12, 18, 2);
        light.position.set(x, base + 2.2, z);
        group.add(light);
        lights.push({ light, seed: i });
      }
    }
  }

  if (config.props === "lava") {
    const spireGeo = new THREE.ConeGeometry(1.3, 6, 6);
    const spireMat = new THREE.MeshStandardMaterial({ color: config.rock, roughness: 0.95, flatShading: true });
    scatter(group, spireGeo, spireMat, Math.round(34 * dense), (d, i) => {
      ringPlacement(d, i, Math.round(34 * dense), { min: 14, max: 46, y: 2.2, config });
      d.scale.multiplyScalar(1 + hash2(i, 19) * 1.1);
    });
    // 溶岩の流れ
    const lavaMat = new THREE.MeshBasicMaterial({ color: 0xff5a1e });
    const lavaGeo = new THREE.PlaneGeometry(1, 1);
    lavaGeo.rotateX(-Math.PI / 2);
    const lava = scatter(group, lavaGeo, lavaMat, Math.round(26 * dense), (d, i) => {
      const angle = hash2(i, 43) * Math.PI * 2;
      const dist = 9 + hash2(i, 47) * 26;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      // 溶岩は地形に沿わせる。浮かせると紙を貼ったように見える。
      d.position.set(x, terrainHeight(x, z, config) + 0.05, z);
      d.rotation.set(0, hash2(i, 53) * 3, 0);
      d.scale.set(1.6 + hash2(i, 57) * 3.4, 1, 0.8 + hash2(i, 59) * 1.8);
    });
    lava.castShadow = false;
    animated.push({ obj: lava, kind: "lava" });
    const glow = new THREE.PointLight(0xff5a20, 22, 46, 2);
    glow.position.set(0, -1.2, 0);
    group.add(glow);
    lights.push({ light: glow, seed: 0, pulse: 0.3 });
  }

  if (config.props === "ice") {
    const shardGeo = new THREE.ConeGeometry(0.9, 4.6, 5);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0xbfe4f2, roughness: 0.14, metalness: 0.06, flatShading: true,
      transparent: true, opacity: 0.86
    });
    scatter(group, shardGeo, shardMat, Math.round(48 * dense), (d, i) => {
      ringPlacement(d, i, Math.round(48 * dense), { min: 11, max: 44, y: 1.6, config });
      d.rotation.z = (hash2(i, 61) - 0.5) * 0.5;
      d.scale.multiplyScalar(0.7 + hash2(i, 67) * 1.3);
    });
    const peakGeo = new THREE.ConeGeometry(6, 20, 6);
    const peakMat = new THREE.MeshStandardMaterial({ color: 0x9dc2d8, roughness: 0.6, flatShading: true });
    scatter(group, peakGeo, peakMat, 10, (d, i) => {
      const angle = (i / 10) * Math.PI * 2 + 0.4;
      const dist = 52 + hash2(i, 71) * 18;
      const x = Math.cos(angle) * dist;
      const z = Math.sin(angle) * dist;
      d.position.set(x, terrainHeight(x, z, config) + 4, z);
      d.scale.setScalar(1 + hash2(i, 73) * 1.4);
    });
  }

  if (config.props === "void") {
    const shardGeo = new THREE.OctahedronGeometry(1, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0x2a1c52, roughness: 0.4, metalness: 0.4, flatShading: true,
      emissive: 0x4a2c9a, emissiveIntensity: 0.5
    });
    const shards = scatter(group, shardGeo, shardMat, Math.round(50 * dense), (d, i) => {
      const angle = hash2(i, 79) * Math.PI * 2;
      const dist = 10 + hash2(i, 83) * 36;
      d.position.set(Math.cos(angle) * dist, -3 + hash2(i, 89) * 22, Math.sin(angle) * dist);
      d.rotation.set(hash2(i, 91) * 3, hash2(i, 97) * 3, hash2(i, 101) * 3);
      d.scale.setScalar(0.5 + hash2(i, 103) * 2.4);
    });
    animated.push({ obj: shards, kind: "float" });
    // 足場のリング
    const discGeo = new THREE.CylinderGeometry(9.6, 9.2, 0.5, 40);
    const discMat = new THREE.MeshStandardMaterial({
      color: 0x1a1236, roughness: 0.5, metalness: 0.3, emissive: 0x3a1c7a, emissiveIntensity: 0.35
    });
    const disc = new THREE.Mesh(discGeo, discMat);
    disc.position.y = -0.24;
    disc.receiveShadow = true;
    group.add(disc);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(9.6, 0.1, 8, 60),
      new THREE.MeshBasicMaterial({ color: 0xc4a0ff, transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending })
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.04;
    group.add(rim);
    animated.push({ obj: rim, kind: "pulse" });
  }

  if (config.props === "arena") {
    const floorGeo = new THREE.CylinderGeometry(10.5, 10.8, 0.6, 48);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x6a5c46, roughness: 0.82, metalness: 0.08 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.y = -0.28;
    floor.receiveShadow = true;
    group.add(floor);
    const inlay = new THREE.Mesh(
      new THREE.TorusGeometry(8.6, 0.09, 8, 64),
      new THREE.MeshBasicMaterial({ color: 0xffd48a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending })
    );
    inlay.rotation.x = -Math.PI / 2;
    inlay.position.y = 0.03;
    group.add(inlay);
  }

  return { lights, animated };
}

function buildMotes(config, quality) {
  const scale = quality === "low" ? 0.3 : quality === "medium" ? 0.6 : 1;
  const count = Math.max(60, Math.round(config.moteCount * scale));
  const positions = new Float32Array(count * 3);
  const speeds = [];
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const dist = Math.random() * 34;
    positions[i * 3] = Math.cos(angle) * dist;
    positions[i * 3 + 1] = Math.random() * 16;
    positions[i * 3 + 2] = Math.sin(angle) * dist;
    speeds.push({
      y: (Math.random() * 0.5 + 0.15) * (config.id === "frost" ? -1 : 1),
      x: (Math.random() - 0.5) * 0.3,
      phase: Math.random() * Math.PI * 2
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    color: config.motes,
    size: config.id === "frost" ? 0.14 : 0.1,
    transparent: true,
    opacity: 0.7,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, geo, speeds, count };
}

export function buildArena(config, quality = "high") {
  const group = new THREE.Group();

  const sky = buildSky(config);
  group.add(sky.mesh);

  const ground = buildGround(config, quality);
  group.add(ground);

  const props = buildProps(group, config, quality);
  const motes = buildMotes(config, quality);
  group.add(motes.points);

  const ambient = new THREE.HemisphereLight(config.sky[1], config.ground, config.ambientIntensity * 1.1);
  group.add(ambient);
  const fill = new THREE.AmbientLight(config.ambient, config.ambientIntensity * 0.5);
  group.add(fill);

  const sun = new THREE.DirectionalLight(config.sun, config.sunIntensity);
  sun.position.set(config.sunAngle[0] * 24, config.sunAngle[1] * 34, config.sunAngle[2] * 24);
  if (quality !== "low") {
    sun.castShadow = true;
    const size = quality === "medium" ? 1024 : 2048;
    sun.shadow.mapSize.set(size, size);
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 80;
    sun.shadow.camera.left = -14;
    sun.shadow.camera.right = 14;
    sun.shadow.camera.top = 14;
    sun.shadow.camera.bottom = -14;
    sun.shadow.bias = -0.0012;
    sun.shadow.normalBias = 0.02;
  }
  group.add(sun);
  group.add(sun.target);

  // 手前からのキーライト。キャラクターの輪郭を出す。
  const rim = new THREE.DirectionalLight(config.motes, 1.1);
  rim.position.set(-config.sunAngle[0] * 18, 8, 16);
  group.add(rim);

  const fog = new THREE.Fog(config.fog, config.fogNear, config.fogFar);

  return {
    group,
    fog,
    sun,
    config,
    update(dt, elapsed) {
      sky.mat.uniforms.time.value = elapsed;
      const attr = motes.geo.attributes.position;
      for (let i = 0; i < motes.count; i += 1) {
        const s = motes.speeds[i];
        attr.array[i * 3 + 1] += s.y * dt;
        attr.array[i * 3] += Math.sin(elapsed * 0.6 + s.phase) * s.x * dt;
        if (attr.array[i * 3 + 1] > 16) attr.array[i * 3 + 1] = 0;
        if (attr.array[i * 3 + 1] < 0) attr.array[i * 3 + 1] = 16;
      }
      attr.needsUpdate = true;

      props.animated.forEach((item) => {
        if (item.kind === "flame") {
          const s = 0.85 + Math.sin(elapsed * 11 + item.seed * 2.1) * 0.16;
          item.obj.scale.set(s, 1 + Math.sin(elapsed * 8 + item.seed) * 0.22, s);
        } else if (item.kind === "lava") {
          item.obj.material.color.setHSL(0.045, 0.95, 0.44 + Math.sin(elapsed * 1.4) * 0.08);
        } else if (item.kind === "float") {
          item.obj.rotation.y = Math.sin(elapsed * 0.14) * 0.3;
          item.obj.position.y = Math.sin(elapsed * 0.5) * 0.5;
        } else if (item.kind === "pulse") {
          item.obj.material.opacity = 0.55 + Math.sin(elapsed * 2.2) * 0.28;
        }
      });

      props.lights.forEach((entry) => {
        const base = entry.pulse ? 22 : 12;
        entry.light.intensity = base * (0.82 + Math.sin(elapsed * (entry.pulse ? 1.6 : 9) + entry.seed * 3) * 0.2);
      });
    },
    dispose() {
      group.traverse((obj) => {
        if (obj.isMesh || obj.isPoints || obj.isInstancedMesh) {
          obj.geometry?.dispose?.();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose?.();
        }
      });
    }
  };
}
