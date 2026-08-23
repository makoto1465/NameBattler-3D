// NameBattler 3D — 本体
// ルールは元の NameBattler のまま。見せ方だけを 3D に置き換えている。

import {
  STAT_LABELS, SEED_SHOP, BATTLE_SPEEDS, JOBS,
  arenaForStage, DUEL_ARENA, elementOf, GFX_PREFS_KEY
} from "./data.js";
import {
  STAGES, createCharacter, cloneForBattle, availableMagic, availableTechniques,
  fullHeal, expToNext, awardExp, calcDamage, applyStatEffect, tickEffects,
  hasResource, pickAction, makeNamePattern, clamp
} from "./rules.js";
import { initAudio, isAudioOn, ensureAudio, toggleAudio, startMusic, playTone } from "./audio.js";
import { engine } from "./gfx/engine.js";
import { battleScene } from "./gfx/battleScene.js";
import { menuScene } from "./gfx/menuScene.js";

const ui = document.querySelector("#ui");
const overlay = document.querySelector("#scene-overlay");
const canvas = document.querySelector("#scene");

const state = {
  screen: "title",
  mode: "solo",
  error: "",
  preview: null,
  previewTwo: null,
  player: null,
  enemy: null,
  second: null,
  stageIndex: 0,
  selectedStage: 0,
  battle: null,
  auto: false,
  busy: false,
  actionMenu: null,
  result: null,
  battleSpeed: 1,
  nameOne: "",
  nameTwo: ""
};

// --- 画面ルーティング ---

function render() {
  document.body.dataset.screen = state.screen;
  if (state.screen === "battle") {
    renderBattle();
    return;
  }
  menuScene.activate();
  const showsCharacters = state.screen !== "title" && state.screen !== "mode";
  menuScene.setCharacters(showsCharacters ? [state.preview || state.player, state.previewTwo] : []);
  // 広い画面では、UI パネルを左に寄せてキャラクターを右半分に立たせる。
  const wide = window.innerWidth >= 880;
  const duelPair = Boolean(state.previewTwo) && state.screen === "setup";
  menuScene.setFraming(showsCharacters && wide && !duelPair ? 1 : 0);
  document.body.dataset.framing = showsCharacters && wide && !duelPair ? "side" : "center";
  if (isAudioOn()) startMusic("menu");
  if (state.screen === "mode") renderModeSelect();
  else if (state.screen === "result") renderResult();
  else if (state.screen === "shop") renderShop();
  else if (state.screen === "setup") renderSetup();
  else renderTitle();
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

const escapeAttr = escapeHtml;

function soundButton() {
  return `<button class="icon-button sound-button ${isAudioOn() ? "active" : "off"}" data-action="sound" aria-pressed="${isAudioOn() ? "true" : "false"}" title="${isAudioOn() ? "音を消す" : "音を出す"}">${isAudioOn() ? "🔊" : "🔇"}</button>`;
}

function gfxButton() {
  return `<button class="icon-button" data-action="gfx" title="画質を変える">画質 ${engine.qualityLabel}</button>`;
}

function topActions(extra = "") {
  return `
    <div class="top-actions">
      ${extra}
      <button class="icon-button" data-action="help" aria-label="遊び方を開く" title="遊び方">?</button>
      ${gfxButton()}
      ${soundButton()}
    </div>
  `;
}

function statItem(label, value) {
  return `<div class="stat"><span>${label}</span><strong>${value}</strong></div>`;
}

function resourceText(ability) {
  if (!ability.cost) return " / 消費なし";
  return ability.kind === "technique" ? ` / 消費TP ${ability.cost}` : ` / 消費MP ${ability.cost}`;
}

// --- タイトル ---

function renderTitle() {
  ui.innerHTML = `
    <main class="shell title-screen">
      <div class="title-top">${topActions()}</div>
      <section class="title-hero">
        <p class="title-kicker">名前が力になる 3D バトル</p>
        <h1 class="title mega">NameBattler<span class="three-d">3D</span></h1>
        <p class="subtitle">名前から職業、レベル、魔法、特技、運命の能力を呼び出せ。</p>
        <div class="title-actions">
          <button class="primary start-button" data-action="open-mode">ゲームスタート</button>
        </div>
      </section>
      ${helpModal()}
    </main>
  `;
  bindCommon();
  ui.querySelector("[data-action='open-mode']").addEventListener("click", () => {
    playTone("confirm");
    ensureAudio();
    state.screen = "mode";
    state.preview = null;
    state.previewTwo = null;
    render();
  });
}

// --- モード選択 ---

function renderModeSelect() {
  ui.innerHTML = `
    <main class="shell">
      <header class="topbar">
        <div>
          <h1 class="title">NameBattler<span class="three-d">3D</span></h1>
          <p class="subtitle">遊ぶモードを選んでください。</p>
        </div>
        ${topActions()}
      </header>
      <section class="mode-select">
        <button class="mode-card" data-mode="solo">
          <strong>1人用</strong>
          <span>固定ステージを選び、敵を倒して成長する。</span>
        </button>
        <button class="mode-card" data-mode="duel">
          <strong>2人用</strong>
          <span>2つの名前から生まれたキャラクター同士で戦う。</span>
        </button>
      </section>
      ${helpModal()}
    </main>
  `;
  bindCommon();
  ui.querySelectorAll("[data-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      playTone("confirm");
      state.mode = button.dataset.mode;
      state.screen = "setup";
      state.preview = null;
      state.previewTwo = null;
      state.player = null;
      state.second = null;
      state.error = "";
      render();
    });
  });
}

// --- 名前入力 ---

function renderSetup() {
  const hasDecision = Boolean(state.preview && (state.mode === "solo" || state.previewTwo));
  const duelReady = state.mode === "duel" && hasDecision;
  ui.innerHTML = `
    <main class="shell">
      <header class="topbar">
        <div>
          <h1 class="title">NameBattler<span class="three-d">3D</span></h1>
          <p class="subtitle">${state.mode === "solo" ? "1人用：名前を入力して能力を呼び出します。" : "2人用：2人の名前を入力して能力を呼び出します。"}</p>
        </div>
        ${topActions(`<button data-action="back-mode">モード選択へ</button>`)}
      </header>
      ${duelReady ? `
        <section class="panel duel-ready">
          <h2>2人のキャラクター</h2>
          <div class="duel-preview-grid">
            ${characterPreview(state.preview)}
            ${characterPreview(state.previewTwo)}
          </div>
          <div class="start-row duel-actions">
            <button class="primary battle-start-button" data-action="start">戦いを始める</button>
            <button data-action="edit-names">名前を入れ直す</button>
          </div>
        </section>
      ` : `
        <section class="menu">
          <div class="panel">
            <h2>${state.mode === "solo" ? "1人用の名前入力" : "2人用の名前入力"}</h2>
            <div class="form-grid">
              <label class="field">
                <span>${state.mode === "solo" ? "あなたの名前" : "プレイヤー1の名前"}</span>
                <input id="name-one" value="${escapeAttr(state.nameOne)}" placeholder="例：太郎">
              </label>
              ${state.mode === "duel" ? `
                <label class="field">
                  <span>プレイヤー2の名前</span>
                  <input id="name-two" value="${escapeAttr(state.nameTwo)}" placeholder="例：花子">
                </label>
              ` : `
                <label class="field">
                  <span>ステージ選択</span>
                  <select id="stage-select">
                    ${STAGES.map((stage, index) => `<option value="${index}" ${state.selectedStage === index ? "selected" : ""}>第${index + 1}ステージ：${stage.name} / レベル ${stage.level}（${arenaForStage(index).name}）</option>`).join("")}
                  </select>
                </label>
              `}
              <div class="start-row">
                <button class="primary" data-action="decide">決定</button>
              </div>
              <div class="error">${state.error}</div>
              <p class="small-note">名前を決定すると、そのキャラクターが背後の 3D 空間に現れます。戦闘後に表示される記号つきの名前パターンは、1人用でも2人用でもそのまま使えます。</p>
              ${hasDecision ? `
                <div class="battle-start-callout">
                  <button class="battle-start-button" data-action="start">戦いを始める</button>
                </div>
              ` : ""}
            </div>
          </div>
          <aside class="panel preview">
            <h2>呼び出された能力</h2>
            ${state.preview ? characterPreview(state.preview) : `<p class="small-note">名前を入力して「決定」を押すと、職業と能力が表示されます。</p>`}
            ${state.previewTwo ? characterPreview(state.previewTwo) : ""}
          </aside>
        </section>
      `}
      ${helpModal()}
    </main>
  `;
  bindSetup();
}

function bindSetup() {
  bindCommon();
  ui.querySelector("[data-action='back-mode']").addEventListener("click", () => {
    playTone("select");
    state.screen = "mode";
    state.preview = null;
    state.previewTwo = null;
    state.player = null;
    state.second = null;
    state.error = "";
    render();
  });
  ui.querySelectorAll("#name-one, #name-two").forEach((input) => {
    input.addEventListener("input", () => {
      if (input.id === "name-one") state.nameOne = input.value;
      else state.nameTwo = input.value;
      state.preview = null;
      state.previewTwo = null;
      state.player = null;
      state.second = null;
    });
    input.addEventListener("keydown", (event) => {
      if (event.key === "Enter") decideNames();
    });
  });
  const stageSelect = ui.querySelector("#stage-select");
  if (stageSelect) {
    stageSelect.addEventListener("change", () => {
      playTone("select");
      state.selectedStage = Number(stageSelect.value);
    });
  }
  const decide = ui.querySelector("[data-action='decide']");
  if (decide) decide.addEventListener("click", decideNames);
  const start = ui.querySelector("[data-action='start']");
  if (start) start.addEventListener("click", startGame);
  const editNames = ui.querySelector("[data-action='edit-names']");
  if (editNames) {
    editNames.addEventListener("click", () => {
      playTone("select");
      state.preview = null;
      state.previewTwo = null;
      state.player = null;
      state.second = null;
      state.error = "";
      render();
    });
  }
}

function decideNames() {
  ensureAudio();
  playTone("confirm");
  try {
    const one = ui.querySelector("#name-one");
    if (one) state.nameOne = one.value;
    const two = ui.querySelector("#name-two");
    if (two) state.nameTwo = two.value;
    state.preview = createCharacter(state.nameOne);
    state.player = state.preview;
    if (state.mode === "duel") {
      state.previewTwo = createCharacter(state.nameTwo);
      state.second = state.previewTwo;
    } else {
      state.previewTwo = null;
      state.second = null;
    }
    state.error = "";
  } catch (error) {
    state.preview = null;
    state.previewTwo = null;
    state.player = null;
    state.second = null;
    state.error = error.message;
  }
  render();
}

function characterPreview(character) {
  const magic = availableMagic(character);
  const techniques = availableTechniques(character);
  return `
    <div class="preview-card">
      <div class="name-row"><span>${escapeHtml(character.name)}</span><span>レベル ${character.level}</span></div>
      <div class="job">${character.job.name} / ${character.job.role}</div>
      <p class="small-note">${character.job.note}</p>
      ${character.patternUsed ? `<p class="pattern-note">記号つきの名前パターンから呼び出しました。</p>` : ""}
      <div class="stat-grid">
        ${statItem("HP", character.stats.hp)}
        ${statItem("MP", character.stats.mp)}
        ${statItem("TP", character.stats.tp)}
        ${statItem("攻撃力", character.stats.attack)}
        ${statItem("防御力", character.stats.defense)}
        ${statItem("魔力", character.stats.magic)}
        ${statItem("魔法防御", character.stats.magicDefense)}
        ${statItem("技術", character.stats.technique)}
        ${statItem("素早さ", character.stats.speed)}
        ${statItem("運", character.stats.luck)}
      </div>
      <p class="pattern-note">次のレベルまで：${expToNext(character.level) - character.exp} 経験値</p>
      <div class="skill-info">
        <strong>覚えている魔法</strong>
        <span>${magic.length ? magic.map((ability) => `${ability.name}（${ability.type}${resourceText(ability)}）`).join("、") : "なし"}</span>
        <p>${magic.length ? magic.map((ability) => ability.effect).join(" / ") : "この職業またはレベルでは、まだ魔法を使えません。"}</p>
      </div>
      <div class="skill-info">
        <strong>覚えている特技</strong>
        <span>${techniques.length ? techniques.map((ability) => `${ability.name}（${ability.type}${resourceText(ability)}）`).join("、") : "なし"}</span>
        <p>${techniques.length ? techniques.map((ability) => ability.effect).join(" / ") : "この職業またはレベルでは、まだ特技を使えません。"}</p>
      </div>
    </div>
  `;
}

// --- 戦闘開始 ---

function startGame() {
  ensureAudio();
  playTone("confirm");
  try {
    if (!state.preview || (state.mode === "duel" && !state.previewTwo)) {
      decideNames();
      return;
    }
    const one = state.preview;
    if (state.mode === "solo") {
      state.player = one;
      const stageSelect = ui.querySelector("#stage-select");
      state.stageIndex = stageSelect ? Number(stageSelect.value) : state.selectedStage;
      state.selectedStage = state.stageIndex;
      startBattle(cloneForBattle(state.player), cloneForBattle(STAGES[state.stageIndex]));
    } else {
      state.player = one;
      state.second = state.previewTwo;
      startBattle(cloneForBattle(one), cloneForBattle(state.previewTwo));
    }
  } catch (error) {
    state.error = error.message;
    render();
  }
}

function startBattle(player, enemy) {
  ensureAudio();
  state.screen = "battle";
  state.auto = false;
  state.busy = false;
  state.actionMenu = null;
  state.battle = {
    player,
    enemy,
    turn: player.stats.speed + player.stats.luck >= enemy.stats.speed + enemy.stats.luck ? "player" : "enemy",
    log: [],
    ended: false
  };
  const arena = state.mode === "solo" ? arenaForStage(state.stageIndex) : DUEL_ARENA;
  menuScene.deactivate();
  battleScene.mount(canvas, overlay);
  battleScene.start(player, enemy, arena);
  battleScene.setSpeed(state.battleSpeed);
  playTone("encounter");
  logLine(`${player.displayName}が現れた。レベル ${player.level}、${player.job.name}。`, "player");
  logLine(`${enemy.displayName}が立ちはだかった。レベル ${enemy.level}、${enemy.job.name}。`, "enemy");
  render();
  battleScene.setTurn(state.battle.turn);
  if (state.battle.turn === "enemy") {
    battleScene.wait(2.6).then(() => enemyTurn());
  } else {
    battleScene.wait(2.6).then(() => {
      if (state.screen === "battle") renderBattle();
    });
  }
}

// --- 戦闘画面 ---

function renderBattle() {
  // 演出の途中で「最初に戻る」を押されると、戦闘が解けたあとに
  // 遅れて呼ばれることがある。そのときは何も描かない。
  if (state.screen !== "battle" || !state.battle) return;
  if (isAudioOn()) startMusic("battle");
  const battle = state.battle;
  const magic = availableMagic(battle.player);
  const techniques = availableTechniques(battle.player);
  const turnLabel = battleSideLabel(battle.turn);
  ui.innerHTML = `
    <main class="shell battle">
      <div class="battle-top">
        ${fighterPlate(battle.player, "player")}
        <div class="battle-center">
          <div class="battle-badge">${turnLabel}の番</div>
          <div class="battle-badge subtle">${state.auto ? "オート操作中" : "マニュアル操作中"}</div>
          <div class="speed-control" aria-label="戦闘速度">
            ${BATTLE_SPEEDS.map((speed) => `<button class="${state.battleSpeed === speed ? "active" : ""}" data-speed="${speed}">${speed}x</button>`).join("")}
          </div>
          <div class="battle-top-actions">
            ${soundButton()}
            <button class="icon-button" data-action="help" title="遊び方">?</button>
            <button class="icon-button" data-action="back" title="最初に戻る">✕</button>
          </div>
        </div>
        ${fighterPlate(battle.enemy, "enemy")}
      </div>

      <div class="battle-bottom">
        <div class="log-strip">${battle.log.slice(0, 3).map((entry, index) => logEntryMarkup(entry, index)).join("")}</div>
        <div class="command-bar">
          <div class="toggle-row">
            <button class="${!state.auto ? "active" : ""}" data-action="manual">マニュアル</button>
            <button class="${state.auto ? "active" : ""}" data-action="auto">オート</button>
          </div>
          <div class="command-grid">
            <button data-command="attack" ${commandDisabled()}><span class="cmd-icon">⚔</span>通常攻撃</button>
            <button data-menu="magic" ${commandDisabled() || !magic.length ? "disabled" : ""}><span class="cmd-icon">✦</span>魔法<em>${magic.length ? `${magic.length}種類` : "なし"}</em></button>
            <button data-menu="technique" ${commandDisabled() || !techniques.length ? "disabled" : ""}><span class="cmd-icon">✧</span>特技<em>${techniques.length ? `${techniques.length}種類` : "なし"}</em></button>
            <button data-command="defend" ${commandDisabled()}><span class="cmd-icon">🛡</span>防御</button>
            <button data-command="wait" ${commandDisabled()}><span class="cmd-icon">…</span>様子を見る</button>
          </div>
        </div>
      </div>
      ${abilityMenuMarkup()}
      ${helpModal()}
    </main>
  `;
  bindBattle();
  if (battle.log[0]?.flash) battle.log[0].flash = false;
  if (state.auto && !state.busy && !battle.ended) scheduleAuto();
}

function battleSideLabel(side) {
  if (state.mode === "duel") return side === "player" ? "1P" : "2P";
  return side === "player" ? "あなた" : "敵";
}

function fighterPlate(character, side) {
  const hpRate = Math.max(0, character.currentHp / character.stats.hp) * 100;
  const mpRate = Math.max(0, character.currentMp / character.stats.mp) * 100;
  const tpRate = Math.max(0, character.currentTp / character.stats.tp) * 100;
  const low = hpRate <= 25;
  return `
    <div class="fighter-plate ${side} ${low ? "danger" : ""}">
      <div class="plate-head">
        <span class="plate-name">${escapeHtml(character.displayName)}</span>
        <span class="plate-level">Lv ${character.level}</span>
      </div>
      <div class="plate-job">${character.job.name}</div>
      <div class="bar hp"><div class="fill" style="width:${hpRate}%"></div></div>
      <div class="bar-text"><span>HP</span><span>${Math.max(0, character.currentHp)} / ${character.stats.hp}</span></div>
      <div class="bar-row">
        <div class="bar mp"><div class="fill" style="width:${mpRate}%"></div></div>
        <div class="bar tp"><div class="fill" style="width:${tpRate}%"></div></div>
      </div>
      <div class="bar-text small"><span>MP ${Math.max(0, character.currentMp)}</span><span>TP ${Math.max(0, character.currentTp)}</span></div>
      ${effectBadges(character)}
    </div>
  `;
}

function effectBadges(character) {
  const entries = Object.entries(character.effects || {});
  if (!entries.length) return `<div class="effect-badges"></div>`;
  return `<div class="effect-badges">${entries.map(([key, effect]) => `<span class="${effect.amount > 0 ? "up" : "down"}">${STAT_LABELS[key]}${effect.amount > 0 ? "↑" : "↓"}</span>`).join("")}</div>`;
}

function logEntryMarkup(entry, index) {
  const normalized = typeof entry === "string" ? { text: entry, side: "player", flash: false } : entry;
  const classes = [
    index === 0 ? "latest" : "",
    normalized.side === "enemy" ? "side-enemy" : "side-player",
    normalized.flash ? "flash" : ""
  ].filter(Boolean).join(" ");
  return `<p class="${classes}">${escapeHtml(normalized.text)}</p>`;
}

function commandDisabled() {
  const battle = state.battle;
  return state.busy || state.auto || battle.turn !== "player" || battle.ended ? "disabled" : "";
}

function abilityMenuMarkup() {
  if (!state.actionMenu || !state.battle || state.auto || state.battle.turn !== "player") return "";
  const list = state.actionMenu === "magic" ? availableMagic(state.battle.player) : availableTechniques(state.battle.player);
  const title = state.actionMenu === "magic" ? "魔法を選ぶ" : "特技を選ぶ";
  return `
    <div class="ability-popover-backdrop" data-action="close-ability">
      <section class="ability-popover" role="dialog" aria-modal="true" aria-label="${title}">
        <div class="ability-popover-head">
          <h2>${title}</h2>
          <button class="ability-close" data-action="close-ability" aria-label="閉じる">×</button>
        </div>
        <div class="ability-list">
          ${list.map((ability, index) => `
            <button data-ability-type="${state.actionMenu}" data-ability="${index}" ${state.busy || !hasResource(state.battle.player, ability) ? "disabled" : ""}>
              <span class="ability-name">${ability.name}</span>
              <span class="ability-meta">${ability.type}${resourceText(ability)}</span>
              <small>${ability.effect}</small>
            </button>
          `).join("")}
        </div>
      </section>
    </div>
  `;
}

function bindBattle() {
  bindCommon();
  ui.querySelector("[data-action='back']").addEventListener("click", () => {
    playTone("select");
    leaveBattle();
    state.screen = "title";
    state.battle = null;
    state.result = null;
    render();
  });
  ui.querySelector("[data-action='manual']").addEventListener("click", () => {
    state.auto = false;
    renderBattle();
  });
  ui.querySelector("[data-action='auto']").addEventListener("click", () => {
    state.auto = true;
    renderBattle();
  });
  ui.querySelectorAll("[data-speed]").forEach((button) => {
    button.addEventListener("click", () => {
      state.battleSpeed = Number(button.dataset.speed);
      battleScene.setSpeed(state.battleSpeed);
      renderBattle();
    });
  });
  ui.querySelectorAll("[data-command]").forEach((button) => {
    button.addEventListener("click", () => playerAction(button.dataset.command));
  });
  ui.querySelectorAll("[data-menu]").forEach((button) => {
    button.addEventListener("click", () => {
      playTone("select");
      state.actionMenu = state.actionMenu === button.dataset.menu ? null : button.dataset.menu;
      renderBattle();
    });
  });
  ui.querySelectorAll("[data-ability]").forEach((button) => {
    button.addEventListener("click", () => {
      const list = button.dataset.abilityType === "magic"
        ? availableMagic(state.battle.player)
        : availableTechniques(state.battle.player);
      playerAction({ ability: list[Number(button.dataset.ability)] });
    });
  });
  ui.querySelectorAll("[data-action='close-ability']").forEach((button) => {
    button.addEventListener("click", (event) => {
      if (event.target !== button && !button.classList.contains("ability-close")) return;
      state.actionMenu = null;
      renderBattle();
    });
  });
}

function leaveBattle() {
  battleScene.destroy();
  menuScene.activate();
  state.busy = false;
  state.actionMenu = null;
  state.auto = false;
}

// --- 戦闘の進行 ---

function logLine(text, side = state.battle?.turn || "player") {
  if (!state.battle) return;
  state.battle.log.unshift({ text, side, flash: true });
  state.battle.log = state.battle.log.slice(0, 12);
}

/** 戦闘がまだ生きているか。演出は非同期なので、要所で確認する。 */
function battleAlive() {
  return state.screen === "battle" && Boolean(state.battle);
}

function scheduleAuto() {
  battleScene.wait(0.55).then(() => {
    if (state.screen !== "battle" || !state.auto || state.busy || state.battle.ended) return;
    if (state.battle.turn === "player") {
      playerAction(pickAction(state.battle.player, state.battle.enemy));
    } else {
      enemyTurn();
    }
  });
}

function runAction(actor, target, command, done) {
  performAction(actor, target, command, done).catch((error) => {
    // 演出が途中で壊れても、操作不能のまま固まらないようにする。
    console.error(error);
    state.busy = false;
    renderBattle();
  });
}

function playerAction(command) {
  if (!battleAlive() || state.busy || state.battle.turn !== "player" || state.battle.ended) return;
  runAction(state.battle.player, state.battle.enemy, command, () => {
    if (!battleAlive()) return;
    if (!checkEnd()) {
      state.battle.turn = "enemy";
      battleScene.setTurn("enemy");
      renderBattle();
      battleScene.wait(0.55).then(enemyTurn);
    }
  });
}

function enemyTurn() {
  if (!battleAlive() || state.busy || state.battle.ended) return;
  const command = pickAction(state.battle.enemy, state.battle.player);
  runAction(state.battle.enemy, state.battle.player, command, () => {
    if (!battleAlive()) return;
    if (!checkEnd()) {
      state.battle.turn = "player";
      battleScene.setTurn("player");
      renderBattle();
    }
  });
}

async function performAction(actor, target, command, done) {
  state.busy = true;
  state.actionMenu = null;
  actor.defending = false;
  const side = actor === state.battle.player ? "player" : "enemy";
  const targetSide = side === "player" ? "enemy" : "player";
  const action = command?.ability ? "ability" : command === "wait" ? "defend" : command;

  if (action === "defend") {
    actor.defending = true;
    logLine(`${actor.displayName}は身構えた。`);
    renderBattle();
    await battleScene.playAction({ side, kind: "defend" });
    finishAction(done);
    return;
  }

  if (action === "ability" && hasResource(actor, command.ability)) {
    const ability = command.ability;
    if (ability.kind === "technique") actor.currentTp -= ability.cost;
    else actor.currentMp -= ability.cost;
    renderBattle();

    if (ability.kind === "heal") {
      actor.healUses += 1;
      const baseHeal = (actor.stats.magic * 0.62 + actor.stats.magicDefense * 0.28 + actor.stats.luck * 0.16 + actor.level) * ability.power;
      const fatigue = Math.pow(0.68, actor.healUses - 1);
      const cap = actor.stats.hp * 0.28;
      const amount = Math.max(8, Math.round(Math.min(baseHeal * fatigue, cap)));
      await battleScene.playAction({
        side, kind: "heal", ability, element: elementOf(ability, "holy"), healAmount: amount,
        onImpact: () => {
          actor.currentHp = Math.min(actor.stats.hp, actor.currentHp + amount);
          logLine(`${actor.displayName}の${ability.name}。聖なる光が傷を包み、HPが${amount}回復した。`, side);
          renderBattle();
        }
      });
      finishAction(done);
      return;
    }

    if (ability.kind === "buff") {
      await battleScene.playAction({
        side, kind: "buff", ability, element: elementOf(ability, "barrier"),
        statLabel: STAT_LABELS[ability.stat],
        onImpact: () => {
          applyStatEffect(actor, ability);
          logLine(`${actor.displayName}の${ability.name}。${STAT_LABELS[ability.stat]}がしばらく上がった。`, side);
          battleScene.syncEffects(side, actor.effects);
          renderBattle();
        }
      });
      finishAction(done);
      return;
    }

    if (ability.kind === "debuff") {
      await battleScene.playAction({
        side, kind: "debuff", ability, element: elementOf(ability, "curse"),
        statLabel: STAT_LABELS[ability.stat],
        onImpact: () => {
          applyStatEffect(target, ability);
          logLine(`${actor.displayName}の${ability.name}。${target.displayName}の${STAT_LABELS[ability.stat]}がしばらく下がった。`, side);
          battleScene.syncEffects(targetSide, target.effects);
          renderBattle();
        }
      });
      finishAction(done);
      return;
    }

    const result = calcDamage(actor, target, ability.kind, ability);
    const fatal = !result.missed && target.currentHp - result.damage <= 0;
    await battleScene.playAction({
      side,
      kind: ability.kind === "magic" ? "magic" : "technique",
      ability,
      element: elementOf(ability, ability.kind === "magic" ? "arcane" : "physical"),
      result,
      fatal,
      onImpact: () => {
        if (result.missed) {
          logLine(`${actor.displayName}の${ability.name}。しかし${target.displayName}はかわした。`, side);
        } else {
          target.currentHp -= result.damage;
          logLine(`${actor.displayName}の${ability.name}。${result.critical ? "会心の一撃。 " : ""}${target.displayName}に${result.damage}のダメージ。`, side);
        }
        renderBattle();
      }
    });
    finishAction(done);
    return;
  }

  if (action === "ability") {
    const resource = command.ability.kind === "technique" ? "TP" : "MP";
    logLine(`${actor.displayName}は力を解き放とうとしたが、${resource}が足りない。`);
    renderBattle();
    await battleScene.playAction({ side, kind: "fail" });
    finishAction(done);
    return;
  }

  const result = calcDamage(actor, target, "attack");
  const fatal = !result.missed && target.currentHp - result.damage <= 0;
  await battleScene.playAction({
    side, kind: "attack", ability: null, element: "physical", result, fatal,
    onImpact: () => {
      if (result.missed) {
        logLine(`${actor.displayName}の通常攻撃。しかし${target.displayName}は身をひるがえしてかわした。`, side);
      } else {
        target.currentHp -= result.damage;
        logLine(`${actor.displayName}の通常攻撃。${result.critical ? "会心の一撃。 " : "刃が走り、"}${target.displayName}に${result.damage}のダメージ。`, side);
      }
      renderBattle();
    }
  });
  finishAction(done);
}

function finishAction(done) {
  const battle = state.battle;
  if (battle) {
    const actor = battle.turn === "player" ? battle.player : battle.enemy;
    tickEffects(actor);
    battleScene.syncEffects(battle.turn, actor.effects);
  }
  state.busy = false;
  if (!battleAlive()) return;
  done();
}

function checkEnd() {
  const battle = state.battle;
  if (!battle) return true;
  if (battle.player.currentHp > 0 && battle.enemy.currentHp > 0) return false;
  battle.ended = true;
  state.auto = false;
  const playerWon = battle.enemy.currentHp <= 0;
  playTone(playerWon ? "win" : "down");
  renderBattle();
  battleScene.playFinish(playerWon ? "player" : "enemy").then(() => finishBattle(playerWon));
  return true;
}

function finishBattle(playerWon) {
  const battle = state.battle;
  if (!battle || state.screen !== "battle") return;
  if (state.mode === "solo") {
    if (playerWon) {
      const outcome = awardExp(state.player, battle.enemy, state.stageIndex);
      const gold = battle.enemy.goldReward || Math.round(70 + battle.enemy.level * 6);
      state.player.gold = (state.player.gold || 0) + gold;
      const clearedFinal = state.stageIndex >= STAGES.length - 1;
      state.result = {
        won: true,
        title: clearedFinal ? "全ステージ制覇" : "勝利",
        levelUp: outcome.levels > 0 ? outcome : null,
        gold,
        lines: [
          `${battle.enemy.displayName}を倒した。`,
          `獲得経験値：${outcome.gained}`,
          `獲得したお金：${gold}`,
          `次のレベルまで：${expToNext(state.player.level) - state.player.exp} 経験値`,
          `この強さの${state.player.name}は、下の名前パターンで呼び出せます。`
        ],
        code: makeNamePattern(state.player),
        next: clearedFinal ? "menu" : "next"
      };
      if (!clearedFinal) state.stageIndex += 1;
    } else {
      const gold = Math.max(18, Math.round((battle.enemy.goldReward || 60) * 0.28));
      state.player.gold = (state.player.gold || 0) + gold;
      fullHeal(state.player);
      state.result = {
        won: false,
        title: "敗北",
        levelUp: null,
        gold,
        lines: [
          `${battle.enemy.displayName}に倒された。`,
          `獲得したお金：${gold}`,
          `次のレベルまで：${expToNext(state.player.level) - state.player.exp} 経験値`,
          "傷は癒えた。今の強さは、元の名前に記号を足した名前パターンで残せる。"
        ],
        code: makeNamePattern(state.player),
        next: "retry"
      };
    }
  } else {
    state.result = {
      won: playerWon,
      title: playerWon ? `${battle.player.displayName}の勝利` : `${battle.enemy.displayName}の勝利`,
      levelUp: null,
      lines: ["名前に宿る運命が決着を告げた。"],
      code: null,
      next: "duelRetry"
    };
  }
  leaveBattle();
  state.screen = "result";
  render();
  showResultFlash();
}

// --- 結果・ショップ ---

function renderResult() {
  const result = state.result;
  ui.innerHTML = `
    <main class="shell">
      <header class="topbar">
        <div>
          <h1 class="title">NameBattler<span class="three-d">3D</span></h1>
          <p class="subtitle">${result.title}</p>
        </div>
        ${topActions()}
      </header>
      <section class="panel result">
        <h2 class="${result.won ? "win" : "lose"}">${result.title}</h2>
        ${result.levelUp ? levelUpMarkup(result.levelUp) : ""}
        ${result.lines.map((line) => `<p>${escapeHtml(line)}</p>`).join("")}
        ${result.code ? codeBoxMarkup(result.code) : ""}
        <div class="start-row">
          ${result.next === "next" ? `<button class="primary" data-action="next">次のステージへ</button>` : ""}
          ${result.next === "retry" ? `<button class="primary" data-action="retry">再戦する</button>` : ""}
          ${result.next === "duelRetry" ? `<button class="primary" data-action="duel-retry">再戦する</button>` : ""}
          ${state.mode === "solo" && state.player ? `<button data-action="shop">ショップへ</button>` : ""}
          <button data-action="menu">タイトルへ戻る</button>
        </div>
      </section>
      ${helpModal()}
    </main>
  `;
  bindCommon();
  bindResultNavigation();
  const duelRetry = ui.querySelector("[data-action='duel-retry']");
  if (duelRetry) {
    duelRetry.addEventListener("click", () => {
      playTone("confirm");
      startBattle(cloneForBattle(state.player), cloneForBattle(state.second));
    });
  }
  const shop = ui.querySelector("[data-action='shop']");
  if (shop) {
    shop.addEventListener("click", () => {
      playTone("select");
      state.screen = "shop";
      render();
    });
  }
  bindCopy();
}

function codeBoxMarkup(code) {
  return `
    <div class="code-block">
      <div class="small-note">この強さになる名前パターン</div>
      <div class="code-box">${escapeHtml(code)}</div>
      <button data-action="copy-code">コピー</button>
    </div>
  `;
}

function bindCopy() {
  const copy = ui.querySelector("[data-action='copy-code']");
  if (!copy) return;
  copy.addEventListener("click", async () => {
    await copyText(state.result.code);
    playTone("confirm");
    copy.textContent = "コピー済み";
    setTimeout(() => { copy.textContent = "コピー"; }, 1200);
  });
}

function seedPrice(item) {
  const level = clamp(state.player?.level || 1, 1, 999);
  const levelMultiplier = 1 + (level - 1) * 0.035 + Math.floor((level - 1) / 10) * 0.08;
  return Math.round(item.price * levelMultiplier);
}

function seedShopMarkup() {
  return `
    <div class="seed-shop">
      <div class="seed-shop-head">
        <div>
          <strong>能力の種屋</strong>
          <span>今のお金：${state.player.gold || 0}</span>
        </div>
        <p>個体差で低めに出た名前でも、戦闘後のお金で能力を底上げできます。</p>
      </div>
      ${state.result.shopMessage ? `<p class="shop-message">${escapeHtml(state.result.shopMessage)}</p>` : ""}
      <div class="seed-grid">
        ${SEED_SHOP.map((item) => `
          <button data-seed="${item.key}" ${(state.player.gold || 0) < seedPrice(item) ? "disabled" : ""}>
            <strong>${item.name}</strong>
            <span>${item.description}</span>
            <em>${seedPrice(item)} G</em>
          </button>
        `).join("")}
      </div>
    </div>
  `;
}

function renderShop() {
  ui.innerHTML = `
    <main class="shell">
      <header class="topbar">
        <div>
          <h1 class="title">NameBattler<span class="three-d">3D</span></h1>
          <p class="subtitle">能力の種屋</p>
        </div>
        ${topActions()}
      </header>
      <section class="panel result shop-screen">
        <h2>ショップ</h2>
        ${state.player ? characterPreview(state.player) : ""}
        ${seedShopMarkup()}
        ${state.result?.code ? codeBoxMarkup(state.result.code) : ""}
        <div class="start-row">
          ${state.result?.next === "next" ? `<button class="primary" data-action="next">次のステージへ</button>` : ""}
          ${state.result?.next === "retry" ? `<button class="primary" data-action="retry">再戦する</button>` : ""}
          <button data-action="back-result">結果へ戻る</button>
          <button data-action="menu">タイトルへ戻る</button>
        </div>
      </section>
      ${helpModal()}
    </main>
  `;
  bindCommon();
  bindResultNavigation();
  ui.querySelector("[data-action='back-result']").addEventListener("click", () => {
    playTone("select");
    state.screen = "result";
    render();
  });
  ui.querySelectorAll("[data-seed]").forEach((button) => {
    button.addEventListener("click", () => buySeed(button.dataset.seed));
  });
  bindCopy();
}

function bindResultNavigation() {
  const menu = ui.querySelector("[data-action='menu']");
  if (menu) {
    menu.addEventListener("click", () => {
      playTone("confirm");
      state.screen = "title";
      state.result = null;
      state.battle = null;
      render();
    });
  }
  const next = ui.querySelector("[data-action='next']");
  if (next) {
    next.addEventListener("click", () => {
      playTone("confirm");
      startBattle(cloneForBattle(state.player), cloneForBattle(STAGES[state.stageIndex]));
    });
  }
  const retry = ui.querySelector("[data-action='retry']");
  if (retry) {
    retry.addEventListener("click", () => {
      playTone("confirm");
      startBattle(cloneForBattle(state.player), cloneForBattle(STAGES[state.stageIndex]));
    });
  }
}

function buySeed(key) {
  const item = SEED_SHOP.find((seed) => seed.key === key);
  if (!item || !state.player) return;
  const price = seedPrice(item);
  if ((state.player.gold || 0) < price) {
    state.result.shopMessage = "お金が足りません。";
    playTone("miss");
    render();
    return;
  }
  state.player.gold -= price;
  state.player.seedBoosts ||= {};
  state.player.seedBoosts[item.key] = (state.player.seedBoosts[item.key] || 0) + item.gain;
  state.player.stats[item.key] += item.gain;
  fullHeal(state.player);
  state.result.code = makeNamePattern(state.player);
  state.result.shopMessage = `${item.name}を使った。${STAT_LABELS[item.key]}が${item.gain}上がった。`;
  playTone("shop");
  render();
}

function levelUpMarkup(levelUp) {
  const magic = levelUp.learned.filter((ability) => ability.kind === "magic" || ability.kind === "heal" || ability.kind === "buff");
  const techniques = levelUp.learned.filter((ability) => ability.kind === "technique");
  return `
    <div class="level-up-card">
      <div class="level-up-aura"></div>
      <div class="level-up-label">レベルアップ</div>
      <div class="level-up-main">+${levelUp.levels}</div>
      <div class="level-up-sub">レベル ${levelUp.beforeLevel} → ${levelUp.afterLevel}</div>
      <div class="level-up-details">
        <div class="level-stat-list">
          ${Object.entries(STAT_LABELS).map(([key, label]) => levelStatRow(label, levelUp.beforeStats[key], levelUp.afterStats[key])).join("")}
        </div>
        <div class="learned-list">
          <strong>新しく覚えた魔法</strong>
          <span>${magic.length ? magic.map((ability) => `${ability.name}（${ability.type}）`).join("、") : "なし"}</span>
          <strong>新しく覚えた特技</strong>
          <span>${techniques.length ? techniques.map((ability) => `${ability.name}（${ability.type}）`).join("、") : "なし"}</span>
        </div>
      </div>
    </div>
  `;
}

function levelStatRow(label, before, after) {
  const diff = after - before;
  return `
    <div class="level-stat-row">
      <span>${label}</span>
      <strong>${before} → ${after}</strong>
      <em>+${diff}</em>
    </div>
  `;
}

function showResultFlash() {
  requestAnimationFrame(() => {
    const flash = document.createElement("div");
    flash.className = "level-flash";
    document.body.appendChild(flash);
    setTimeout(() => flash.remove(), 1000);
  });
}

// --- 共通 ---

function helpModal() {
  return `
    <div class="modal-backdrop" id="help-modal" hidden>
      <section class="help-modal" role="dialog" aria-modal="true" aria-labelledby="help-title">
        <div class="modal-head">
          <h2 id="help-title">遊び方</h2>
          <button class="icon-button" data-action="close-help" aria-label="閉じる" title="閉じる">×</button>
        </div>
        <div class="help-content">
          <h3>名前でキャラクターを作る</h3>
          <p>名前を入力すると、職業、レベル、HP、MP、攻撃力、防御力、魔力、魔法防御、技術、素早さ、運が決まります。同じ名前なら、いつでも同じ能力になります。3D の見た目も名前から決まるので、同じ職業でも名前が違えば色や雰囲気が変わります。</p>
          <h3>1人用</h3>
          <p>固定された敵を順番に倒してステージを進めます。開始前にステージを選べます。ステージ帯によって戦場が草原・古城・溶岩・氷原・虚空と変わります。敵の強さはあなたのレベルに合わせて変わらないので、強い名前や成長した名前パターンが攻略の鍵になります。</p>
          <h3>2人用</h3>
          <p>プレイヤー1とプレイヤー2の名前を入れると、それぞれの名前から生まれたキャラクター同士で戦います。</p>
          <h3>戦闘操作</h3>
          <p>マニュアル操作では、通常攻撃、魔法、特技、防御、様子を見るを選べます。回復魔法は強力ですが消費MPが大きく、同じ戦闘で使うほど回復量が落ちます。特技はTPを消費します。オート操作に切り替えると、自動で行動を選びます。戦闘中は0.75倍速、1倍速、1.5倍速、2倍速を切り替えられます。倍速は演出の速さにもそのまま効きます。</p>
          <h3>3D の演出</h3>
          <p>近接攻撃では相手のところまで走り込んで斬りつけ、カメラがその瞬間に寄ります。魔法は詠唱中に足元へ魔法陣が広がり、属性ごとに火球・雷・星光・闇の触手などに変わります。会心の一撃ではスローモーションになります。</p>
          <h3>画質</h3>
          <p>右上の「画質」ボタンで、最高・高・中・軽量を切り替えられます。動きが重いときは下げてください。設定はブラウザに保存され、次回もそのまま使われます。</p>
          <h3>スキルの種類</h3>
          <p>魔法は魔力と魔法防御、特技は技術と攻撃力が重要です。職業とレベルによって覚える魔法・特技が変わり、低レベルでは使えないものもあります。</p>
          <h3>職業の違い</h3>
          <p>戦士や武闘家は特技型、魔法使いや賢者は魔法型、暗黒騎士は物理と魔法の混合型です。魔法職は通常攻撃が弱い代わりに、低レベルからMPなしの基礎魔法を使えます。</p>
          <h3>名前パターン</h3>
          <p>1人用の戦闘後に、元の名前の後ろへ短い記号を足した名前パターンが表示されます。そのまま名前欄に入れると、そのレベルの強さとして1人用でも2人用でも使えます。元の NameBattler と同じ形式です。</p>
          <h3>お金と能力の種</h3>
          <p>戦闘後には勝っても負けてもお金が手に入ります。結果画面の能力の種屋で、各能力を少しずつ伸ばせます。種で伸ばした能力も、記号つきの名前パターンに含まれます。</p>
        </div>
      </section>
    </div>
  `;
}

function bindCommon() {
  const sound = ui.querySelector("[data-action='sound']");
  if (sound) sound.addEventListener("click", () => { toggleAudio(); render(); });
  const gfx = ui.querySelector("[data-action='gfx']");
  if (gfx) gfx.addEventListener("click", openQualityPicker);
  const help = ui.querySelector("[data-action='help']");
  const modal = ui.querySelector("#help-modal");
  if (help && modal) {
    help.addEventListener("click", () => {
      playTone("select");
      modal.hidden = false;
      modal.querySelector("[data-action='close-help']").focus();
    });
    modal.addEventListener("click", (event) => {
      if (event.target === modal || event.target.closest("[data-action='close-help']")) {
        playTone("select");
        modal.hidden = true;
      }
    });
  }
}

const QUALITY_ORDER = ["ultra", "high", "medium", "low"];
const QUALITY_NAMES = { ultra: "最高", high: "高", medium: "中", low: "軽量" };

function openQualityPicker() {
  playTone("select");
  const current = engine.quality;
  const index = QUALITY_ORDER.indexOf(current);
  const next = QUALITY_ORDER[(index + 1) % QUALITY_ORDER.length];
  const ok = window.confirm(
    `画質を「${QUALITY_NAMES[current]}」から「${QUALITY_NAMES[next]}」に変えます。\n` +
    `切り替えにはページの再読み込みが必要です。今すぐ読み込み直しますか？`
  );
  if (!ok) return;
  try { localStorage.setItem(GFX_PREFS_KEY, next); } catch {}
  window.location.reload();
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return;
    } catch {}
  }
  const input = document.createElement("textarea");
  input.value = text;
  input.style.position = "fixed";
  input.style.opacity = "0";
  document.body.appendChild(input);
  input.select();
  document.execCommand("copy");
  input.remove();
}

// --- 起動 ---

function boot() {
  initAudio({
    modeResolver: () => (state.screen === "battle" ? "battle" : "menu"),
    onChange: () => render()
  });
  engine.mount(canvas);
  menuScene.activate();
  render();
  document.body.classList.add("ready");
  const loading = document.querySelector("#loading");
  if (loading) {
    loading.classList.add("done");
    setTimeout(() => loading.remove(), 700);
  }
}

boot();

// デバッグ用に少しだけ外へ出しておく
window.NameBattler3D = { state, engine, battleScene, menuScene, JOBS };
