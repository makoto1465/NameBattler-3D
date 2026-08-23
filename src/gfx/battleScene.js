// NameBattler 3D — 戦闘シーン
// ゲームのルール側から playAction() を呼ぶと、走り込み・斬撃・魔法・カメラ切替を
// ひとつながりの演出として再生し、終わったら Promise を解決する。

import * as THREE from "three";
import { engine } from "./engine.js";
import { buildActor } from "./actor.js";
import { Animator, updateActorExtras } from "./anim.js";
import { VfxSystem, WeaponTrail, elementColor } from "./vfx.js";
import { buildArena } from "./arena.js";
import {
  CameraDirector, SHOT_WIDE, shotOverShoulder, shotDashTrack, shotImpact,
  shotCastOrbit, shotLowUp, shotFinish, shotIntro, shotBuff
} from "./camera.js";
import { playTone, playImpactThump } from "../audio.js";

const PLAYER_HOME = new THREE.Vector3(-3.0, 0, 0.5);
const ENEMY_HOME = new THREE.Vector3(3.0, 0, -0.5);

// 近接クリップと、そのクリップ内でヒットが起きる正規化時間。
const MELEE_CLIPS = {
  slash: { name: "slash", hits: [0.52] },
  slashHeavy: { name: "slashHeavy", hits: [0.58] },
  thrust: { name: "thrust", hits: [0.5] },
  combo: { name: "combo", hits: [0.16, 0.44, 0.74] }
};

function meleeFor(jobId, heavy) {
  if (jobId === "darkKnight") return MELEE_CLIPS.slashHeavy;
  if (jobId === "martialArtist") return MELEE_CLIPS.combo;
  if (jobId === "ninja" || jobId === "thief") return heavy ? MELEE_CLIPS.combo : MELEE_CLIPS.thrust;
  if (heavy && jobId === "warrior") return MELEE_CLIPS.slashHeavy;
  return MELEE_CLIPS.slash;
}

function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }

class Fighter {
  constructor(character, side, scene, quality) {
    this.side = side;
    this.character = character;
    this.actor = buildActor(character, { facing: side === "player" ? 1 : -1, blobShadow: quality === "low" });
    this.animator = new Animator(this.actor);
    this.home = (side === "player" ? PLAYER_HOME : ENEMY_HOME).clone();
    this.actor.root.position.copy(this.home);
    this.trail = new WeaponTrail(scene, this.actor.palette.aura, { length: quality === "low" ? 8 : 16 });
    this.velocity = 0;
    this.lastPos = this.home.clone();
    this.down = false;
    scene.add(this.actor.root);
  }

  faceTo(position) {
    const dx = position.x - this.actor.root.position.x;
    const dz = position.z - this.actor.root.position.z;
    this.actor.root.rotation.y = Math.atan2(dx, dz);
  }

  chestWorld() { return this.actor.chestWorld(); }
  headWorld() { return this.actor.headWorld(); }
  handWorld() { return this.actor.handWorld(); }
  tipWorld() { return this.actor.weaponTipWorld(); }

  dispose(scene) {
    scene.remove(this.actor.root);
    this.actor.dispose();
    this.trail.dispose();
  }
}

export class BattleScene {
  constructor() {
    this.scene = null;
    this.camera = null;
    this.director = null;
    this.vfx = null;
    this.arena = null;
    this.player = null;
    this.enemy = null;
    this.timers = [];
    this.speed = 1;
    this.slowMo = 1;
    this.overlay = null;
    this.floaters = [];
    this.active = false;
    this.detach = null;
    this.quality = engine.quality;
    this._update = this._update.bind(this);
  }

  get timeScale() { return this.speed * this.slowMo; }

  // --- ライフサイクル ---

  mount(canvas, overlay) {
    engine.mount(canvas);
    this.overlay = overlay;
  }

  start(playerCharacter, enemyCharacter, arenaConfig) {
    this.destroy();
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 16 / 9, 0.1, 400);
    this.director = new CameraDirector(this.camera);
    this.vfx = new VfxSystem(this.scene);
    this.arena = buildArena(arenaConfig, engine.quality);
    this.scene.add(this.arena.group);
    this.scene.fog = this.arena.fog;

    this.player = new Fighter(playerCharacter, "player", this.scene, engine.quality);
    this.enemy = new Fighter(enemyCharacter, "enemy", this.scene, engine.quality);
    this.player.faceTo(this.enemy.actor.root.position);
    this.enemy.faceTo(this.player.actor.root.position);
    this.arena.sun.target.position.set(0, 1, 0);

    engine.setScene(this.scene, this.camera);
    engine.setBloom(arenaConfig.bloom, 0.6, 0.74);
    this.director.setShot(shotIntro(), { cut: true });
    this.player.animator.play("enter", { fade: 0 });
    this.enemy.animator.play("enter", { fade: 0 });
    this.wait(0.5).then(() => {
      this.player.animator.playIdle(0.4);
      this.enemy.animator.playIdle(0.4);
    });
    this.wait(2.5).then(() => {
      if (this.active) this.director.setShot(SHOT_WIDE, { stiffness: 2.2 });
    });

    this.active = true;
    if (this.detach) this.detach();
    this.detach = engine.addUpdater(this._update);
    engine.start();
    return this;
  }

  destroy() {
    this.active = false;
    if (this.detach) { this.detach(); this.detach = null; }
    this.timers.forEach((timer) => timer.resolve?.());
    this.timers.length = 0;
    this.floaters.forEach((f) => f.el.remove());
    this.floaters.length = 0;
    if (this.player) this.player.dispose(this.scene);
    if (this.enemy) this.enemy.dispose(this.scene);
    this.vfx?.clear();
    this.arena?.dispose();
    this.player = null;
    this.enemy = null;
    this.scene = null;
  }

  setSpeed(multiplier) {
    this.speed = multiplier;
  }

  // --- 時間 ---

  wait(seconds) {
    if (seconds <= 0) return Promise.resolve();
    return new Promise((resolve) => {
      this.timers.push({ t: seconds, resolve });
    });
  }

  tween(duration, onUpdate, easing = easeInOut) {
    return new Promise((resolve) => {
      let t = 0;
      const timer = {
        t: Infinity,
        tick: (dt) => {
          t += dt;
          const k = Math.min(1, t / duration);
          onUpdate(easing(k), k);
          if (k >= 1) { timer.done = true; resolve(); }
        },
        resolve
      };
      this.timers.push(timer);
    });
  }

  _update(dt) {
    if (!this.active) return;
    const scaled = dt * this.timeScale;

    for (let i = this.timers.length - 1; i >= 0; i -= 1) {
      const timer = this.timers[i];
      if (timer.tick) {
        timer.tick(scaled);
        if (timer.done) this.timers.splice(i, 1);
      } else {
        timer.t -= scaled;
        if (timer.t <= 0) {
          this.timers.splice(i, 1);
          timer.resolve();
        }
      }
    }

    [this.player, this.enemy].forEach((fighter) => {
      if (!fighter) return;
      const pos = fighter.actor.root.position;
      fighter.velocity = pos.distanceTo(fighter.lastPos) / Math.max(0.0001, dt) * 0.06;
      fighter.lastPos.copy(pos);
      fighter.animator.timeScale = this.timeScale;
      fighter.animator.update(dt);
      updateActorExtras(fighter.actor, scaled, engine.clock.elapsedTime, fighter.velocity);
      fighter.trail.update(scaled, fighter.tipWorld(), fighter.handWorld());
    });

    this.vfx.timeScale = this.timeScale;
    this.vfx.update(dt);
    this.arena.update(scaled, engine.clock.elapsedTime);

    this.director.update(dt * Math.max(0.4, this.timeScale), {
      player: this.player.actor,
      enemy: this.enemy.actor,
      aspect: engine.width / Math.max(1, engine.height)
    });

    this._updateFloaters(dt);
  }

  // --- 画面に出る数字 ---

  floatText(worldPosition, text, kind = "damage", { life = 1.15, rise = 62 } = {}) {
    if (!this.overlay) return;
    const el = document.createElement("div");
    el.className = `float-3d ${kind}`;
    el.textContent = text;
    this.overlay.appendChild(el);
    this.floaters.push({
      el,
      world: worldPosition.clone(),
      t: 0,
      life,
      rise,
      drift: (Math.random() - 0.5) * 26
    });
  }

  _updateFloaters(dt) {
    if (!this.floaters.length) return;
    const screen = { x: 0, y: 0, visible: true };
    for (let i = this.floaters.length - 1; i >= 0; i -= 1) {
      const f = this.floaters[i];
      f.t += dt;
      const k = f.t / f.life;
      engine.projectToScreen(f.world, screen);
      const lift = f.rise * (1 - Math.pow(1 - Math.min(1, k * 1.5), 2));
      f.el.style.transform = `translate(-50%, -50%) translate(${screen.x + f.drift * k}px, ${screen.y - lift}px) scale(${1 + Math.max(0, 0.35 - k) })`;
      f.el.style.opacity = k > 0.7 ? String(Math.max(0, (1 - k) / 0.3)) : "1";
      if (k >= 1) { f.el.remove(); this.floaters.splice(i, 1); }
    }
  }

  // --- 補助 ---

  fighterOf(side) { return side === "player" ? this.player : this.enemy; }
  otherOf(side) { return side === "player" ? this.enemy : this.player; }

  setTurn(side) {
    if (!this.active) return;
    [this.player, this.enemy].forEach((fighter) => {
      if (fighter.down) return;
      const isTurn = fighter.side === side;
      fighter.actor.auraMat.opacity = Math.max(fighter._effectAura || 0, isTurn ? 0.24 : 0);
      fighter.actor.auraMat.color.set(isTurn ? fighter.actor.palette.aura : fighter.actor.palette.aura);
    });
  }

  syncEffects(side, effects) {
    const fighter = this.fighterOf(side);
    if (!fighter) return;
    const entries = Object.entries(effects || {});
    const positive = entries.some(([, e]) => e.amount > 0);
    const negative = entries.some(([, e]) => e.amount < 0);
    fighter._effectAura = entries.length ? 0.45 : 0;
    if (entries.length) {
      fighter.actor.auraMat.color.set(negative && !positive ? 0x9b2f7a : positive ? 0x8fe8ff : 0xffd070);
    }
    fighter.actor.auraMat.opacity = Math.max(fighter._effectAura, fighter.actor.auraMat.opacity);
  }

  async pulseSlowMo(factor = 0.35, duration = 0.34) {
    this.slowMo = factor;
    await new Promise((resolve) => setTimeout(resolve, duration * 1000));
    this.slowMo = 1;
  }

  shake(amount) {
    this.director.addShake(amount);
  }

  async _moveTo(fighter, target, duration, { clip = "run", faceTarget = null } = {}) {
    const from = fighter.actor.root.position.clone();
    if (clip) fighter.animator.play(clip, { fade: 0.12, speed: 1.15 });
    if (faceTarget) fighter.faceTo(faceTarget);
    await this.tween(duration, (k) => {
      fighter.actor.root.position.lerpVectors(from, target, k);
      // 走りに合わせた上下動
      fighter.actor.root.position.y = Math.abs(Math.sin(k * Math.PI * 4)) * 0.055;
    }, easeInOut);
    fighter.actor.root.position.y = 0;
  }

  // --- 演出の本体 ---

  /**
   * descriptor:
   *   side          : "player" | "enemy"
   *   kind          : "attack" | "technique" | "magic" | "heal" | "buff" | "debuff" | "defend" | "fail"
   *   ability       : 能力データ or null
   *   element       : 属性キー
   *   result        : { damage, missed, critical } | null
   *   onImpact      : ダメージを実際に反映するコールバック
   *   healAmount    : 回復量
   *   statLabel     : ステータス名
   *   fatal         : この一撃で倒れるか
   */
  async playAction(descriptor) {
    if (!this.active) return;
    const { kind } = descriptor;
    try {
      if (kind === "defend") return await this._playDefend(descriptor);
      if (kind === "heal") return await this._playHeal(descriptor);
      if (kind === "buff") return await this._playBuff(descriptor);
      if (kind === "debuff") return await this._playDebuff(descriptor);
      if (kind === "fail") return await this._playFail(descriptor);
      if (kind === "magic") return await this._playMagic(descriptor);
      return await this._playMelee(descriptor);
    } finally {
      this.slowMo = 1;
    }
  }

  async _playDefend({ side }) {
    const self = this.fighterOf(side);
    this.director.setShot(shotBuff(self.actor, { fov: 44 }), { stiffness: 3.4 });
    self.animator.play("guard", { fade: 0.16 });
    playTone("guard");
    this.vfx.dome(self.chestWorld().setY(self.actor.root.position.y + 0.9), {
      color: 0x8fd8ff, radius: 1.15, life: 0.9
    });
    this.vfx.ring(self.actor.root.position.clone().setY(0.05), {
      color: 0x8fd8ff, radius: 1.4, life: 0.6, orientation: "ground"
    });
    this.floatText(self.headWorld().add(new THREE.Vector3(0, 0.4, 0)), "防御", "buff");
    await this.wait(0.85);
    self.animator.playIdle(0.3);
    this.director.setShot(SHOT_WIDE, { stiffness: 2.4 });
    await this.wait(0.25);
  }

  async _playFail({ side }) {
    const self = this.fighterOf(side);
    self.animator.play("hit", { fade: 0.1, speed: 1.6 });
    playTone("miss");
    this.floatText(self.headWorld().add(new THREE.Vector3(0, 0.4, 0)), "失敗", "miss");
    await this.wait(0.6);
    self.animator.playIdle(0.28);
    await this.wait(0.2);
  }

  async _playHeal({ side, onImpact, healAmount, element = "holy" }) {
    const self = this.fighterOf(side);
    const color = elementColor(element);
    this.director.setShot(shotBuff(self.actor, { fov: 40 }), { stiffness: 3 });
    self.animator.play("pray", { fade: 0.2 });
    this.vfx.magicCircle(self.actor.root.position, { color, radius: 1.3, life: 1.5 });
    playTone("heal");
    await this.wait(0.95);
    this.vfx.pillar(self.actor.root.position, { color, radius: 0.8, height: 5, life: 1.3 });
    this.vfx.flash(self.chestWorld(), color, 16, 0.6);
    this.vfx.ring(self.actor.root.position.clone().setY(0.05), {
      color, radius: 2, life: 0.7, orientation: "ground"
    });
    onImpact?.();
    this.floatText(self.headWorld().add(new THREE.Vector3(0, 0.45, 0)), `+${healAmount}`, "heal", { rise: 78 });
    await this.wait(0.9);
    self.animator.playIdle(0.34);
    this.director.setShot(SHOT_WIDE, { stiffness: 2.4 });
    await this.wait(0.25);
  }

  async _playBuff({ side, onImpact, statLabel, element = "barrier" }) {
    const self = this.fighterOf(side);
    const color = elementColor(element);
    this.director.setShot(shotBuff(self.actor, { fov: 40 }), { stiffness: 3 });
    self.animator.play("cast", { fade: 0.2, speed: 1.25 });
    this.vfx.magicCircle(self.actor.root.position, { color, radius: 1.25, life: 1.3 });
    playTone("status");
    await this.wait(0.8);
    onImpact?.();
    this.vfx.dome(self.chestWorld().setY(self.actor.root.position.y + 0.95), { color, radius: 1.3, life: 1.1 });
    this.vfx.statusSpiral(self.actor.root.position, { color, up: true, life: 1.1 });
    this.vfx.flash(self.chestWorld(), color, 18, 0.5);
    this.floatText(self.headWorld().add(new THREE.Vector3(0, 0.45, 0)), `${statLabel}↑`, "buff", { rise: 72 });
    await this.wait(0.85);
    self.animator.playIdle(0.3);
    this.director.setShot(SHOT_WIDE, { stiffness: 2.4 });
    await this.wait(0.2);
  }

  async _playDebuff({ side, onImpact, statLabel, element = "curse" }) {
    const self = this.fighterOf(side);
    const target = this.otherOf(side);
    const color = elementColor(element);
    this.director.setShot(shotCastOrbit(side, { fov: 44, radius: 7 }), { stiffness: 2.4 });
    self.animator.play("cast", { fade: 0.2 });
    this.vfx.magicCircle(self.actor.root.position, { color, radius: 1.2, life: 1.5 });
    playTone("magic");
    await this.wait(1.05);
    this.director.setShot(shotImpact(target.actor, self.actor, { fov: 40, height: 1.95, distance: 5.2 }), { stiffness: 3.6 });
    this.vfx.tendrils(target.actor.root.position, { color, life: 1.1, radius: 1.15 });
    this.vfx.statusSpiral(target.actor.root.position, { color, up: false, life: 1.1 });
    this.vfx.flash(target.chestWorld(), color, 20, 0.5);
    playTone("status");
    target.animator.play("hit", { fade: 0.1, speed: 0.8 });
    onImpact?.();
    this.floatText(target.headWorld().add(new THREE.Vector3(0, 0.45, 0)), `${statLabel}↓`, "debuff", { rise: 70 });
    await this.wait(0.95);
    self.animator.playIdle(0.3);
    if (!target.down) target.animator.playIdle(0.3);
    this.director.setShot(SHOT_WIDE, { stiffness: 2.4 });
    await this.wait(0.2);
  }

  async _playMelee(descriptor) {
    const { side, result, onImpact, ability, element = "physical", fatal } = descriptor;
    const self = this.fighterOf(side);
    const target = this.otherOf(side);
    const color = elementColor(element);
    self.trail.setColor(color);

    const heavy = Boolean(ability) && (ability.power || 1) >= 1.3;
    const clipInfo = meleeFor(self.actor.jobId, heavy);
    const clipDuration = {
      slash: 0.92, slashHeavy: 1.24, thrust: 0.78, combo: 1.5
    }[clipInfo.name];

    // 1) 走り込む
    const dir = new THREE.Vector3().subVectors(target.actor.root.position, self.home).setY(0).normalize();
    const strikeSpot = target.actor.root.position.clone().addScaledVector(dir, -1.45);
    strikeSpot.y = 0;
    this.director.setShot(shotDashTrack(side, { fov: 54 }), { cut: true, stiffness: 4.2 });
    await this._moveTo(self, strikeSpot, 0.42, { clip: "run", faceTarget: target.actor.root.position });

    // 2) 斬りかかる
    this.director.setShot(shotImpact(target.actor, self.actor, {
      fov: result?.critical ? 34 : 39, height: 1.78, distance: result?.critical ? 4.0 : 4.8
    }), { cut: true, stiffness: 5 });
    self.animator.play(clipInfo.name, { fade: 0.08 });

    const hits = clipInfo.hits;
    let previous = 0;
    for (let i = 0; i < hits.length; i += 1) {
      const at = hits[i] * clipDuration;
      const isLast = i === hits.length - 1;
      // 振り始めで軌跡を出す
      const trailLead = Math.max(0.04, at - previous - 0.1);
      await this.wait(trailLead);
      self.trail.start();
      await this.wait(Math.max(0.02, at - previous - trailLead));
      previous = at;

      if (isLast) {
        this._impactBurst({ self, target, color, result, element, ability, onImpact, fatal });
      } else {
        // 途中の当たりは見た目だけ
        const spot = target.chestWorld();
        this.vfx.slashArc(spot, {
          color, radius: 0.9, life: 0.22, tilt: (i % 2 ? 1 : -1) * 0.9, spin: Math.PI / 2
        });
        this.vfx.particles(spot, { color, count: 14, speed: 5, life: 0.4, size: 0.1 });
        this.vfx.flash(spot, color, 10, 0.2);
        playTone("attack", 1.15);
        target.animator.play("hit", { fade: 0.06, speed: 2.1 });
        this.shake(0.28);
      }
      this.wait(0.16).then(() => self.trail.stop());
    }

    await this.wait(Math.max(0.25, clipDuration - previous));
    self.trail.stop();

    // 3) 戻る
    if (!fatal) {
      this.director.setShot(SHOT_WIDE, { stiffness: 2.6 });
      await this._moveTo(self, self.home, 0.44, { clip: "run", faceTarget: target.actor.root.position });
      self.faceTo(target.actor.root.position);
      self.animator.playIdle(0.26);
      await this.wait(0.18);
    } else {
      await this.wait(0.2);
      self.faceTo(target.actor.root.position);
      self.animator.playIdle(0.3);
      await this._moveTo(self, self.home, 0.5, { clip: "run", faceTarget: target.actor.root.position });
      self.faceTo(target.actor.root.position);
      self.animator.playIdle(0.3);
    }
  }

  async _playMagic(descriptor) {
    const { side, result, onImpact, ability, element = "arcane", fatal } = descriptor;
    const self = this.fighterOf(side);
    const target = this.otherOf(side);
    const color = elementColor(element);
    const heavy = (ability?.power || 1) >= 1.5;

    // 1) 詠唱
    this.director.setShot(shotCastOrbit(side, { fov: 46, radius: 7.6, height: 3.5 }), { stiffness: 2.2 });
    self.animator.play(heavy ? "castLong" : "cast", { fade: 0.2 });
    const circle = this.vfx.magicCircle(self.actor.root.position, {
      color, radius: heavy ? 1.8 : 1.35, life: heavy ? 2.1 : 1.6, rings: heavy ? 4 : 3
    });
    playTone("magic");
    // 手元に力が集まる
    const gather = setInterval(() => {
      if (!this.active) return;
      this.vfx.particles(self.handWorld(), {
        color, count: 6, speed: -3.4, gravity: 0, life: 0.5, size: 0.12, drag: -1.4
      });
    }, 90);
    const chargeTime = heavy ? 1.68 : 1.14;
    await this.wait(chargeTime);
    clearInterval(gather);
    this.vfx.flash(self.handWorld(), color, 24, 0.4);

    // 2) 撃つ
    const from = self.handWorld();
    const to = target.chestWorld();

    if (element === "lightning") {
      this.director.setShot(shotLowUp(target.actor, { fov: 58 }), { cut: true, stiffness: 4.4 });
      await this.wait(0.16);
      const sky = to.clone().setY(to.y + 9);
      this.vfx.lightning(sky, to, { color, life: 0.5, branches: 4, jitter: 0.7 });
      this.vfx.flash(to, color, 60, 0.45);
      await this.wait(0.12);
      this._impactBurst({ self, target, color, result, element, ability, onImpact, fatal, style: "bolt" });
    } else if (element === "star") {
      this.director.setShot(shotLowUp(target.actor, { fov: 60 }), { cut: true, stiffness: 3.6 });
      await this.wait(0.2);
      let count = 0;
      this.vfx.starfall(target.actor.root.position, {
        color, count: 7, life: 1.1, onEachHit: (spot) => {
          count += 1;
          this.vfx.ring(spot.clone().setY(0.06), { color, radius: 1.5, life: 0.5, orientation: "ground" });
          this.vfx.particles(spot, { color, count: 18, speed: 6, life: 0.6, size: 0.13 });
          this.shake(0.2);
          playTone("magic", 1.3);
        }
      });
      await this.wait(0.75);
      this._impactBurst({ self, target, color, result, element, ability, onImpact, fatal, style: "star" });
      await this.wait(0.4);
    } else {
      this.director.setShot(shotImpact(target.actor, self.actor, { fov: 41, height: 1.95, distance: 5.4 }), { stiffness: 3.4 });
      await new Promise((resolve) => {
        this.vfx.projectile(from, to, {
          color,
          size: heavy ? 0.32 : 0.2,
          duration: 0.4,
          arcHeight: element === "fire" || element === "dark" ? 0.5 : 0.2,
          shape: element === "arcane" || element === "star" ? "shard" : "sphere",
          onArrive: () => {
            this._impactBurst({ self, target, color, result, element, ability, onImpact, fatal, style: element });
            resolve();
          }
        });
      });
    }

    await this.wait(0.55);
    self.animator.playIdle(0.32);
    if (!fatal) this.director.setShot(SHOT_WIDE, { stiffness: 2.4 });
    await this.wait(0.22);
  }

  /** 当たった瞬間の一式。ダメージ反映もここで行う。 */
  _impactBurst({ self, target, color, result, element, ability, onImpact, fatal, style = "slash" }) {
    const spot = target.chestWorld();

    if (result?.missed) {
      playTone("miss");
      // かわす
      const dodge = target.actor.root.position.clone();
      dodge.z += target.side === "player" ? 0.9 : -0.9;
      this.tween(0.18, (k) => {
        target.actor.root.position.z = THREE.MathUtils.lerp(
          target.side === "player" ? PLAYER_HOME.z : ENEMY_HOME.z, dodge.z, Math.sin(k * Math.PI)
        );
      });
      target.animator.play("hit", { fade: 0.06, speed: 2.4 });
      this.floatText(target.headWorld().add(new THREE.Vector3(0, 0.4, 0)), "ミス", "miss");
      this.vfx.particles(spot, { color: 0xdddddd, count: 10, speed: 3, life: 0.4, size: 0.09 });
      onImpact?.();
      return;
    }

    const critical = Boolean(result?.critical);
    const strength = critical ? 1.5 : 1;

    if (style === "slash" || element === "physical" || element === "slash" || element === "impact" || element === "shadow" || element === "wind" || element === "stone" || element === "power") {
      this.vfx.slashArc(spot, {
        color, radius: critical ? 1.5 : 1.15, life: 0.28,
        tilt: -0.75, spin: Math.PI / 2, width: critical ? 0.46 : 0.34
      });
      this.vfx.slashArc(spot, {
        color, radius: critical ? 1.25 : 0.95, life: 0.24,
        tilt: 0.95, spin: Math.PI / 2 + 0.4, width: 0.26
      });
    }
    if (style === "fire" || element === "fire" || element === "dark") {
      this.vfx.particles(spot, { color, count: 60, speed: 9 * strength, life: 0.8, size: 0.3, gravity: 2.5, drag: 1.8 });
      this.vfx.ring(spot, { color, radius: 2.2 * strength, life: 0.5, camera: this.camera });
      this.vfx.groundCrack(target.actor.root.position, { color, life: 0.9, length: 2.6 * strength });
      if (element === "dark") this.vfx.tendrils(target.actor.root.position, { color, life: 0.85, radius: 1.1 });
    }
    if (style === "bolt" || element === "lightning") {
      this.vfx.ring(spot, { color, radius: 2.6 * strength, life: 0.45, camera: this.camera });
      this.vfx.groundCrack(target.actor.root.position, { color, life: 0.8, length: 3 });
    }
    if (element === "arcane" || element === "star" || style === "star") {
      this.vfx.ring(spot, { color, radius: 2 * strength, life: 0.5, camera: this.camera });
    }

    this.vfx.particles(spot, {
      color, count: Math.round(30 * strength), speed: 8 * strength, life: 0.6,
      size: 0.12, gravity: -6, drag: 2.0
    });
    this.vfx.flash(spot, color, 20 * strength, 0.34);
    this.vfx.ring(target.actor.root.position.clone().setY(0.05), {
      color, radius: 1.9 * strength, life: 0.5, orientation: "ground"
    });

    playTone(element === "physical" || element === "slash" || element === "impact" ? "attack" : "magic");
    setTimeout(() => playTone("damage"), 70);
    playImpactThump(strength);

    this.shake(critical ? 1.15 : 0.62);
    onImpact?.();

    const label = String(result?.damage ?? "");
    this.floatText(
      target.headWorld().add(new THREE.Vector3(0, 0.35, 0)),
      critical ? `${label}!!` : label,
      critical ? "critical" : "damage",
      { rise: critical ? 92 : 66, life: critical ? 1.35 : 1.1 }
    );

    if (critical) {
      this.floatText(target.headWorld().add(new THREE.Vector3(0, 0.95, 0)), "会心の一撃", "critical-label", { rise: 40, life: 1.1 });
      this.pulseSlowMo(0.3, 0.36);
    }

    if (fatal) {
      target.down = true;
      target.animator.play("defeat", { fade: 0.1 });
      target.actor.auraMat.opacity = 0;
      this.wait(0.35).then(() => {
        if (!this.active) return;
        this.director.setShot(shotFinish(target.actor), { stiffness: 1.8 });
        this.vfx.particles(target.chestWorld(), {
          color: 0xffffff, count: 40, speed: 4, life: 1.4, size: 0.2, gravity: 1.2, drag: 0.8
        });
      });
      this.wait(1.4).then(() => {
        if (this.active) target.animator.play("down", { fade: 0.3 });
      });
    } else {
      target.animator.play(critical ? "hitHeavy" : "hit", { fade: 0.06 });
      // のけぞりで少し下がる
      const home = target.side === "player" ? PLAYER_HOME : ENEMY_HOME;
      const knock = target.actor.root.position.clone();
      const dir = new THREE.Vector3().subVectors(knock, self.actor.root.position).setY(0).normalize();
      const to = knock.clone().addScaledVector(dir, critical ? 0.85 : 0.42);
      this.tween(critical ? 0.5 : 0.3, (k) => {
        target.actor.root.position.lerpVectors(knock, to, Math.sin(k * Math.PI));
      }, (t) => t).then(() => {
        if (!target.down) {
          this.tween(0.3, (k) => {
            target.actor.root.position.lerpVectors(target.actor.root.position, home, k);
          });
        }
      });
      this.wait(critical ? 0.72 : 0.5).then(() => {
        if (this.active && !target.down) target.animator.playIdle(0.28);
      });
    }
  }

  /** 勝敗が決まったあとの締め。 */
  async playFinish(winnerSide) {
    if (!this.active) return;
    const winner = this.fighterOf(winnerSide);
    const loser = this.otherOf(winnerSide);
    this.director.setShot(shotOverShoulder(winnerSide, { back: 3.4, height: 2.2, fov: 38 }), { stiffness: 2 });
    winner.faceTo(loser.actor.root.position);
    winner.animator.play("victory", { fade: 0.3 });
    this.vfx.ring(winner.actor.root.position.clone().setY(0.05), {
      color: winner.actor.palette.aura, radius: 2.4, life: 0.9, orientation: "ground"
    });
    this.vfx.statusSpiral(winner.actor.root.position, { color: winner.actor.palette.aura, up: true, life: 1.6, count: 34 });
    await this.wait(1.4);
  }
}

export const battleScene = new BattleScene();
