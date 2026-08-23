// NameBattler 3D — カメラ演出
// 「攻撃で寄る」「魔法で引く」「会心で舐める」といったカットを持ち、
// 目標位置と注視点を毎フレーム補間する。

import * as THREE from "three";

const tmpA = new THREE.Vector3();
const tmpB = new THREE.Vector3();
const tmpC = new THREE.Vector3();

export class CameraDirector {
  constructor(camera) {
    this.camera = camera;
    this.position = new THREE.Vector3(0, 3, 12);
    this.look = new THREE.Vector3(0, 1.4, 0);
    this.fov = 42;
    this.targetPosition = this.position.clone();
    this.targetLook = this.look.clone();
    this.targetFov = 42;
    this.stiffness = 3.2;
    this.shake = 0;
    this.shakeDecay = 3.4;
    this.roll = 0;
    this.targetRoll = 0;
    this.shot = null;
    this.time = 0;
    this.drift = 0;
  }

  /**
   * shot は { compute(ctx, out) } を持つオブジェクト。
   * cut: true なら瞬間的に切り替える（カット割り）。
   */
  setShot(shot, { cut = false, stiffness = 3.2 } = {}) {
    this.shot = shot;
    this.stiffness = stiffness;
    this.pendingCut = cut;
  }

  addShake(amount) {
    this.shake = Math.min(1.6, this.shake + amount);
  }

  update(dt, ctx) {
    this.time += dt;
    if (this.shot) {
      const out = this.shot.compute(ctx, {
        position: tmpA, look: tmpB, fov: this.targetFov, roll: 0
      }, this.time);
      this.targetPosition.copy(out.position);
      this.targetLook.copy(out.look);
      this.targetFov = out.fov ?? this.targetFov;
      this.targetRoll = out.roll ?? 0;
    }
    if (this.pendingCut) {
      this.pendingCut = false;
      this.position.copy(this.targetPosition);
      this.look.copy(this.targetLook);
      this.fov = this.targetFov;
      this.roll = this.targetRoll;
    }
    const k = 1 - Math.exp(-this.stiffness * dt);
    this.position.lerp(this.targetPosition, k);
    this.look.lerp(this.targetLook, k);
    this.fov += (this.targetFov - this.fov) * k;
    this.roll += (this.targetRoll - this.roll) * k;

    this.camera.position.copy(this.position);
    if (this.shake > 0.001) {
      const s = this.shake * this.shake;
      this.camera.position.x += (Math.random() - 0.5) * s * 0.7;
      this.camera.position.y += (Math.random() - 0.5) * s * 0.55;
      this.camera.position.z += (Math.random() - 0.5) * s * 0.4;
      this.shake = Math.max(0, this.shake - this.shakeDecay * dt);
    }
    this.camera.up.set(Math.sin(this.roll), Math.cos(this.roll), 0);
    this.camera.lookAt(this.look);
    if (Math.abs(this.camera.fov - this.fov) > 0.01) {
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }
  }
}

// --- カット定義 ---
// ctx: { player, enemy, midpoint(), sideOf(actor), aspect }

function actorChest(actor, out) {
  return out.copy(actor.root.position).setY(actor.root.position.y + actor.height * 0.62);
}

/** 引きの標準カット。2人が大きめに、少し斜めから収まる。 */
export const SHOT_WIDE = {
  compute(ctx, out, time) {
    const p = ctx.player.root.position;
    const e = ctx.enemy.root.position;
    tmpC.set((p.x + e.x) / 2, 1.12, (p.z + e.z) / 2);
    const spread = Math.abs(p.x - e.x);
    const fov = 40;
    // 2人が必ず横幅に収まる距離。縦長の画面ほど引く。
    const aspect = THREE.MathUtils.clamp(ctx.aspect, 0.6, 2.2);
    const halfNeeded = spread / 2 + 1.45;
    const dist = THREE.MathUtils.clamp(halfNeeded / (Math.tan((fov / 2) * Math.PI / 180) * aspect), 5.4, 14);
    // 真横ではなく少し回り込んだ角度にして立体感を出す。注視点は中央のまま。
    const angle = 0.17 + Math.sin(time * 0.2) * 0.035;
    out.position.set(
      tmpC.x + Math.sin(angle) * dist,
      2.24 + Math.sin(time * 0.17) * 0.12,
      tmpC.z + Math.cos(angle) * dist
    );
    out.look.copy(tmpC);
    out.fov = fov;
    return out;
  }
};

/** 斜め後方から。戦闘開始時と通常のターン待ちに使う。 */
export function shotOverShoulder(side, { height = 2.5, back = 4.6, offset = 2.1, fov = 40 } = {}) {
  return {
    compute(ctx, out) {
      const self = side === "player" ? ctx.player : ctx.enemy;
      const other = side === "player" ? ctx.enemy : ctx.player;
      const dir = tmpC.copy(other.root.position).sub(self.root.position).setY(0).normalize();
      out.position.copy(self.root.position)
        .addScaledVector(dir, -back)
        .add(new THREE.Vector3(0, height, 0));
      out.position.z += offset;
      actorChest(other, out.look);
      out.look.y -= 0.15;
      out.fov = fov;
      return out;
    }
  };
}

/** 走り込みを横から追う低いカット。 */
export function shotDashTrack(side, { fov = 52 } = {}) {
  return {
    compute(ctx, out) {
      const self = side === "player" ? ctx.player : ctx.enemy;
      const other = side === "player" ? ctx.enemy : ctx.player;
      tmpC.copy(self.root.position).lerp(other.root.position, 0.42);
      out.position.set(tmpC.x - (side === "player" ? 1.2 : -1.2), 1.05, tmpC.z + 5.4);
      out.look.set(tmpC.x, 1.15, tmpC.z);
      out.fov = fov;
      out.roll = side === "player" ? -0.05 : 0.05;
      return out;
    }
  };
}

/**
 * 当たった瞬間の寄り。相手の斜め前に回り込む。
 * カメラは必ず手前側（+Z）に置く。奥へ回ると画面上の左右が入れ替わって、
 * どちらが攻めているのか分からなくなるため。
 */
export function shotImpact(targetActor, attackerActor, { fov = 38, distance = 4.5, height = 1.8 } = {}) {
  return {
    compute(ctx, out) {
      const t = targetActor.root.position;
      const a = attackerActor.root.position;
      const dir = tmpC.copy(t).sub(a).setY(0).normalize();
      const side = new THREE.Vector3(-dir.z, 0, dir.x);
      if (side.z < 0) side.negate();
      out.position.copy(t)
        .addScaledVector(dir, distance * 0.42)
        .addScaledVector(side, distance * 0.91);
      out.position.y = height;
      out.look.set(t.x, t.y + 1.15, t.z);
      out.fov = fov;
      return out;
    }
  };
}

/** 詠唱の引き＋回り込み。 */
export function shotCastOrbit(side, { fov = 46, radius = 7.4, height = 3.4, speed = 0.55 } = {}) {
  let start = null;
  return {
    compute(ctx, out, time) {
      if (start === null) start = time;
      const self = side === "player" ? ctx.player : ctx.enemy;
      const other = side === "player" ? ctx.enemy : ctx.player;
      tmpC.copy(self.root.position).lerp(other.root.position, 0.34);
      const a = (time - start) * speed + (side === "player" ? 0.4 : -0.4);
      out.position.set(
        tmpC.x + Math.sin(a) * radius * 0.42,
        height,
        tmpC.z + Math.cos(a * 0.5) * 1.6 + radius
      );
      out.look.set(tmpC.x, 1.5, tmpC.z);
      out.fov = fov;
      return out;
    }
  };
}

/** 見上げるカット。空から落ちる魔法用。 */
export function shotLowUp(targetActor, { fov = 56 } = {}) {
  return {
    compute(ctx, out) {
      const t = targetActor.root.position;
      out.position.set(t.x + 2.4, 0.55, t.z + 4.2);
      out.look.set(t.x, 2.6, t.z);
      out.fov = fov;
      return out;
    }
  };
}

/** 決着。倒れた側をゆっくり回る。 */
export function shotFinish(loserActor, { fov = 38, radius = 4.4 } = {}) {
  let start = null;
  return {
    compute(ctx, out, time) {
      if (start === null) start = time;
      const t = loserActor.root.position;
      const a = (time - start) * 0.42;
      out.position.set(t.x + Math.sin(a) * radius, 1.9 + Math.sin(a * 0.6) * 0.4, t.z + Math.cos(a) * radius);
      out.look.set(t.x, 0.85, t.z);
      out.fov = fov;
      return out;
    }
  };
}

/** 戦闘開始の流し撮り。 */
export function shotIntro() {
  let start = null;
  return {
    compute(ctx, out, time) {
      if (start === null) start = time;
      const k = THREE.MathUtils.clamp((time - start) / 2.4, 0, 1);
      const p = ctx.player.root.position;
      const e = ctx.enemy.root.position;
      tmpC.set((p.x + e.x) / 2, 1.3, (p.z + e.z) / 2);
      const angle = THREE.MathUtils.lerp(-1.25, -0.06, k * k * (3 - 2 * k));
      const dist = THREE.MathUtils.lerp(5.4, 11.4, k);
      out.position.set(tmpC.x + Math.sin(angle) * dist, THREE.MathUtils.lerp(0.7, 3.05, k), tmpC.z + Math.cos(angle) * dist);
      out.look.copy(tmpC);
      out.fov = THREE.MathUtils.lerp(56, 42, k);
      return out;
    }
  };
}

/** 回復・バフの寄り。 */
export function shotBuff(actor, { fov = 40 } = {}) {
  return {
    compute(ctx, out) {
      const t = actor.root.position;
      out.position.set(t.x + 2.0, 2.7, t.z + 5.6);
      out.look.set(t.x, 1.3, t.z);
      out.fov = fov;
      return out;
    }
  };
}

/** メニュー用のゆっくり回るカット。 */
export function shotMenuOrbit(center = new THREE.Vector3(0, 1.1, 0), radius = 5.6) {
  return {
    compute(ctx, out, time) {
      const a = time * 0.14;
      out.position.set(center.x + Math.sin(a) * radius, center.y + 1.5 + Math.sin(time * 0.2) * 0.3, center.z + Math.cos(a) * radius);
      out.look.copy(center);
      out.fov = 40;
      return out;
    }
  };
}
