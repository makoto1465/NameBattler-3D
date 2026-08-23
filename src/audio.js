// NameBattler 3D — 音まわり
// BGM は mp3、効果音は mp3（読めないときは WebAudio の合成音にフォールバック）。

import { MUSIC_TRACKS, MUSIC_VOLUMES, SFX_TRACKS, SFX_VOLUMES, AUDIO_PREFS_KEY } from "./data.js";

const audioState = {
  audioOn: true,
  audioReady: false,
  audioUnlocked: false,
  ctx: null,
  musicTrack: null,
  musicTracks: new Set(),
  musicMode: null,
  musicRetryArmed: false,
  awaitingGesture: false,
  modeResolver: () => "menu",
  onChange: () => {}
};

export function initAudio({ modeResolver, onChange }) {
  audioState.modeResolver = modeResolver || audioState.modeResolver;
  audioState.onChange = onChange || audioState.onChange;
  loadAudioPrefs();
  // 最初の再生試行はほぼ確実にブラウザに拒否される（起動直後はまだユーザー操作がない）。
  // その拒否が非同期に確定するのを待ってから待ち構えると、確定するまでの間に
  // ユーザーが最初に押したクリックを取りこぼす。なので起動直後から先回りして構えておく。
  armMusicRetry();
}

export function isAudioOn() {
  return audioState.audioOn;
}

export function ensureAudio() {
  if (!audioState.audioOn) return;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  if (!audioState.ctx) {
    audioState.ctx = new Ctx();
    audioState.audioReady = true;
  }
  if (audioState.ctx.state === "suspended") audioState.ctx.resume();
}

function loadAudioPrefs() {
  try {
    const raw = localStorage.getItem(AUDIO_PREFS_KEY);
    if (!raw) return;
    const prefs = JSON.parse(raw);
    if (typeof prefs.audioOn === "boolean") audioState.audioOn = prefs.audioOn;
    if (prefs.audioUnlocked) audioState.audioUnlocked = true;
  } catch {}
}

function saveAudioPrefs() {
  try {
    localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify({
      audioOn: audioState.audioOn,
      audioUnlocked: audioState.audioUnlocked
    }));
  } catch {}
}

export function toggleAudio() {
  audioState.audioOn = !audioState.audioOn;
  if (audioState.audioOn) {
    // ミュート解除の操作そのものが有効なユーザー操作なので、
    // 「操作待ち」フラグに引っかかって再生をスキップしないようにする。
    audioState.awaitingGesture = false;
    ensureAudio();
    startMusic(audioState.modeResolver());
  } else {
    stopMusic();
  }
  saveAudioPrefs();
  audioState.onChange();
}

export function startMusic(mode = "menu") {
  if (!audioState.audioOn) return;
  if (audioState.musicTrack && audioState.musicMode === mode && !audioState.musicTrack.paused) return;
  // ブラウザの自動再生ブロックで待たされている間は、再描画のたびに
  // 無駄な読み込み・再試行を繰り返さない。最初のユーザー操作で retry() が再開する。
  if (audioState.awaitingGesture) return;
  stopMusic();
  audioState.musicMode = mode;
  const track = new Audio(MUSIC_TRACKS[mode] || MUSIC_TRACKS.menu);
  audioState.musicTracks.add(track);
  track.loop = true;
  track.autoplay = true;
  track.preload = "auto";
  track.playsInline = true;
  track.volume = MUSIC_VOLUMES[mode] || MUSIC_VOLUMES.menu;
  audioState.musicTrack = track;
  track.play().then(() => {
    audioState.audioUnlocked = true;
    audioState.awaitingGesture = false;
    saveAudioPrefs();
  }).catch((error) => {
    audioState.musicTracks.delete(track);
    if (audioState.musicTrack === track) audioState.musicTrack = null;
    if (error.name === "NotAllowedError") audioState.awaitingGesture = true;
    armMusicRetry();
  });
}

export function stopMusic() {
  audioState.musicTracks.forEach((track) => {
    track.pause();
    track.currentTime = 0;
  });
  audioState.musicTracks.clear();
  audioState.musicTrack = null;
  audioState.musicMode = null;
}

function armMusicRetry() {
  if (audioState.musicRetryArmed) return;
  audioState.musicRetryArmed = true;
  const retry = () => {
    audioState.musicRetryArmed = false;
    audioState.awaitingGesture = false;
    document.removeEventListener("pointerdown", retry);
    document.removeEventListener("keydown", retry);
    audioState.audioUnlocked = true;
    saveAudioPrefs();
    if (audioState.audioOn) {
      ensureAudio();
      startMusic(audioState.modeResolver());
    }
  };
  document.addEventListener("pointerdown", retry, { once: true });
  document.addEventListener("keydown", retry, { once: true });
}

function playSample(kind, rate = 1) {
  const src = SFX_TRACKS[kind];
  if (!audioState.audioOn || !src) return false;
  const sample = new Audio(src);
  sample.preload = "auto";
  sample.volume = SFX_VOLUMES[kind] || 0.42;
  sample.playbackRate = rate;
  sample.play().then(() => {
    audioState.audioUnlocked = true;
    saveAudioPrefs();
  }).catch(() => {});
  return true;
}

function tone(freq, duration, type, volume) {
  if (!audioState.audioOn || !audioState.ctx) return;
  const ctx = audioState.ctx;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(volume, ctx.currentTime + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + duration + 0.02);
}

export function playTone(kind, rate = 1) {
  if (!audioState.audioOn) return;
  if (playSample(kind, rate)) return;
  ensureAudio();
  if (!audioState.audioReady) return;
  if (kind === "attack") {
    tone(660, 0.08, "square", 0.09);
    setTimeout(() => tone(240, 0.08, "sawtooth", 0.06), 70);
  } else if (kind === "magic") {
    [392, 523.25, 783.99].forEach((freq, index) => setTimeout(() => tone(freq, 0.16, "triangle", 0.08), index * 55));
  } else if (kind === "heal") {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => setTimeout(() => tone(freq, 0.13, "sine", 0.065), index * 65));
  } else if (kind === "guard") {
    tone(180, 0.12, "triangle", 0.055);
  } else if (kind === "win") {
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, index) => setTimeout(() => tone(freq, 0.18, "square", 0.075), index * 105));
  } else if (kind === "down") {
    [196, 164.81, 130.81].forEach((freq, index) => setTimeout(() => tone(freq, 0.2, "sawtooth", 0.055), index * 120));
  }
}

// 3D の演出に合わせた重低音のヒット。WebAudio が使えるときだけ鳴る。
export function playImpactThump(strength = 1) {
  if (!audioState.audioOn) return;
  ensureAudio();
  const ctx = audioState.ctx;
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(140 * strength, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(38, ctx.currentTime + 0.28);
  gain.gain.setValueAtTime(0.0001, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.16 * strength, ctx.currentTime + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.34);
  osc.connect(gain).connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + 0.36);
}
