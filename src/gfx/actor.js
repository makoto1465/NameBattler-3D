// NameBattler 3D — キャラクターモデル
// 外部の 3D ファイルは使わず、職業と名前から毎回その場で組み立てる。
// 名前のハッシュから出た色を職業色に少し混ぜるので、同じ職業でも名前ごとに見た目が変わる。

import * as THREE from "three";
import { JOB_IDS, JOB_VISUALS } from "../data.js";


function tintColor(base, hue, amount) {
  const color = new THREE.Color(base);
  const hsl = {};
  color.getHSL(hsl);
  const target = new THREE.Color().setHSL(hue / 360, Math.min(0.82, hsl.s + 0.16), THREE.MathUtils.clamp(hsl.l, 0.16, 0.72));
  return color.lerp(target, amount);
}

function limbGeometry(rTop, rBottom, length, segments = 10) {
  const geo = new THREE.CylinderGeometry(rTop, rBottom, length, segments, 1, false);
  geo.translate(0, -length / 2, 0);
  return geo;
}

function torsoGeometry(width, depth, height, taper = 0.78) {
  const geo = new THREE.CylinderGeometry(width * taper, width, height, 10, 1, false);
  geo.scale(1, 1, depth / width);
  geo.translate(0, height / 2, 0);
  return geo;
}


function metal(color, { roughness = 0.34, metalness = 0.86, emissive = null, emissiveIntensity = 1 } = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    emissive: emissive === null ? 0x000000 : emissive,
    emissiveIntensity
  });
}

function cloth(color, { roughness = 0.86, metalness = 0.04, side = THREE.DoubleSide } = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness, side });
}

function glow(color, intensity = 2.4, opacity = 1) {
  return new THREE.MeshStandardMaterial({
    color: 0x000000,
    emissive: color,
    emissiveIntensity: intensity,
    roughness: 1,
    metalness: 0,
    transparent: opacity < 1,
    opacity
  });
}

function joint(parent, x = 0, y = 0, z = 0) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

function attach(parent, geometry, material, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, shadow = true } = {}) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = shadow;
  mesh.receiveShadow = shadow;
  parent.add(mesh);
  return mesh;
}

// --- 武器 ---

function buildSword(palette, scale = 1) {
  const group = new THREE.Group();
  const bladeMat = metal(palette.trim, { roughness: 0.18, metalness: 0.95 });
  // 刃の光。強くしすぎると剣がビームに見えるので控えめに。
  const edgeMat = glow(palette.aura, 0.32);
  const gripMat = cloth(palette.secondary, { roughness: 0.7 });
  const guardMat = metal(palette.accent, { roughness: 0.3, metalness: 0.9 });

  const blade = new THREE.CylinderGeometry(0.012, 0.05, 0.86 * scale, 4);
  blade.rotateY(Math.PI / 4);
  blade.scale(1, 1, 0.34);
  attach(group, blade, bladeMat, { y: 0.52 * scale });
  const edge = new THREE.BoxGeometry(0.012, 0.8 * scale, 0.02);
  attach(group, edge, edgeMat, { y: 0.52 * scale, shadow: false });
  attach(group, new THREE.BoxGeometry(0.26 * scale, 0.045, 0.07), guardMat, { y: 0.1 });
  attach(group, new THREE.CylinderGeometry(0.028, 0.032, 0.2, 8), gripMat, { y: 0 });
  attach(group, new THREE.SphereGeometry(0.045, 10, 8), guardMat, { y: -0.1 });
  return group;
}

function buildGreatsword(palette) {
  const group = new THREE.Group();
  const bladeMat = metal(0x2a2733, { roughness: 0.4, metalness: 0.82 });
  const runeMat = glow(palette.accent, 1.7);
  const blade = new THREE.CylinderGeometry(0.05, 0.11, 1.24, 4);
  blade.rotateY(Math.PI / 4);
  blade.scale(1, 1, 0.28);
  attach(group, blade, bladeMat, { y: 0.74 });
  const rune = new THREE.BoxGeometry(0.03, 0.96, 0.035);
  attach(group, rune, runeMat, { y: 0.74, shadow: false });
  attach(group, new THREE.BoxGeometry(0.42, 0.07, 0.1), metal(palette.trim, { roughness: 0.42 }), { y: 0.12 });
  attach(group, new THREE.ConeGeometry(0.055, 0.16, 6), metal(palette.accent), { x: 0.21, y: 0.12, rz: -Math.PI / 2 });
  attach(group, new THREE.ConeGeometry(0.055, 0.16, 6), metal(palette.accent), { x: -0.21, y: 0.12, rz: Math.PI / 2 });
  attach(group, new THREE.CylinderGeometry(0.032, 0.036, 0.26, 8), cloth(0x18161d), { y: -0.02 });
  attach(group, new THREE.OctahedronGeometry(0.06), runeMat, { y: -0.17, shadow: false });
  return group;
}

function buildStaff(palette) {
  const group = new THREE.Group();
  const woodMat = cloth(palette.secondary, { roughness: 0.68, metalness: 0.1 });
  attach(group, new THREE.CylinderGeometry(0.022, 0.028, 1.42, 8), woodMat, { y: 0.42 });
  const orb = attach(group, new THREE.IcosahedronGeometry(0.088, 2), glow(palette.aura, 2.3), { y: 1.2, shadow: false });
  orb.name = "orb";
  const ringMat = metal(palette.accent, { roughness: 0.28 });
  attach(group, new THREE.TorusGeometry(0.11, 0.014, 8, 20), ringMat, { y: 1.2, rx: Math.PI / 2.4 });
  attach(group, new THREE.TorusGeometry(0.13, 0.011, 8, 20), ringMat, { y: 1.2, rx: -Math.PI / 3 });
  attach(group, new THREE.ConeGeometry(0.05, 0.12, 8), ringMat, { y: 1.06, rx: Math.PI });
  return group;
}

function buildRod(palette) {
  const group = new THREE.Group();
  attach(group, new THREE.CylinderGeometry(0.02, 0.024, 1.1, 8), cloth(0xd8c9a8, { roughness: 0.6 }), { y: 0.34 });
  const holyMat = glow(palette.aura, 2.0);
  attach(group, new THREE.BoxGeometry(0.05, 0.24, 0.05), holyMat, { y: 0.98, shadow: false });
  attach(group, new THREE.BoxGeometry(0.18, 0.05, 0.05), holyMat, { y: 1.0, shadow: false });
  attach(group, new THREE.TorusGeometry(0.075, 0.016, 8, 18), metal(palette.accent), { y: 0.86, rx: Math.PI / 2 });
  return group;
}

function buildKunai(palette) {
  const group = new THREE.Group();
  const blade = new THREE.ConeGeometry(0.045, 0.3, 4);
  blade.rotateY(Math.PI / 4);
  blade.scale(1, 1, 0.35);
  attach(group, blade, metal(0xb8c0cc, { roughness: 0.2, metalness: 0.95 }), { y: 0.24 });
  attach(group, new THREE.CylinderGeometry(0.019, 0.019, 0.14, 6), cloth(0x1a1a22), { y: 0.02 });
  attach(group, new THREE.TorusGeometry(0.035, 0.009, 6, 12), metal(palette.accent), { y: -0.06, rx: Math.PI / 2 });
  return group;
}

function buildDagger(palette) {
  const group = new THREE.Group();
  const blade = new THREE.CylinderGeometry(0.008, 0.038, 0.4, 4);
  blade.rotateY(Math.PI / 4);
  blade.scale(1, 1, 0.3);
  attach(group, blade, metal(palette.trim, { roughness: 0.22, metalness: 0.92 }), { y: 0.3 });
  attach(group, new THREE.BoxGeometry(0.13, 0.03, 0.05), metal(palette.accent), { y: 0.09 });
  attach(group, new THREE.CylinderGeometry(0.022, 0.026, 0.15, 6), cloth(0x3a2c1e), { y: 0.01 });
  return group;
}

function buildShield(palette) {
  const group = new THREE.Group();
  const body = new THREE.CylinderGeometry(0.24, 0.19, 0.06, 6);
  body.rotateX(Math.PI / 2);
  body.scale(1, 1.5, 1);
  attach(group, body, metal(palette.primary, { roughness: 0.36, metalness: 0.8 }));
  attach(group, new THREE.TorusGeometry(0.2, 0.02, 8, 6), metal(palette.accent, { roughness: 0.28 }), { z: 0.03, ry: 0, rx: 0 }).scale.set(1, 1.5, 1);
  attach(group, new THREE.OctahedronGeometry(0.062), glow(palette.aura, 0.8), { z: 0.06, shadow: false });
  return group;
}

function buildGauntlet(palette) {
  const group = new THREE.Group();
  attach(group, new THREE.CylinderGeometry(0.072, 0.062, 0.2, 8), metal(palette.accent, { roughness: 0.42, metalness: 0.7 }), { y: -0.02 });
  attach(group, new THREE.TorusGeometry(0.075, 0.016, 8, 14), glow(palette.aura, 0.9), { y: -0.1, rx: Math.PI / 2, shadow: false });
  return group;
}

function buildWeapon(kind, palette) {
  switch (kind) {
    case "sword": return buildSword(palette);
    case "greatsword": return buildGreatsword(palette);
    case "staff": return buildStaff(palette);
    case "rod": return buildRod(palette);
    case "kunai": return buildKunai(palette);
    case "daggers": return buildDagger(palette);
    case "gauntlet": return buildGauntlet(palette);
    default: return buildSword(palette);
  }
}

// --- 頭部 ---

function buildHead(parent, palette, visual) {
  const head = joint(parent, 0, 0, 0);
  const skinMat = cloth(palette.skin, { roughness: 0.76, metalness: 0.02, side: THREE.FrontSide });

  const skullGeo = new THREE.IcosahedronGeometry(0.115, 2);
  skullGeo.scale(1, 1.1, 0.96);
  const skull = attach(head, skullGeo, skinMat, { y: 0.1 });
  skull.name = "skull";

  // 目。発光させて表情の代わりにする。
  const eyeMat = glow(palette.eye, 1.05);
  attach(head, new THREE.SphereGeometry(0.018, 8, 6), eyeMat, { x: 0.042, y: 0.115, z: 0.096, shadow: false });
  attach(head, new THREE.SphereGeometry(0.018, 8, 6), eyeMat, { x: -0.042, y: 0.115, z: 0.096, shadow: false });

  const helm = visual.helm;
  if (helm === "knight") {
    const helmGeo = new THREE.IcosahedronGeometry(0.132, 1);
    helmGeo.scale(1, 1.06, 1.02);
    attach(head, helmGeo, metal(palette.primary, { roughness: 0.3 }), { y: 0.108 });
    attach(head, new THREE.BoxGeometry(0.14, 0.028, 0.02), glow(palette.aura, 0.9), { y: 0.108, z: 0.116, shadow: false });
    attach(head, new THREE.BoxGeometry(0.03, 0.1, 0.16), metal(palette.accent), { y: 0.2, z: -0.01 });
  } else if (helm === "horned") {
    const helmGeo = new THREE.IcosahedronGeometry(0.135, 1);
    helmGeo.scale(1, 1.1, 1.02);
    attach(head, helmGeo, metal(palette.primary, { roughness: 0.44, metalness: 0.78 }), { y: 0.108 });
    attach(head, new THREE.BoxGeometry(0.15, 0.03, 0.02), glow(palette.accent, 1.5), { y: 0.106, z: 0.12, shadow: false });
    const hornGeo = new THREE.ConeGeometry(0.036, 0.26, 6);
    attach(head, hornGeo, metal(palette.trim, { roughness: 0.5 }), { x: 0.1, y: 0.21, z: -0.02, rz: -0.55, rx: -0.25 });
    attach(head, hornGeo, metal(palette.trim, { roughness: 0.5 }), { x: -0.1, y: 0.21, z: -0.02, rz: 0.55, rx: -0.25 });
  } else if (helm === "hat") {
    attach(head, new THREE.CylinderGeometry(0.24, 0.26, 0.018, 16), cloth(palette.primary), { y: 0.19 });
    const cone = new THREE.ConeGeometry(0.14, 0.44, 12, 3, true);
    const hat = attach(head, cone, cloth(palette.primary), { y: 0.4 });
    hat.name = "hatCone";
    attach(head, new THREE.TorusGeometry(0.142, 0.018, 8, 16), cloth(palette.accent), { y: 0.205 });
    attach(head, new THREE.SphereGeometry(0.03, 8, 8), glow(palette.aura, 1.3), { y: 0.62, z: 0.04, shadow: false });
  } else if (helm === "hood" || (visual.hood && helm !== "mask")) {
    const hoodGeo = new THREE.SphereGeometry(0.15, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
    attach(head, hoodGeo, cloth(palette.primary), { y: 0.14 });
    attach(head, new THREE.ConeGeometry(0.09, 0.2, 8), cloth(palette.primary), { y: 0.14, z: -0.1, rx: -1.1 });
    attach(head, new THREE.TorusGeometry(0.115, 0.016, 8, 16), cloth(palette.accent), { y: 0.06, rx: 0.2 });
  } else if (helm === "mask") {
    attach(head, new THREE.SphereGeometry(0.128, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), cloth(palette.primary), { y: 0.12 });
    attach(head, new THREE.BoxGeometry(0.2, 0.075, 0.19), cloth(palette.secondary), { y: 0.06 });
    const band = attach(head, new THREE.BoxGeometry(0.24, 0.03, 0.2), cloth(palette.accent), { y: 0.155 });
    band.name = "band";
    const tail = attach(head, new THREE.BoxGeometry(0.045, 0.34, 0.012), cloth(palette.accent), { x: -0.09, y: 0.02, z: -0.13, rx: 0.3 });
    tail.name = "bandTail";
  } else if (helm === "halo") {
    const halo = attach(head, new THREE.TorusGeometry(0.13, 0.014, 10, 26), glow(palette.aura, 2.2), { y: 0.3, rx: Math.PI / 2, shadow: false });
    halo.name = "halo";
    attach(head, new THREE.SphereGeometry(0.126, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), cloth(palette.trim), { y: 0.115 });
  } else if (helm === "band") {
    const hairGeo = new THREE.SphereGeometry(0.125, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6);
    attach(head, hairGeo, cloth(0x241a16, { roughness: 0.9 }), { y: 0.115 });
    attach(head, new THREE.BoxGeometry(0.25, 0.035, 0.22), cloth(palette.accent), { y: 0.15 });
    const tail = attach(head, new THREE.BoxGeometry(0.05, 0.3, 0.012), cloth(palette.accent), { x: -0.1, y: 0.03, z: -0.12, rx: 0.35 });
    tail.name = "bandTail";
  }
  return head;
}

// --- マント・ローブ ---

function buildCape(chest, color, segments = 4) {
  const root = joint(chest, 0, 0.2, -0.11);
  const mat = cloth(color, { roughness: 0.92, side: THREE.DoubleSide });
  const bones = [];
  let parent = root;
  for (let i = 0; i < segments; i += 1) {
    const seg = joint(parent, 0, i === 0 ? 0 : -0.24, 0);
    const w = 0.42 - i * 0.03;
    const geo = new THREE.PlaneGeometry(w, 0.26, 1, 1);
    geo.translate(0, -0.13, 0);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    seg.add(mesh);
    bones.push(seg);
    parent = seg;
  }
  return { root, bones, material: mat };
}

function buildRobe(hips, palette, long) {
  const root = joint(hips, 0, -0.02, 0);
  const height = long ? 0.86 : 0.44;
  const geo = new THREE.CylinderGeometry(0.17, long ? 0.4 : 0.3, height, 12, 3, true);
  geo.translate(0, -height / 2, 0);
  const mesh = new THREE.Mesh(geo, cloth(palette.primary, { roughness: 0.9, side: THREE.DoubleSide }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.add(mesh);
  const trimGeo = new THREE.TorusGeometry(long ? 0.39 : 0.29, 0.02, 8, 20);
  trimGeo.rotateX(Math.PI / 2);
  trimGeo.translate(0, -height + 0.02, 0);
  const trim = new THREE.Mesh(trimGeo, cloth(palette.accent, { roughness: 0.6, metalness: 0.4 }));
  root.add(trim);
  return { root, mesh, geometry: geo, base: geo.attributes.position.clone(), height };
}

// --- 本体 ---

export function buildActor(character, { facing = 1, blobShadow = false } = {}) {
  const jobId = JOB_IDS[character.job.name] || "warrior";
  const visual = JOB_VISUALS[jobId];
  const hue = character.hue ?? 210;
  const auraHue = character.auraHue ?? hue;

  const palette = {
    skin: visual.skin,
    primary: tintColor(visual.primary, hue, 0.42),
    secondary: tintColor(visual.secondary, hue, 0.3),
    accent: tintColor(visual.accent, auraHue, 0.34),
    trim: visual.trim,
    aura: new THREE.Color().setHSL(auraHue / 360, 0.9, 0.62),
    eye: new THREE.Color().setHSL(auraHue / 360, 0.95, 0.72)
  };

  const build = visual.build;
  const root = new THREE.Group();
  root.rotation.y = facing > 0 ? 0 : Math.PI;

  const body = joint(root, 0, 0, 0);
  const hips = joint(body, 0, 0.92 * build.height, 0);

  const skinMat = cloth(palette.skin, { roughness: 0.74, metalness: 0.02, side: THREE.FrontSide });
  const armorMat = metal(palette.primary, { roughness: visual.weapon === "staff" || visual.weapon === "rod" ? 0.82 : 0.4, metalness: visual.robe ? 0.08 : 0.72 });
  const underMat = cloth(palette.secondary, { roughness: 0.78, metalness: 0.14 });
  const accentMat = metal(palette.accent, { roughness: 0.32, metalness: 0.78 });

  attach(hips, torsoGeometry(0.18 * build.chest, 0.26, 0.16, 1.02), underMat, { y: -0.08 });

  const spine = joint(hips, 0, 0.1, 0);
  const chest = joint(spine, 0, 0.1, 0);
  const torso = attach(chest, torsoGeometry(0.2 * build.chest, 0.3, 0.34, 0.86), armorMat, { y: -0.06 });
  torso.name = "torso";
  attach(chest, new THREE.TorusGeometry(0.19 * build.chest, 0.018, 8, 16), accentMat, { y: -0.04, rx: Math.PI / 2 });
  attach(chest, new THREE.OctahedronGeometry(0.05), glow(palette.aura, 0.7), { y: 0.16, z: 0.14 * build.chest, shadow: false });

  const neck = joint(chest, 0, 0.26, 0);
  attach(neck, new THREE.CylinderGeometry(0.048, 0.055, 0.07, 8), skinMat, { y: 0.01 });
  const head = buildHead(neck, palette, visual);
  head.position.y = 0.055;

  // 腕
  const arms = {};
  [1, -1].forEach((side) => {
    const key = side > 0 ? "L" : "R";
    const shoulder = joint(chest, side * 0.2 * build.chest, 0.2, 0);
    attach(shoulder, new THREE.SphereGeometry(0.062 * build.arm, 10, 8), armorMat, {});
    if (!visual.robe) {
      attach(shoulder, new THREE.CylinderGeometry(0.085 * build.arm, 0.07 * build.arm, 0.1, 8), accentMat, { y: 0.01 });
    }
    const upper = joint(shoulder, 0, -0.02, 0);
    attach(upper, limbGeometry(0.048 * build.arm, 0.042 * build.arm, 0.26), visual.robe ? cloth(palette.primary) : skinMat, {});
    const elbow = joint(upper, 0, -0.26, 0);
    const fore = joint(elbow, 0, 0, 0);
    attach(fore, limbGeometry(0.042 * build.arm, 0.036 * build.arm, 0.24), skinMat, {});
    if (visual.weapon === "gauntlet" || jobId === "warrior" || jobId === "darkKnight") {
      attach(fore, new THREE.CylinderGeometry(0.055 * build.arm, 0.05 * build.arm, 0.14, 8), armorMat, { y: -0.14 });
    }
    const hand = joint(fore, 0, -0.24, 0);
    attach(hand, new THREE.IcosahedronGeometry(0.048 * build.arm, 1), skinMat, { y: -0.02 });
    arms[key] = { shoulder, upper, elbow, fore, hand };
  });

  // 脚
  const legs = {};
  [1, -1].forEach((side) => {
    const key = side > 0 ? "L" : "R";
    const hip = joint(hips, side * 0.095, -0.1, 0);
    const thigh = joint(hip, 0, 0, 0);
    attach(thigh, limbGeometry(0.072 * build.leg, 0.058 * build.leg, 0.4), underMat, {});
    const knee = joint(thigh, 0, -0.4, 0);
    const shin = joint(knee, 0, 0, 0);
    attach(shin, limbGeometry(0.058 * build.leg, 0.046 * build.leg, 0.38), visual.robe ? underMat : armorMat, {});
    const foot = joint(shin, 0, -0.38, 0);
    attach(foot, new THREE.BoxGeometry(0.1, 0.07, 0.2), armorMat, { y: -0.03, z: 0.04 });
    legs[key] = { hip, thigh, knee, shin, foot };
  });

  // 武器
  const weapons = {};
  const weaponMain = buildWeapon(visual.weapon, palette);
  if (visual.weapon === "gauntlet") {
    arms.R.hand.add(weaponMain);
    const second = buildGauntlet(palette);
    arms.L.hand.add(second);
    weapons.off = second;
  } else {
    weaponMain.position.y = -0.04;
    arms.R.hand.add(weaponMain);
    if (visual.weapon === "daggers") {
      const second = buildDagger(palette);
      second.position.y = -0.04;
      arms.L.hand.add(second);
      weapons.off = second;
    }
  }
  weapons.main = weaponMain;
  if (visual.shield) {
    const shield = buildShield(palette);
    shield.position.set(0, -0.16, 0.06);
    shield.rotation.x = Math.PI / 2;
    arms.L.fore.add(shield);
    weapons.shield = shield;
  }

  // 布まわり
  const cape = visual.cape ? buildCape(chest, tintColor(visual.cape, hue, 0.3)) : null;
  const robe = visual.robe ? buildRobe(hips, palette, visual.robe === "long") : null;

  // 足元の影。影マップを切っているときだけ出す。
  // 影マップがあるときに重ねると、倒れたときに本体から離れた黒い円が残る。
  let blob = null;
  if (blobShadow) {
    const blobGeo = new THREE.CircleGeometry(0.42, 20);
    blobGeo.rotateX(-Math.PI / 2);
    blob = new THREE.Mesh(blobGeo, new THREE.MeshBasicMaterial({
      color: 0x000000, transparent: true, opacity: 0.34, depthWrite: false
    }));
    blob.position.y = 0.012;
    blob.renderOrder = -1;
    root.add(blob);
  }

  // オーラ（バフ中などに表示する）
  const auraGeo = new THREE.TorusGeometry(0.5, 0.03, 8, 40);
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = new THREE.MeshBasicMaterial({ color: palette.aura, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
  const aura = new THREE.Mesh(auraGeo, auraMat);
  aura.position.y = 0.03;
  root.add(aura);

  const height = 1.72 * build.height;

  return {
    character,
    jobId,
    visual,
    palette,
    root,
    body,
    joints: { hips, spine, chest, neck, head, arms, legs },
    weapons,
    cape,
    robe,
    aura,
    auraMat,
    blob,
    height,
    facing,
    // よく使う位置
    headWorld() {
      const v = new THREE.Vector3();
      head.getWorldPosition(v);
      return v;
    },
    chestWorld() {
      const v = new THREE.Vector3();
      chest.getWorldPosition(v);
      return v;
    },
    handWorld() {
      const v = new THREE.Vector3();
      arms.R.hand.getWorldPosition(v);
      return v;
    },
    weaponTipWorld() {
      const v = new THREE.Vector3(0, visual.weapon === "greatsword" ? 1.32 : visual.weapon === "staff" ? 1.28 : 0.9, 0);
      weaponMain.localToWorld(v);
      return v;
    },
    dispose() {
      root.traverse((obj) => {
        if (obj.isMesh) {
          obj.geometry?.dispose?.();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material?.dispose?.();
        }
      });
    }
  };
}


