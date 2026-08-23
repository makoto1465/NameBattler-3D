// NameBattler 3D — メニューの 3D 背景
// タイトルでは無人の景色、名前を決めたあとは生成されたキャラクターがその場に立つ。

import * as THREE from "three";
import { engine } from "./engine.js";
import { buildActor } from "./actor.js";
import { Animator, updateActorExtras } from "./anim.js";
import { VfxSystem } from "./vfx.js";
import { buildArena } from "./arena.js";
import { CameraDirector } from "./camera.js";
import { DUEL_ARENA } from "../data.js";

const MENU_ARENA = {
  ...DUEL_ARENA,
  id: "menuHall",
  sky: [0x05060f, 0x141c38, 0x3d3560],
  fog: 0x10142a, fogNear: 16, fogFar: 70,
  ground: 0x1e2136, groundAccent: 0x343a5e, rock: 0x2a2c42,
  sun: 0xffe0c0, sunIntensity: 2.0, ambient: 0x4a5a92, ambientIntensity: 0.8,
  props: "arena", motes: 0xffd8a0, moteCount: 300, bloom: 0.72
};

class MenuScene {
  constructor() {
    this.scene = null;
    this.camera = null;
    this.director = null;
    this.arena = null;
    this.vfx = null;
    this.actors = [];
    this.detach = null;
    this.active = false;
    this.orbit = 0;
    this.targetOrbit = 0;
    this.focus = new THREE.Vector3(0, 1.05, 0);
    this.targetFocus = new THREE.Vector3(0, 1.05, 0);
    this.distance = 7.4;
    this.targetDistance = 7.4;
    // UI パネルと重ならないよう、被写体を画面の左右どちらかへ寄せる量。
    this.lateral = 0;
    this.targetLateral = 0;
    this._update = this._update.bind(this);
  }

  /** lateral が正なら被写体は画面の右へ寄る。 */
  setFraming(lateral = 0) {
    this.targetLateral = lateral;
  }

  ensure() {
    if (this.scene) return;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 16 / 9, 0.1, 400);
    this.director = new CameraDirector(this.camera);
    this.vfx = new VfxSystem(this.scene);
    this.arena = buildArena(MENU_ARENA, engine.quality);
    this.scene.add(this.arena.group);
    this.scene.fog = this.arena.fog;
    this.arena.sun.target.position.set(0, 1, 0);

    // 中央の台座
    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(2.6, 2.9, 0.34, 40),
      new THREE.MeshStandardMaterial({ color: 0x2a2740, roughness: 0.72, metalness: 0.24 })
    );
    pedestal.position.y = -0.17;
    pedestal.receiveShadow = true;
    this.scene.add(pedestal);
    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(2.62, 0.05, 8, 60),
      new THREE.MeshBasicMaterial({ color: 0xffd48a, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending })
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.015;
    this.scene.add(rim);
    this.rim = rim;
  }

  activate() {
    this.ensure();
    engine.setScene(this.scene, this.camera);
    engine.setBloom(MENU_ARENA.bloom, 0.6, 0.7);
    this.active = true;
    if (this.detach) this.detach();
    this.detach = engine.addUpdater(this._update);
    engine.start();
  }

  deactivate() {
    this.active = false;
    if (this.detach) { this.detach(); this.detach = null; }
  }

  clearActors() {
    this.actors.forEach((entry) => {
      this.scene.remove(entry.actor.root);
      entry.actor.dispose();
    });
    this.actors.length = 0;
  }

  /** 表示するキャラクター。0〜2体。 */
  setCharacters(characters) {
    this.ensure();
    const list = characters.filter(Boolean);
    const sameAsBefore = list.length === this.actors.length
      && list.every((c, i) => this.actors[i].id === c.id && this.actors[i].level === c.level);
    if (sameAsBefore) return;
    this.clearActors();
    list.forEach((character, index) => {
      const actor = buildActor(character, { facing: 1, blobShadow: engine.quality === "low" });
      const spread = list.length > 1 ? 1.5 : 0;
      actor.root.position.set(index === 0 ? -spread : spread, 0, 0);
      actor.root.rotation.y = list.length > 1 ? (index === 0 ? 0.4 : -0.4) : 0;
      this.scene.add(actor.root);
      const animator = new Animator(actor);
      animator.playIdle(0);
      this.actors.push({ actor, animator, id: character.id, level: character.level, index });
      // 登場の光
      this.vfx.ring(actor.root.position.clone().setY(0.03), {
        color: actor.palette.aura, radius: 1.5, life: 0.9, orientation: "ground"
      });
      this.vfx.statusSpiral(actor.root.position, { color: actor.palette.aura, up: true, life: 1.4, count: 26 });
      this.vfx.flash(actor.root.position.clone().setY(1), actor.palette.aura, 18, 0.7);
    });
    this.targetDistance = list.length > 1 ? 8.4 : list.length === 1 ? 5.6 : 7.4;
    this.targetFocus.set(0, list.length ? 1.0 : 1.4, 0);
  }

  _update(dt) {
    if (!this.active) return;
    const elapsed = engine.clock.elapsedTime;
    this.orbit += dt * 0.12;
    this.distance += (this.targetDistance - this.distance) * Math.min(1, dt * 2.2);
    this.focus.lerp(this.targetFocus, Math.min(1, dt * 2.2));

    this.actors.forEach((entry) => {
      entry.animator.update(dt);
      updateActorExtras(entry.actor, dt, elapsed, 0);
    });

    this.arena.update(dt, elapsed);
    this.vfx.update(dt);
    if (this.rim) this.rim.material.opacity = 0.5 + Math.sin(elapsed * 1.6) * 0.22;

    const a = this.orbit;
    this.camera.position.set(
      Math.sin(a) * this.distance,
      this.focus.y + 1.35 + Math.sin(elapsed * 0.3) * 0.18,
      Math.cos(a) * this.distance
    );
    this.lateral += (this.targetLateral - this.lateral) * Math.min(1, dt * 2.4);
    if (Math.abs(this.lateral) > 0.001) {
      // 注視点を横にずらすと、被写体は反対側へ寄って見える。
      const right = new THREE.Vector3().subVectors(this.focus, this.camera.position).cross(this.camera.up).normalize();
      this.camera.lookAt(this.focus.clone().addScaledVector(right, -this.lateral * this.distance * 0.34));
    } else {
      this.camera.lookAt(this.focus);
    }
  }
}

export const menuScene = new MenuScene();
