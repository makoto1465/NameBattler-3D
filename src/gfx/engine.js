// NameBattler 3D — 描画エンジン
// WebGLRenderer と EffectComposer をひとつだけ作り、シーンを差し替えて使う。

import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { GFX_PREFS_KEY } from "../data.js";

// 端末の力に応じた描画設定。high は最大画質、low はノートPC/スマホ向け。
const QUALITY_PRESETS = {
  ultra: { pixelRatio: 2, shadowSize: 2048, shadows: true, bloom: true, motes: 1, softShadow: true },
  high: { pixelRatio: 1.75, shadowSize: 2048, shadows: true, bloom: true, motes: 1, softShadow: true },
  medium: { pixelRatio: 1.35, shadowSize: 1024, shadows: true, bloom: true, motes: 0.6, softShadow: false },
  low: { pixelRatio: 1, shadowSize: 0, shadows: false, bloom: false, motes: 0.3, softShadow: false }
};

// THREE.Clock は非推奨になったので、同じ使い勝手の小さな時計を自前で持つ。
class FrameTimer {
  constructor() {
    this.elapsedTime = 0;
    this._last = 0;
  }

  getDelta() {
    const now = performance.now() / 1000;
    const delta = this._last ? now - this._last : 0;
    this._last = now;
    this.elapsedTime += delta;
    return delta;
  }
}

function detectQuality() {
  try {
    const saved = localStorage.getItem(GFX_PREFS_KEY);
    if (saved && QUALITY_PRESETS[saved]) return saved;
  } catch {}
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
  const cores = navigator.hardwareConcurrency || 4;
  const memory = navigator.deviceMemory || 4;
  if (mobile) return cores >= 8 && memory >= 6 ? "medium" : "low";
  if (cores >= 12 && memory >= 8) return "ultra";
  if (cores >= 8) return "high";
  if (cores >= 4) return "medium";
  return "low";
}

class Engine {
  constructor() {
    this.canvas = null;
    this.renderer = null;
    this.composer = null;
    this.renderPass = null;
    this.bloomPass = null;
    this.scene = null;
    this.camera = null;
    this.clock = new FrameTimer();
    this.updaters = new Set();
    this.running = false;
    this.quality = detectQuality();
    this.settings = QUALITY_PRESETS[this.quality];
    this.width = 1;
    this.height = 1;
    this.onResizeHooks = new Set();
    this._frame = this._frame.bind(this);
  }

  mount(canvas) {
    if (this.canvas === canvas && this.renderer) return this.renderer;
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: this.quality !== "low",
      powerPreference: "high-performance",
      alpha: false,
      stencil: false
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.settings.pixelRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = this.settings.shadows;
    this.renderer.shadowMap.type = this.settings.softShadow ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;

    const size = this._measure();
    const target = new THREE.WebGLRenderTarget(size.width, size.height, {
      type: THREE.HalfFloatType,
      samples: this.quality === "low" ? 0 : 4
    });
    this.composer = new EffectComposer(this.renderer, target);
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.PerspectiveCamera());
    this.composer.addPass(this.renderPass);
    if (this.settings.bloom) {
      this.bloomPass = new UnrealBloomPass(new THREE.Vector2(size.width, size.height), 0.8, 0.62, 0.72);
      this.composer.addPass(this.bloomPass);
    }
    this.composer.addPass(new OutputPass());

    window.addEventListener("resize", () => this.resize());
    // 端末の回転やウィンドウ分割など、resize イベントが来ない変化も拾う。
    if (window.ResizeObserver && canvas.parentElement) {
      this._observer = new ResizeObserver(() => this.resize());
      this._observer.observe(canvas.parentElement);
    }
    this.resize();
    return this.renderer;
  }

  _measure() {
    const parent = this.canvas?.parentElement;
    const width = Math.max(1, Math.floor(parent?.clientWidth || window.innerWidth));
    const height = Math.max(1, Math.floor(parent?.clientHeight || window.innerHeight));
    return { width, height };
  }

  resize() {
    if (!this.renderer) return;
    const { width, height } = this._measure();
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.renderer.setSize(width, height, false);
    this.composer.setSize(width, height);
    if (this.bloomPass) this.bloomPass.resolution.set(width, height);
    if (this.camera) {
      this.camera.aspect = width / height;
      this.camera.updateProjectionMatrix();
    }
    this.onResizeHooks.forEach((hook) => hook(width, height));
  }

  setBloom(strength, radius = 0.62, threshold = 0.72) {
    if (!this.bloomPass) return;
    this.bloomPass.strength = strength;
    this.bloomPass.radius = radius;
    this.bloomPass.threshold = threshold;
  }

  setExposure(value) {
    if (this.renderer) this.renderer.toneMappingExposure = value;
  }

  setScene(scene, camera) {
    this.scene = scene;
    this.camera = camera;
    this.renderPass.scene = scene;
    this.renderPass.camera = camera;
    if (camera?.isPerspectiveCamera) {
      camera.aspect = this.width / this.height;
      camera.updateProjectionMatrix();
    }
  }

  addUpdater(fn) {
    this.updaters.add(fn);
    return () => this.updaters.delete(fn);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.clock.getDelta();
    this.renderer.setAnimationLoop(this._frame);
  }

  stop() {
    this.running = false;
    this.renderer?.setAnimationLoop(null);
  }

  _frame() {
    const delta = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;
    this.updaters.forEach((fn) => fn(delta, elapsed));
    if (this.scene && this.camera) this.composer.render(delta);
  }

  // 画面をワールド座標から求める。HUD の数字表示に使う。
  projectToScreen(worldPosition, out = { x: 0, y: 0, visible: true }) {
    if (!this.camera) return out;
    const v = worldPosition.clone().project(this.camera);
    out.x = (v.x * 0.5 + 0.5) * this.width;
    out.y = (-v.y * 0.5 + 0.5) * this.height;
    out.visible = v.z < 1;
    return out;
  }

  setQuality(quality) {
    if (!QUALITY_PRESETS[quality] || quality === this.quality) return false;
    try { localStorage.setItem(GFX_PREFS_KEY, quality); } catch {}
    return true;
  }

  get qualityLabel() {
    return { ultra: "最高", high: "高", medium: "中", low: "軽量" }[this.quality] || this.quality;
  }
}

export const engine = new Engine();
export { THREE, QUALITY_PRESETS };
