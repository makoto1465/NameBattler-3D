// NameBattler 3D — アニメーション
// 骨ごとのオイラー角キーフレームを補間する、小さなポーズ system。
// 外部のモーションデータは持たず、全部このファイルの数値でできている。
//
// 向きの決めごと：キャラクターは +Z を向く。手足は関節から -Y に伸びる。
// つまり X 軸まわりのマイナス回転が「前に振る」。

import * as THREE from "three";

const ZERO = [0, 0, 0];

function ease(t) {
  return t * t * (3 - 2 * t);
}

function easeOutBack(t) {
  const c = 1.7;
  return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
}

function easeInQuart(t) {
  return t * t * t * t;
}

function easeOutQuint(t) {
  return 1 - Math.pow(1 - t, 5);
}

const EASINGS = { linear: (t) => t, ease, in: easeInQuart, out: easeOutQuint, back: easeOutBack };

// --- ポーズの定義 ---
// キー名は actor.joints をたどるパス。値は [rx, ry, rz]。

function pose(map) {
  return map;
}

const IDLE_HEAVY = pose({
  hips: [0.02, 0, 0], spine: [0.03, 0, 0], chest: [0.02, 0.04, 0], head: [-0.02, -0.04, 0],
  "armL.shoulder": [0, 0, 0.06], "armL.upper": [-0.05, 0, 0.22], "armL.elbow": [-0.34, 0, 0],
  "armR.shoulder": [0, 0, -0.06], "armR.upper": [-0.1, 0, -0.34], "armR.elbow": [-0.42, 0, 0], "armR.hand": [0, 0, 0.34],
  "legL.thigh": [0.02, 0, 0.09], "legL.knee": [0.1, 0, 0],
  "legR.thigh": [-0.02, 0, -0.11], "legR.knee": [0.14, 0, 0]
});

const IDLE_LIGHT = pose({
  hips: [0.03, 0.05, 0], spine: [0.05, 0, 0], chest: [0.02, 0.1, 0], head: [-0.04, -0.1, 0],
  "armL.shoulder": [0, 0, 0.1], "armL.upper": [-0.24, 0, 0.3], "armL.elbow": [-0.72, 0, 0],
  "armR.shoulder": [0, 0, -0.1], "armR.upper": [-0.28, 0, -0.32], "armR.elbow": [-0.8, 0, 0], "armR.hand": [0.2, 0, 0],
  "legL.thigh": [-0.12, 0, 0.12], "legL.knee": [0.28, 0, 0],
  "legR.thigh": [0.14, 0, -0.13], "legR.knee": [0.22, 0, 0]
});

const IDLE_CASTER = pose({
  hips: [0, 0, 0], spine: [0.02, 0, 0], chest: [0.01, -0.03, 0], head: [0.02, 0.03, 0],
  "armL.shoulder": [0, 0, 0.04], "armL.upper": [-0.08, 0, 0.16], "armL.elbow": [-0.42, 0, 0],
  "armR.shoulder": [0, 0, -0.04], "armR.upper": [-0.02, 0, -0.14], "armR.elbow": [-0.18, 0, 0],
  "legL.thigh": [0, 0, 0.07], "legL.knee": [0.06, 0, 0],
  "legR.thigh": [0, 0, -0.07], "legR.knee": [0.06, 0, 0]
});

const IDLE_BREATH_HEAVY = pose({
  hips: [0.03, 0, 0], spine: [0.05, 0, 0], chest: [0.05, 0.02, 0], head: [-0.05, -0.02, 0],
  "armL.upper": [-0.02, 0, 0.26], "armL.elbow": [-0.3, 0, 0],
  "armR.upper": [-0.07, 0, -0.38], "armR.elbow": [-0.38, 0, 0], "armR.hand": [0, 0, 0.34],
  "legL.thigh": [0.02, 0, 0.09], "legL.knee": [0.12, 0, 0],
  "legR.thigh": [-0.02, 0, -0.11], "legR.knee": [0.16, 0, 0]
});

const IDLE_BREATH_LIGHT = pose({
  hips: [0.05, -0.05, 0], spine: [0.03, 0, 0], chest: [0.04, -0.08, 0], head: [-0.02, 0.08, 0],
  "armL.upper": [-0.2, 0, 0.34], "armL.elbow": [-0.66, 0, 0],
  "armR.upper": [-0.32, 0, -0.28], "armR.elbow": [-0.86, 0, 0], "armR.hand": [0.2, 0, 0],
  "legL.thigh": [-0.1, 0, 0.12], "legL.knee": [0.24, 0, 0],
  "legR.thigh": [0.12, 0, -0.13], "legR.knee": [0.26, 0, 0]
});

const IDLE_BREATH_CASTER = pose({
  hips: [0.01, 0, 0], spine: [0.04, 0, 0], chest: [0.03, 0.03, 0], head: [-0.01, -0.03, 0],
  "armL.upper": [-0.05, 0, 0.2], "armL.elbow": [-0.38, 0, 0],
  "armR.upper": [0.01, 0, -0.16], "armR.elbow": [-0.14, 0, 0],
  "legL.thigh": [0, 0, 0.07], "legL.knee": [0.08, 0, 0],
  "legR.thigh": [0, 0, -0.07], "legR.knee": [0.08, 0, 0]
});

// 走り。左右対称の 2 ポーズを行き来させる。
function runPose(flip) {
  const s = flip ? -1 : 1;
  return pose({
    hips: [0.16, 0, 0], spine: [0.1, 0, 0], chest: [0.06, 0.1 * s, 0], head: [-0.16, -0.1 * s, 0],
    "armL.upper": [-0.82 * s, 0, 0.2], "armL.elbow": [-1.15, 0, 0],
    "armR.upper": [0.82 * s, 0, -0.2], "armR.elbow": [-1.15, 0, 0],
    "legL.thigh": [-0.72 * s, 0, 0.06], "legL.knee": [flip ? 0.4 : 1.2, 0, 0], "legL.foot": [0.2, 0, 0],
    "legR.thigh": [0.72 * s, 0, -0.06], "legR.knee": [flip ? 1.2 : 0.4, 0, 0], "legR.foot": [0.2, 0, 0],
    _body: { y: flip ? 0.05 : 0.02 }
  });
}

const RUN_A = runPose(false);
const RUN_B = runPose(true);

const RUN_AIR = pose({
  hips: [0.2, 0, 0], spine: [0.12, 0, 0], chest: [0.05, 0, 0], head: [-0.2, 0, 0],
  "armL.upper": [-0.6, 0, 0.3], "armL.elbow": [-1.3, 0, 0],
  "armR.upper": [-0.6, 0, -0.3], "armR.elbow": [-1.3, 0, 0],
  "legL.thigh": [-0.7, 0, 0.06], "legL.knee": [1.1, 0, 0],
  "legR.thigh": [0.5, 0, -0.06], "legR.knee": [0.8, 0, 0],
  _body: { y: 0.12 }
});

// 斬撃
const SLASH_READY = pose({
  hips: [-0.06, 0.3, 0], spine: [-0.04, 0.2, 0], chest: [-0.1, 0.34, 0], head: [0.06, -0.4, 0],
  "armL.upper": [-0.3, 0, 0.5], "armL.elbow": [-0.9, 0, 0],
  "armR.shoulder": [0, 0, -0.2], "armR.upper": [1.5, 0.4, -0.5], "armR.elbow": [-1.5, 0, 0], "armR.hand": [-0.5, 0, 0.4],
  "legL.thigh": [-0.32, 0, 0.14], "legL.knee": [0.5, 0, 0],
  "legR.thigh": [0.3, 0, -0.16], "legR.knee": [0.42, 0, 0],
  _body: { y: -0.06 }
});

const SLASH_HIT = pose({
  hips: [0.14, -0.42, 0], spine: [0.12, -0.26, 0], chest: [0.22, -0.44, 0], head: [-0.12, 0.42, 0],
  "armL.upper": [0.4, 0, 0.7], "armL.elbow": [-0.6, 0, 0],
  "armR.shoulder": [0, 0, 0.14], "armR.upper": [-2.0, -0.5, 0.34], "armR.elbow": [-0.24, 0, 0], "armR.hand": [0.5, 0, -0.3],
  "legL.thigh": [-0.7, 0, 0.16], "legL.knee": [0.36, 0, 0],
  "legR.thigh": [0.56, 0, -0.18], "legR.knee": [0.7, 0, 0],
  _body: { y: -0.1, z: 0.14 }
});

const SLASH_FOLLOW = pose({
  hips: [0.06, -0.24, 0], spine: [0.05, -0.14, 0], chest: [0.12, -0.24, 0], head: [-0.06, 0.24, 0],
  "armL.upper": [0.1, 0, 0.44], "armL.elbow": [-0.7, 0, 0],
  "armR.upper": [-1.2, -0.3, 0.1], "armR.elbow": [-0.7, 0, 0], "armR.hand": [0.2, 0, 0],
  "legL.thigh": [-0.44, 0, 0.14], "legL.knee": [0.42, 0, 0],
  "legR.thigh": [0.34, 0, -0.16], "legR.knee": [0.5, 0, 0],
  _body: { y: -0.04, z: 0.05 }
});

// 突き
const THRUST_READY = pose({
  hips: [0, 0.34, 0], spine: [0, 0.2, 0], chest: [-0.04, 0.4, 0], head: [0.04, -0.42, 0],
  "armL.upper": [-0.4, 0, 0.44], "armL.elbow": [-1.2, 0, 0],
  "armR.upper": [-0.2, 0, -0.5], "armR.elbow": [-2.1, 0, 0], "armR.hand": [-1.3, 0, 0],
  "legL.thigh": [-0.28, 0, 0.14], "legL.knee": [0.46, 0, 0],
  "legR.thigh": [0.26, 0, -0.16], "legR.knee": [0.4, 0, 0],
  _body: { y: -0.05 }
});

const THRUST_HIT = pose({
  hips: [0.05, -0.2, 0], spine: [0.04, -0.12, 0], chest: [0.08, -0.22, 0], head: [-0.06, 0.2, 0],
  "armL.upper": [0.3, 0, 0.5], "armL.elbow": [-0.5, 0, 0],
  "armR.upper": [-1.62, 0, -0.06], "armR.elbow": [-0.06, 0, 0], "armR.hand": [-1.5, 0, 0],
  "legL.thigh": [-0.72, 0, 0.14], "legL.knee": [0.3, 0, 0],
  "legR.thigh": [0.5, 0, -0.16], "legR.knee": [0.66, 0, 0],
  _body: { y: -0.08, z: 0.2 }
});

// 拳・連撃
const PUNCH_READY = pose({
  hips: [0.02, 0.26, 0], spine: [0.02, 0.16, 0], chest: [0, 0.3, 0], head: [0, -0.3, 0],
  "armL.upper": [-0.9, 0, 0.24], "armL.elbow": [-1.9, 0, 0],
  "armR.upper": [-0.5, 0, -0.24], "armR.elbow": [-2.2, 0, 0],
  "legL.thigh": [-0.3, 0, 0.14], "legL.knee": [0.5, 0, 0],
  "legR.thigh": [0.24, 0, -0.16], "legR.knee": [0.44, 0, 0],
  _body: { y: -0.05 }
});

const PUNCH_L = pose({
  hips: [0.04, -0.3, 0], spine: [0.02, -0.18, 0], chest: [0.04, -0.34, 0], head: [-0.04, 0.3, 0],
  "armL.upper": [-1.68, 0, 0.06], "armL.elbow": [-0.08, 0, 0],
  "armR.upper": [-0.5, 0, -0.3], "armR.elbow": [-2.3, 0, 0],
  "legL.thigh": [-0.5, 0, 0.14], "legL.knee": [0.44, 0, 0],
  "legR.thigh": [0.4, 0, -0.16], "legR.knee": [0.56, 0, 0],
  _body: { y: -0.06, z: 0.14 }
});

const PUNCH_R = pose({
  hips: [0.04, 0.34, 0], spine: [0.02, 0.2, 0], chest: [0.04, 0.36, 0], head: [-0.04, -0.32, 0],
  "armL.upper": [-0.6, 0, 0.3], "armL.elbow": [-2.3, 0, 0],
  "armR.upper": [-1.7, 0, -0.05], "armR.elbow": [-0.06, 0, 0],
  "legL.thigh": [0.36, 0, 0.14], "legL.knee": [0.5, 0, 0],
  "legR.thigh": [-0.5, 0, -0.16], "legR.knee": [0.46, 0, 0],
  _body: { y: -0.06, z: 0.16 }
});

const KICK = pose({
  hips: [-0.1, 0, 0], spine: [-0.08, 0, 0], chest: [-0.14, 0.1, 0], head: [0.16, 0, 0],
  "armL.upper": [-0.4, 0, 0.9], "armL.elbow": [-1.0, 0, 0],
  "armR.upper": [0.9, 0, -0.7], "armR.elbow": [-0.7, 0, 0],
  "legL.thigh": [-1.75, 0, 0.05], "legL.knee": [0.16, 0, 0], "legL.foot": [-0.3, 0, 0],
  "legR.thigh": [0.28, 0, -0.12], "legR.knee": [0.44, 0, 0],
  _body: { y: 0.05, z: 0.1 }
});

// 詠唱
const CAST_CHARGE = pose({
  hips: [-0.04, 0, 0], spine: [-0.06, 0, 0], chest: [-0.1, 0, 0], head: [0.16, 0, 0],
  "armL.upper": [-0.7, 0, 0.6], "armL.elbow": [-1.3, 0, 0], "armL.hand": [-0.4, 0, 0],
  "armR.upper": [-1.05, 0, -0.34], "armR.elbow": [-0.55, 0, 0], "armR.hand": [-0.2, 0, 0],
  "legL.thigh": [-0.1, 0, 0.1], "legL.knee": [0.16, 0, 0],
  "legR.thigh": [0.08, 0, -0.12], "legR.knee": [0.2, 0, 0],
  _body: { y: 0.02 }
});

const CAST_PEAK = pose({
  hips: [-0.1, 0, 0], spine: [-0.12, 0, 0], chest: [-0.2, 0, 0], head: [0.3, 0, 0],
  "armL.upper": [-1.5, 0, 0.9], "armL.elbow": [-0.7, 0, 0], "armL.hand": [-0.6, 0, 0],
  "armR.upper": [-2.1, 0, -0.5], "armR.elbow": [-0.25, 0, 0], "armR.hand": [-0.35, 0, 0],
  "legL.thigh": [-0.06, 0, 0.1], "legL.knee": [0.1, 0, 0],
  "legR.thigh": [0.04, 0, -0.12], "legR.knee": [0.14, 0, 0],
  _body: { y: 0.12 }
});

const CAST_RELEASE = pose({
  hips: [0.18, 0, 0], spine: [0.16, 0, 0], chest: [0.24, 0, 0], head: [-0.24, 0, 0],
  "armL.upper": [-1.9, 0, 0.24], "armL.elbow": [-0.1, 0, 0], "armL.hand": [0.3, 0, 0],
  "armR.upper": [-1.95, 0, -0.2], "armR.elbow": [-0.1, 0, 0], "armR.hand": [0.3, 0, 0],
  "legL.thigh": [-0.4, 0, 0.1], "legL.knee": [0.34, 0, 0],
  "legR.thigh": [0.3, 0, -0.12], "legR.knee": [0.4, 0, 0],
  _body: { y: -0.06, z: 0.08 }
});

const PRAY = pose({
  hips: [0.02, 0, 0], spine: [0.04, 0, 0], chest: [0.06, 0, 0], head: [0.14, 0, 0],
  "armL.upper": [-1.5, 0, 0.16], "armL.elbow": [-1.1, 0, 0],
  "armR.upper": [-1.5, 0, -0.16], "armR.elbow": [-1.1, 0, 0],
  "legL.thigh": [0, 0, 0.07], "legL.knee": [0.06, 0, 0],
  "legR.thigh": [0, 0, -0.07], "legR.knee": [0.06, 0, 0],
  _body: { y: 0 }
});

const PRAY_OPEN = pose({
  hips: [-0.06, 0, 0], spine: [-0.08, 0, 0], chest: [-0.16, 0, 0], head: [0.26, 0, 0],
  "armL.upper": [-2.2, 0, 0.75], "armL.elbow": [-0.16, 0, 0],
  "armR.upper": [-2.2, 0, -0.75], "armR.elbow": [-0.16, 0, 0],
  "legL.thigh": [0, 0, 0.07], "legL.knee": [0.04, 0, 0],
  "legR.thigh": [0, 0, -0.07], "legR.knee": [0.04, 0, 0],
  _body: { y: 0.14 }
});

// 防御
const GUARD = pose({
  hips: [0.14, 0.16, 0], spine: [0.1, 0.1, 0], chest: [0.18, 0.2, 0], head: [-0.1, -0.18, 0],
  "armL.upper": [-1.5, 0, 0.5], "armL.elbow": [-1.5, 0, 0], "armL.hand": [-0.3, 0, 0],
  "armR.upper": [-1.0, 0, -0.4], "armR.elbow": [-1.7, 0, 0],
  "legL.thigh": [-0.42, 0, 0.16], "legL.knee": [0.6, 0, 0],
  "legR.thigh": [0.34, 0, -0.18], "legR.knee": [0.56, 0, 0],
  _body: { y: -0.12 }
});

// 被弾
const HIT_LIGHT = pose({
  hips: [-0.22, 0, 0], spine: [-0.2, 0, 0], chest: [-0.3, -0.14, 0], head: [0.4, 0.1, 0],
  "armL.upper": [0.55, 0, 0.6], "armL.elbow": [-0.6, 0, 0],
  "armR.upper": [0.5, 0, -0.6], "armR.elbow": [-0.6, 0, 0],
  "legL.thigh": [0.3, 0, 0.12], "legL.knee": [0.3, 0, 0],
  "legR.thigh": [-0.16, 0, -0.14], "legR.knee": [0.4, 0, 0],
  _body: { y: -0.05, z: -0.12 }
});

const HIT_HEAVY = pose({
  hips: [-0.44, 0.1, 0], spine: [-0.36, 0.08, 0], chest: [-0.5, -0.24, 0], head: [0.72, 0.16, 0],
  "armL.upper": [0.95, 0, 0.95], "armL.elbow": [-0.4, 0, 0],
  "armR.upper": [0.9, 0, -0.95], "armR.elbow": [-0.4, 0, 0],
  "legL.thigh": [0.56, 0, 0.14], "legL.knee": [0.24, 0, 0],
  "legR.thigh": [-0.34, 0, -0.16], "legR.knee": [0.72, 0, 0],
  _body: { y: -0.14, z: -0.3 }
});

// 勝利・敗北
const VICTORY_A = pose({
  hips: [-0.06, 0, 0], spine: [-0.08, 0, 0], chest: [-0.14, 0, 0], head: [0.2, 0, 0],
  "armL.upper": [-0.4, 0, 0.5], "armL.elbow": [-0.9, 0, 0],
  "armR.upper": [-2.55, 0, -0.4], "armR.elbow": [-0.16, 0, 0],
  "legL.thigh": [-0.06, 0, 0.1], "legL.knee": [0.1, 0, 0],
  "legR.thigh": [0.04, 0, -0.12], "legR.knee": [0.12, 0, 0],
  _body: { y: 0.04 }
});

const VICTORY_B = pose({
  hips: [-0.02, 0, 0], spine: [-0.04, 0, 0], chest: [-0.08, 0.06, 0], head: [0.12, -0.06, 0],
  "armL.upper": [-0.3, 0, 0.44], "armL.elbow": [-0.8, 0, 0],
  "armR.upper": [-2.7, 0, -0.34], "armR.elbow": [-0.1, 0, 0],
  "legL.thigh": [-0.04, 0, 0.1], "legL.knee": [0.08, 0, 0],
  "legR.thigh": [0.02, 0, -0.12], "legR.knee": [0.1, 0, 0],
  _body: { y: 0.09 }
});

const STAGGER = pose({
  hips: [-0.4, 0.2, 0], spine: [-0.3, 0.1, 0], chest: [-0.44, -0.2, 0], head: [0.6, 0.2, 0],
  "armL.upper": [0.7, 0, 0.5], "armL.elbow": [-0.8, 0, 0],
  "armR.upper": [0.6, 0, -0.5], "armR.elbow": [-0.9, 0, 0],
  "legL.thigh": [0.5, 0, 0.16], "legL.knee": [0.5, 0, 0],
  "legR.thigh": [-0.3, 0, -0.18], "legR.knee": [0.9, 0, 0],
  _body: { y: -0.24, z: -0.18 }
});

// 倒れる。足元を軸に体ごと後ろへ倒し、地面に埋まらない高さで止める。
const DOWN = pose({
  hips: [-0.35, 0.24, 0], spine: [-0.16, 0, 0], chest: [-0.22, -0.18, 0], head: [0.46, 0.26, 0],
  "armL.upper": [1.15, 0, 1.2], "armL.elbow": [-0.28, 0, 0],
  "armR.upper": [1.05, 0, -1.25], "armR.elbow": [-0.22, 0, 0],
  "legL.thigh": [0.5, 0, 0.34], "legL.knee": [0.72, 0, 0],
  "legR.thigh": [0.66, 0, -0.28], "legR.knee": [0.44, 0, 0],
  _body: { y: -0.2, z: -0.44, rx: -1.24 }
});

const ENTER = pose({
  hips: [0.3, 0, 0], spine: [0.2, 0, 0], chest: [0.28, 0, 0], head: [-0.34, 0, 0],
  "armL.upper": [-0.3, 0, 0.55], "armL.elbow": [-1.6, 0, 0],
  "armR.upper": [-0.25, 0, -0.55], "armR.elbow": [-1.7, 0, 0],
  "legL.thigh": [-0.9, 0, 0.2], "legL.knee": [1.5, 0, 0],
  "legR.thigh": [0.3, 0, -0.2], "legR.knee": [0.3, 0, 0],
  _body: { y: -0.34 }
});

// --- クリップ ---
// t は 0..1 の正規化時間。

function clip(duration, keys, { loop = false, easing = "ease" } = {}) {
  return { duration, keys, loop, easing };
}

const IDLE_BY_STANCE = {
  heavy: clip(3.4, [
    { t: 0, pose: IDLE_HEAVY }, { t: 0.5, pose: IDLE_BREATH_HEAVY }, { t: 1, pose: IDLE_HEAVY }
  ], { loop: true }),
  light: clip(2.4, [
    { t: 0, pose: IDLE_LIGHT }, { t: 0.5, pose: IDLE_BREATH_LIGHT }, { t: 1, pose: IDLE_LIGHT }
  ], { loop: true }),
  caster: clip(4.2, [
    { t: 0, pose: IDLE_CASTER }, { t: 0.5, pose: IDLE_BREATH_CASTER }, { t: 1, pose: IDLE_CASTER }
  ], { loop: true })
};

export const CLIPS = {
  idleHeavy: IDLE_BY_STANCE.heavy,
  idleLight: IDLE_BY_STANCE.light,
  idleCaster: IDLE_BY_STANCE.caster,

  run: clip(0.52, [
    { t: 0, pose: RUN_A }, { t: 0.25, pose: RUN_AIR }, { t: 0.5, pose: RUN_B }, { t: 0.75, pose: RUN_AIR }, { t: 1, pose: RUN_A }
  ], { loop: true }),

  slash: clip(0.92, [
    { t: 0, pose: SLASH_READY, easing: "out" },
    { t: 0.34, pose: SLASH_READY },
    { t: 0.52, pose: SLASH_HIT, easing: "in" },
    { t: 0.72, pose: SLASH_FOLLOW },
    { t: 1, pose: SLASH_FOLLOW }
  ]),

  slashHeavy: clip(1.24, [
    { t: 0, pose: SLASH_READY },
    { t: 0.42, pose: SLASH_READY },
    { t: 0.58, pose: SLASH_HIT, easing: "in" },
    { t: 0.78, pose: SLASH_FOLLOW },
    { t: 1, pose: SLASH_FOLLOW }
  ]),

  thrust: clip(0.78, [
    { t: 0, pose: THRUST_READY },
    { t: 0.36, pose: THRUST_READY },
    { t: 0.5, pose: THRUST_HIT, easing: "in" },
    { t: 0.74, pose: THRUST_READY },
    { t: 1, pose: THRUST_READY }
  ]),

  combo: clip(1.5, [
    { t: 0, pose: PUNCH_READY },
    { t: 0.16, pose: PUNCH_L, easing: "in" },
    { t: 0.3, pose: PUNCH_READY },
    { t: 0.44, pose: PUNCH_R, easing: "in" },
    { t: 0.58, pose: PUNCH_READY },
    { t: 0.74, pose: KICK, easing: "in" },
    { t: 0.9, pose: PUNCH_READY },
    { t: 1, pose: PUNCH_READY }
  ]),

  cast: clip(1.55, [
    { t: 0, pose: CAST_CHARGE },
    { t: 0.42, pose: CAST_PEAK },
    { t: 0.62, pose: CAST_PEAK },
    { t: 0.74, pose: CAST_RELEASE, easing: "in" },
    { t: 1, pose: CAST_RELEASE }
  ]),

  castLong: clip(2.1, [
    { t: 0, pose: CAST_CHARGE },
    { t: 0.36, pose: CAST_PEAK },
    { t: 0.68, pose: CAST_PEAK },
    { t: 0.8, pose: CAST_RELEASE, easing: "in" },
    { t: 1, pose: CAST_RELEASE }
  ]),

  pray: clip(1.7, [
    { t: 0, pose: PRAY },
    { t: 0.4, pose: PRAY },
    { t: 0.62, pose: PRAY_OPEN },
    { t: 1, pose: PRAY_OPEN }
  ]),

  guard: clip(0.5, [{ t: 0, pose: GUARD }, { t: 1, pose: GUARD }]),

  hit: clip(0.46, [
    { t: 0, pose: HIT_LIGHT, easing: "in" },
    { t: 0.4, pose: HIT_LIGHT },
    { t: 1, pose: HIT_LIGHT }
  ]),

  hitHeavy: clip(0.7, [
    { t: 0, pose: HIT_HEAVY, easing: "in" },
    { t: 0.34, pose: HIT_HEAVY },
    { t: 0.7, pose: STAGGER },
    { t: 1, pose: STAGGER }
  ]),

  victory: clip(2.6, [
    { t: 0, pose: VICTORY_A }, { t: 0.5, pose: VICTORY_B }, { t: 1, pose: VICTORY_A }
  ], { loop: true }),

  defeat: clip(1.3, [
    { t: 0, pose: STAGGER, easing: "in" },
    { t: 0.42, pose: STAGGER },
    { t: 1, pose: DOWN }
  ]),

  down: clip(2, [{ t: 0, pose: DOWN }, { t: 1, pose: DOWN }], { loop: true }),

  enter: clip(0.8, [
    { t: 0, pose: ENTER }, { t: 1, pose: ENTER }
  ])
};

export function idleClipFor(stance) {
  return stance === "heavy" ? "idleHeavy" : stance === "caster" ? "idleCaster" : "idleLight";
}

// --- 補間 ---

function lerpPose(a, b, t, out) {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  keys.forEach((key) => {
    if (key === "_body") {
      const ab = a._body || {}; const bb = b._body || {};
      out._body = {
        y: THREE.MathUtils.lerp(ab.y || 0, bb.y || 0, t),
        z: THREE.MathUtils.lerp(ab.z || 0, bb.z || 0, t),
        x: THREE.MathUtils.lerp(ab.x || 0, bb.x || 0, t),
        // 足元を軸に体ごと倒す。倒れる演出で使う。
        rx: THREE.MathUtils.lerp(ab.rx || 0, bb.rx || 0, t)
      };
      return;
    }
    const av = a[key] || ZERO;
    const bv = b[key] || ZERO;
    const target = out[key] || (out[key] = [0, 0, 0]);
    target[0] = THREE.MathUtils.lerp(av[0], bv[0], t);
    target[1] = THREE.MathUtils.lerp(av[1], bv[1], t);
    target[2] = THREE.MathUtils.lerp(av[2], bv[2], t);
  });
  return out;
}

function sampleClip(clipDef, time, out) {
  const keys = clipDef.keys;
  const duration = clipDef.duration;
  let t = duration > 0 ? time / duration : 1;
  if (clipDef.loop) t = t % 1;
  else t = Math.min(1, t);
  let i = 0;
  while (i < keys.length - 2 && keys[i + 1].t <= t) i += 1;
  const a = keys[i];
  const b = keys[Math.min(i + 1, keys.length - 1)];
  const span = Math.max(1e-6, b.t - a.t);
  const local = THREE.MathUtils.clamp((t - a.t) / span, 0, 1);
  const easing = EASINGS[b.easing || clipDef.easing || "ease"] || ease;
  return lerpPose(a.pose, b.pose, easing(local), out);
}

const JOINT_CACHE = new WeakMap();

function resolveJoint(actor, path) {
  let map = JOINT_CACHE.get(actor);
  if (!map) { map = new Map(); JOINT_CACHE.set(actor, map); }
  if (map.has(path)) return map.get(path);
  const j = actor.joints;
  let node = null;
  if (path === "hips") node = j.hips;
  else if (path === "spine") node = j.spine;
  else if (path === "chest") node = j.chest;
  else if (path === "neck") node = j.neck;
  else if (path === "head") node = j.head;
  else {
    const [group, part] = path.split(".");
    if (group === "armL") node = j.arms.L[part];
    else if (group === "armR") node = j.arms.R[part];
    else if (group === "legL") node = j.legs.L[part];
    else if (group === "legR") node = j.legs.R[part];
  }
  map.set(path, node || null);
  return node || null;
}

export class Animator {
  constructor(actor) {
    this.actor = actor;
    this.stance = actor.visual.stance;
    this.idleName = idleClipFor(this.stance);
    this.current = { name: this.idleName, time: 0, speed: 1 };
    this.fadeFrom = null;
    this.fadeT = 1;
    this.fadeDuration = 0.2;
    this.poseA = {};
    this.poseB = {};
    this.poseOut = {};
    this.snapshot = {};
    this.additive = { chestY: 0, headY: 0 };
    this.timeScale = 1;
    this.onEnd = null;
  }

  get clip() {
    return CLIPS[this.current.name] || CLIPS[this.idleName];
  }

  play(name, { speed = 1, fade = 0.18, onEnd = null } = {}) {
    if (!CLIPS[name]) name = this.idleName;
    // 現在の見た目を snapshot して、そこからクロスフェードする。
    this.snapshot = JSON.parse(JSON.stringify(this.poseOut));
    this.fadeFrom = Object.keys(this.snapshot).length ? this.snapshot : null;
    this.fadeT = this.fadeFrom ? 0 : 1;
    this.fadeDuration = Math.max(0.001, fade);
    this.current = { name, time: 0, speed };
    this.onEnd = onEnd;
    this.ended = false;
    return this;
  }

  playIdle(fade = 0.28) {
    return this.play(this.idleName, { fade });
  }

  // クリップ内の正規化時間。演出のタイミング合わせに使う。
  get progress() {
    const c = this.clip;
    return c.duration > 0 ? Math.min(1, this.current.time / c.duration) : 1;
  }

  update(dt) {
    const c = this.clip;
    this.current.time += dt * this.current.speed * this.timeScale;
    if (!c.loop && this.current.time >= c.duration && !this.ended) {
      this.ended = true;
      const cb = this.onEnd;
      this.onEnd = null;
      if (cb) cb();
    }
    sampleClip(c, this.current.time, this.poseA);
    let result = this.poseA;
    if (this.fadeT < 1 && this.fadeFrom) {
      this.fadeT = Math.min(1, this.fadeT + dt / this.fadeDuration);
      result = lerpPose(this.fadeFrom, this.poseA, ease(this.fadeT), this.poseB);
    }
    this.poseOut = result;
    this.apply(result);
  }

  apply(poseData) {
    const actor = this.actor;
    Object.keys(poseData).forEach((path) => {
      if (path === "_body") return;
      const node = resolveJoint(actor, path);
      if (!node) return;
      const v = poseData[path];
      node.rotation.set(v[0], v[1], v[2]);
    });
    const body = poseData._body || {};
    actor.body.position.set(body.x || 0, body.y || 0, body.z || 0);
    actor.body.rotation.x = body.rx || 0;
  }
}

// --- 手続き的な追加演出（布・オーラ・杖の玉） ---

export function updateActorExtras(actor, dt, elapsed, velocity = 0) {
  const sway = Math.sin(elapsed * 1.3 + actor.character.seed % 10) * 0.06;

  if (actor.cape) {
    actor.cape.bones.forEach((bone, index) => {
      const lag = index * 0.16;
      const target = 0.18 + Math.sin(elapsed * 2.1 - lag * 3) * 0.07 + velocity * (0.5 + index * 0.16);
      bone.rotation.x += (target - bone.rotation.x) * Math.min(1, dt * (10 - index * 1.4));
      bone.rotation.z += (sway * (index + 1) * 0.35 - bone.rotation.z) * Math.min(1, dt * 6);
    });
  }

  if (actor.robe) {
    actor.robe.root.rotation.x += ((-velocity * 0.22) - actor.robe.root.rotation.x) * Math.min(1, dt * 8);
    actor.robe.root.rotation.z += (sway * 0.4 - actor.robe.root.rotation.z) * Math.min(1, dt * 5);
  }

  const orb = actor.weapons.main?.getObjectByName?.("orb");
  if (orb) {
    orb.rotation.y += dt * 1.6;
    orb.rotation.x += dt * 0.9;
    const pulse = 1 + Math.sin(elapsed * 3.4) * 0.08;
    orb.scale.setScalar(pulse);
  }

  const halo = actor.joints.head.getObjectByName?.("halo");
  if (halo) {
    halo.rotation.z += dt * 0.8;
    halo.position.y = 0.3 + Math.sin(elapsed * 2) * 0.012;
  }

  const tail = actor.joints.head.getObjectByName?.("bandTail");
  if (tail) {
    tail.rotation.x = 0.3 + Math.sin(elapsed * 3.1) * 0.16 + velocity * 0.5;
    tail.rotation.z = Math.sin(elapsed * 2.3) * 0.12;
  }

  if (actor.auraMat.opacity > 0.001) {
    actor.aura.rotation.y += dt * 1.1;
    actor.aura.scale.setScalar(1 + Math.sin(elapsed * 4) * 0.05);
  }
}

export { EASINGS };
