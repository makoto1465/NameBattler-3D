// NameBattler 3D — 音まわり
// BGM は mp3、効果音は mp3（読めないときは WebAudio の合成音にフォールバック）。

import { MUSIC_TRACKS, MUSIC_VOLUMES, SFX_TRACKS, SFX_VOLUMES, AUDIO_PREFS_KEY } from "./data.js";

// 自動再生の解禁を待つあいだ、どの操作を再生のきっかけにするか。
const GESTURE_EVENTS = ["pointerdown", "touchstart", "keydown"];

const audioState = {
  audioOn: true,
  audioReady: false,
  audioUnlocked: false,
  ctx: null,
  musicTrack: null,
  musicTracks: new Set(),
  musicMode: null,
  musicRetryArmed: false,
  retryHandler: null,
  awaitingGesture: false,
  // 「play() が解決した」だけでは足りない。実際に音が進んでいるかどうかを持つ。
  playbackConfirmed: false,
  // 再生を投げたがまだ結果が返っていない曲。二重に鳴らしにいかないための目印。
  pendingMode: null,
  modeResolver: () => "menu",
  onChange: () => {}
};

export function initAudio({ modeResolver, onChange }) {
  audioState.modeResolver = modeResolver || audioState.modeResolver;
  audioState.onChange = onChange || audioState.onChange;
  loadAudioPrefs();
  // 起動直後の再生はユーザー操作がないので、ブラウザにほぼ確実に拒否される。
  // その拒否がいつ確定するかはブラウザ任せなので、確定を待たずに先回りして構えておく。
  armMusicRetry();
}

/**
 * 本当に音が進んでいるか。
 * 自動再生を拒否されている最中のブラウザは paused が false のままになることがあり、
 * paused だけを見ると「鳴っている」と誤判定する。currentTime が進んでいるかで見分ける。
 */
function isTrackReallyPlaying() {
  const track = audioState.musicTrack;
  return Boolean(track) && !track.paused && !track.ended && track.currentTime > 0;
}

function confirmPlayback() {
  audioState.playbackConfirmed = true;
  audioState.pendingMode = null;
  audioState.awaitingGesture = false;
  audioState.audioUnlocked = true;
  saveAudioPrefs();
  disarmMusicRetry();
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
    // ミュート解除の操作そのものが有効なユーザー操作なので、待ち状態を捨てて必ず鳴らしにいく。
    ensureAudio();
    startMusic(audioState.modeResolver(), { force: true });
  } else {
    stopMusic();
  }
  saveAudioPrefs();
  audioState.onChange();
}

/**
 * BGM を鳴らす。
 * force を立てると、待ち状態や再生中の判定を無視して必ず鳴らし直す。
 * ユーザー操作の中から呼ぶときは必ず force を立てること。操作は一度きりなので、
 * 「たぶん鳴っている」で見送ると次の操作までまるごと無音になる。
 */
export function startMusic(mode = "menu", { force = false } = {}) {
  if (!audioState.audioOn) return;
  if (!force) {
    // 確認できた再生が続いているなら触らない。
    if (audioState.playbackConfirmed && audioState.musicMode === mode && isTrackReallyPlaying()) return;
    // 同じ曲の結果待ち中なら重ねて鳴らさない。画面は何度も描き直されるため、
    // これがないと直前の再生を pause() で潰しながら読み込み直しを繰り返す。
    if (audioState.pendingMode === mode) return;
    // 自動再生の解禁待ちのあいだは、再描画のたびに読み込み直さない。
    // 次のユーザー操作で retry() が force 付きで入り直す。
    if (audioState.awaitingGesture) return;
  }
  stopMusic();
  audioState.musicMode = mode;
  audioState.pendingMode = mode;
  const track = new Audio(MUSIC_TRACKS[mode] || MUSIC_TRACKS.menu);
  audioState.musicTracks.add(track);
  track.loop = true;
  track.autoplay = true;
  track.preload = "auto";
  track.playsInline = true;
  track.volume = MUSIC_VOLUMES[mode] || MUSIC_VOLUMES.menu;
  audioState.musicTrack = track;
  // playing イベントは「本当に音が出はじめた」ときだけ飛ぶので、これを成功の判定に使う。
  track.addEventListener("playing", () => {
    if (audioState.musicTrack === track) confirmPlayback();
  }, { once: true });
  track.play().then(() => {
    if (audioState.musicTrack !== track) return;
    audioState.pendingMode = null;
    confirmPlayback();
  }).catch(() => {
    audioState.musicTracks.delete(track);
    // すでに次の再生に切り替わったあとなら、古いトラックの後始末なので状態は触らない。
    // pause() は保留中の play() を AbortError で失敗させるため、ここを見分けないと
    // 鳴りはじめた直後に「操作待ち」へ戻してしまい、次の曲から無音になる。
    if (audioState.musicTrack !== track) return;
    audioState.musicTrack = null;
    audioState.pendingMode = null;
    audioState.playbackConfirmed = false;
    audioState.awaitingGesture = true;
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
  audioState.pendingMode = null;
  audioState.playbackConfirmed = false;
}

/**
 * 自動再生が解禁されるまで、あらゆる操作を再生のきっかけとして拾い続ける。
 * once は使わない。一度の操作で必ず鳴るとは限らないため、鳴るまで張り続ける。
 * capture 相にしているのは、画面側のクリック処理より先に必ず走らせるため。
 */
function armMusicRetry() {
  if (audioState.musicRetryArmed) return;
  audioState.musicRetryArmed = true;
  const retry = () => {
    if (!audioState.audioOn) return;
    if (isTrackReallyPlaying()) {
      confirmPlayback();
      return;
    }
    ensureAudio();
    startMusic(audioState.modeResolver(), { force: true });
  };
  audioState.retryHandler = retry;
  GESTURE_EVENTS.forEach((type) => document.addEventListener(type, retry, true));
}

function disarmMusicRetry() {
  if (!audioState.musicRetryArmed) return;
  audioState.musicRetryArmed = false;
  const retry = audioState.retryHandler;
  if (retry) GESTURE_EVENTS.forEach((type) => document.removeEventListener(type, retry, true));
  audioState.retryHandler = null;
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
