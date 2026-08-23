// NameBattler 3D — ゲームルール
// 元の NameBattler と同一の計算式。名前パターンの互換性を保つため定数は変更しない。

import {
  SYMBOLS, JOBS, MAGIC_BOOK, TECHNIQUE_BOOK, SEED_SHOP,
  STAGE_LEVELS, STAGE_NAMES, STAGE_JOBS
} from "./data.js";

export function hashText(text) {
  let h = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function unitHash(text, salt) {
  return hashText(`${salt}::${text}`) / 4294967296;
}

export function rng(seed) {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function normalizeName(value) {
  return value.trim().replace(/\s+/g, " ");
}

export function readNamePattern(input) {
  const text = normalizeName(input);
  if (text.length < 5) return { ok: false, name: text };
  const longTail = Array.from(text.slice(-14));
  if (longTail.length === 14 && longTail.every((char) => SYMBOLS.includes(char))) {
    const name = text.slice(0, -14);
    const values = longTail.map((char) => SYMBOLS.indexOf(char));
    const level = (values[0] << 8) + (values[1] << 4) + values[2];
    const counts = values.slice(3, 13);
    const check = hashText(`${name}:名前パターン:${level}:${counts.join(",")}`) & 15;
    if (name && level >= 1 && level <= 999 && check === values[13]) {
      const seedBoosts = {};
      SEED_SHOP.forEach((item, index) => {
        if (counts[index]) seedBoosts[item.key] = counts[index] * item.gain;
      });
      return { ok: true, name, level, seedBoosts };
    }
  }
  const tail = Array.from(text.slice(-4));
  if (tail.length !== 4 || tail.some((char) => !SYMBOLS.includes(char))) {
    return { ok: false, name: text };
  }
  const name = text.slice(0, -4);
  const values = tail.map((char) => SYMBOLS.indexOf(char));
  const level = (values[0] << 8) + (values[1] << 4) + values[2];
  const check = hashText(`${name}:名前パターン:${level}`) & 15;
  if (name && level >= 1 && level <= 999 && check === values[3]) {
    return { ok: true, name, level };
  }
  return { ok: false, name: text };
}

export function makeNamePattern(character) {
  const level = clamp(character.level, 1, 999);
  const values = [(level >> 8) & 15, (level >> 4) & 15, level & 15];
  const hasBoosts = SEED_SHOP.some((item) => character.seedBoosts?.[item.key]);
  if (hasBoosts) {
    const counts = SEED_SHOP.map((item) => clamp(Math.round((character.seedBoosts?.[item.key] || 0) / item.gain), 0, 15));
    values.push(...counts);
    values.push(hashText(`${character.name}:名前パターン:${level}:${counts.join(",")}`) & 15);
    return `${character.name}${values.map((value) => SYMBOLS[value]).join("")}`;
  }
  values.push(hashText(`${character.name}:名前パターン:${level}`) & 15);
  return `${character.name}${values.map((value) => SYMBOLS[value]).join("")}`;
}

export function rareLevelFromName(name) {
  const baseRoll = unitHash(name, "NameBattler-level-v3");
  const omenRoll = unitHash(name, "NameBattler-level-omen-v3");
  const common = Math.pow(baseRoll, 1.55);
  const base = Math.round(1 + common * 56);
  if (omenRoll > 0.9994) return clamp(base + 43, 1, 99);
  if (omenRoll > 0.997) return clamp(base + 25, 1, 99);
  if (omenRoll > 0.986) return clamp(base + 12, 1, 99);
  if (omenRoll < 0.035) return clamp(base - 6, 1, 99);
  return clamp(base, 1, 99);
}

const FOCUS_LIST = ["hp", "mp", "tp", "attack", "defense", "magic", "magicDefense", "technique", "speed", "luck"];

export function createCharacter(inputName, options = {}) {
  const pattern = readNamePattern(inputName);
  const baseName = pattern.ok ? pattern.name : normalizeName(inputName);
  if (!baseName) throw new Error("名前を入力してください。");

  const seed = hashText(baseName);
  const job = JOBS[Math.floor(unitHash(baseName, "NameBattler-job-v3") * JOBS.length)];
  const generatedLevel = rareLevelFromName(baseName);
  const initialLevel = options.level || pattern.level || generatedLevel;
  const hue = Math.floor(unitHash(baseName, "NameBattler-tint-v3") * 360);
  const darkHue = Math.floor(unitHash(baseName, "NameBattler-dark-v3") * 360);
  const auraHue = Math.floor(unitHash(baseName, "NameBattler-aura-v3") * 360);
  const nature = 0.78 + Math.pow(unitHash(baseName, "NameBattler-nature-v3"), 2.2) * 0.82;
  const spikeRoll = unitHash(baseName, "NameBattler-spike-v3");
  const spike = spikeRoll > 0.94 ? 1.65 : spikeRoll < 0.05 ? 0.58 : 1;
  const focus = FOCUS_LIST[Math.floor(unitHash(baseName, "NameBattler-focus-v3") * FOCUS_LIST.length)];
  const character = {
    id: `${baseName}-${seed}`,
    name: baseName,
    displayName: baseName,
    job,
    level: initialLevel,
    exp: 0,
    seed,
    hue,
    darkHue,
    auraHue,
    tint: `hsl(${hue} 76% 58%)`,
    dark: `hsl(${darkHue} 54% 28%)`,
    aura: `hsla(${auraHue} 92% 66% / 0.72)`,
    baseNature: nature,
    focus,
    spike
  };
  character.stats = buildStats(character, spike);
  character.gold = options.gold || 0;
  character.seedBoosts = options.seedBoosts || pattern.seedBoosts || {};
  applySeedBoosts(character);

  character.patternUsed = pattern.ok;
  character.currentHp = character.stats.hp;
  character.currentMp = character.stats.mp;
  character.currentTp = character.stats.tp;
  return character;
}

export function buildStats(character, spike) {
  const j = character.job;
  const level = character.level;
  const base = {
    hp: (42 + level * 8.3) * j.hp,
    mp: (14 + level * 3.7) * j.mp,
    tp: (12 + level * 3.0) * j.tp,
    attack: (9 + level * 2.45) * j.attack,
    defense: (8 + level * 2.18) * j.defense,
    magic: (8 + level * 2.35) * j.magic,
    magicDefense: (7 + level * 2.1) * j.magicDefense,
    technique: (7 + level * 2.25) * j.technique,
    speed: (7 + level * 2.05) * j.speed,
    luck: (5 + level * 1.8) * j.luck
  };
  const keys = Object.keys(base);
  const raw = {};
  keys.forEach((key) => {
    const bias = 0.94 + unitHash(character.id, `stat-${key}`) * 0.12;
    const focusBoost = character.focus === key ? 1.08 : 1;
    raw[key] = base[key] * bias * focusBoost;
  });
  const baseTotal = keys.reduce((sum, key) => sum + base[key], 0);
  const rawTotal = keys.reduce((sum, key) => sum + raw[key], 0);
  const scale = baseTotal / rawTotal;
  return keys.reduce((stats, key) => {
    stats[key] = Math.max(1, Math.round(raw[key] * scale));
    return stats;
  }, {});
}

export function applySeedBoosts(character) {
  if (!character.seedBoosts) character.seedBoosts = {};
  Object.entries(character.seedBoosts).forEach(([key, value]) => {
    if (character.stats[key]) character.stats[key] += value;
  });
}

export function makeEnemy(name, jobName, level, power) {
  const job = JOBS.find((item) => item.name === jobName) || JOBS[0];
  const seed = hashText(`${name}:${level}`);
  const random = rng(seed);
  const hue = Math.floor(random() * 360);
  const darkHue = Math.floor(random() * 360);
  const auraHue = Math.floor(random() * 360);
  const enemy = {
    id: `enemy-${seed}`,
    name,
    displayName: name,
    job,
    level,
    exp: 0,
    seed,
    hue,
    darkHue,
    auraHue,
    tint: `hsl(${hue} 76% 56%)`,
    dark: `hsl(${darkHue} 54% 25%)`,
    aura: `hsla(${auraHue} 92% 62% / 0.72)`,
    baseNature: 1,
    focus: FOCUS_LIST[Math.floor(unitHash(name, `enemy-focus-${level}`) * FOCUS_LIST.length)],
    goldReward: power
  };
  enemy.stats = buildStats(enemy, 1);
  enemy.currentHp = enemy.stats.hp;
  enemy.currentMp = enemy.stats.mp;
  enemy.currentTp = enemy.stats.tp;
  return enemy;
}

export const STAGES = STAGE_LEVELS.map((level, index) => makeEnemy(
  STAGE_NAMES[index],
  STAGE_JOBS[index % STAGE_JOBS.length],
  level,
  Math.round(62 + index * 4.8 + level * 0.72)
));

export function cloneForBattle(character) {
  return {
    ...character,
    job: { ...character.job },
    stats: { ...character.stats },
    gold: character.gold || 0,
    seedBoosts: { ...(character.seedBoosts || {}) },
    currentHp: character.stats.hp,
    currentMp: character.stats.mp,
    currentTp: character.stats.tp,
    defending: false,
    effects: {},
    healUses: 0
  };
}

export function availableMagic(character) {
  const learned = MAGIC_BOOK.filter((ability) => character.level >= ability.minLevel && ability.jobs.includes(character.job.name));
  if (!learned.length && character.stats.magic > character.stats.attack * 1.05) {
    return [MAGIC_BOOK[0]];
  }
  return learned;
}

export function availableTechniques(character) {
  return TECHNIQUE_BOOK.filter((ability) => character.level >= ability.minLevel && ability.jobs.includes(character.job.name));
}

export function learnedAbilitiesAtLevel(character, level) {
  const jobName = character.job.name;
  return [...MAGIC_BOOK, ...TECHNIQUE_BOOK]
    .filter((ability) => ability.minLevel === level && ability.jobs.includes(jobName))
    .map((ability) => ({ name: ability.name, type: ability.type, kind: ability.kind }));
}

export function fullHeal(character) {
  character.currentHp = character.stats.hp;
  character.currentMp = character.stats.mp;
  character.currentTp = character.stats.tp;
}

export function expToNext(level) {
  return Math.round(90 + level * 42 + level * level * 2.6);
}

export function awardExp(player, enemy, stageIndex) {
  const enemyPower = enemy.stats.hp + enemy.stats.attack * 8 + enemy.stats.magic * 7 + enemy.stats.technique * 6 + enemy.stats.defense * 5 + enemy.stats.magicDefense * 4;
  const before = player.level;
  const levelGap = Math.max(0, enemy.level - before);
  const levelDown = Math.max(0, before - enemy.level);
  const uphillBonus = levelGap * 95 + levelGap * levelGap * 10;
  const stageBonus = stageIndex * 52;
  const repeatPenalty = Math.max(0.18, 1 - levelDown * 0.075);
  const rawGained = Math.round((150 + enemy.level * 55 + enemyPower / 4.2 + stageBonus + uphillBonus) * repeatPenalty);
  const capRate = before < 8 ? 0.92 : before < 20 ? 0.68 : before < 40 ? 0.48 : before < 70 ? 0.34 : 0.24;
  const gained = Math.max(24, Math.round(Math.min(rawGained, expToNext(before) * capRate)));
  const learned = [];
  const beforeStats = { ...player.stats };
  player.exp += gained;
  while (player.level < 999 && player.exp >= expToNext(player.level)) {
    player.exp -= expToNext(player.level);
    player.level += 1;
    learned.push(...learnedAbilitiesAtLevel(player, player.level));
    player.stats = buildStats(player, player.spike || 1);
    applySeedBoosts(player);
  }
  fullHeal(player);
  return { gained, levels: player.level - before, beforeLevel: before, afterLevel: player.level, beforeStats, afterStats: { ...player.stats }, learned };
}

export function effectiveStat(character, key) {
  const effect = character.effects?.[key];
  const rate = effect ? 1 + effect.amount : 1;
  return Math.max(1, character.stats[key] * rate);
}

export function damageCap(target, type, isAbility, critical) {
  const baseRate = type === "attack" ? 0.3 : isAbility ? 0.42 : 0.34;
  const criticalBonus = critical ? 0.08 : 0;
  return Math.max(12, target.stats.hp * (baseRate + criticalBonus));
}

export function hitMissRate(actor, target, type) {
  const speedDiff = effectiveStat(target, "speed") - effectiveStat(actor, "speed");
  const luckDiff = effectiveStat(target, "luck") - effectiveStat(actor, "luck");
  const base = type === "magic" ? 0.025 : type === "technique" ? 0.045 : 0.06;
  const rate = base + speedDiff * 0.0022 + luckDiff * 0.0012;
  const max = type === "magic" ? 0.14 : type === "technique" ? 0.2 : 0.24;
  return clamp(rate, 0.02, max);
}

export function calcDamage(actor, target, type, ability = null) {
  const random = rng(hashText(`${actor.id}:${target.id}:${Date.now()}:${Math.random()}`));
  const missRate = hitMissRate(actor, target, type);
  if (random() < missRate) return { damage: 0, missed: true, critical: false };
  const power = ability?.power || 1;
  const attackSide = type === "magic"
    ? (effectiveStat(actor, "magic") * 1.05 + effectiveStat(actor, "luck") * 0.12) * power
    : type === "technique"
      ? (effectiveStat(actor, "technique") * 0.88 + effectiveStat(actor, "attack") * 0.5 + effectiveStat(actor, "speed") * 0.1) * power
      : effectiveStat(actor, "attack") * 0.9 + effectiveStat(actor, "luck") * 0.16;
  const guardRate = target.defending ? 1.28 : 0.78;
  const defenseSide = type === "magic"
    ? effectiveStat(target, "magicDefense") * guardRate + effectiveStat(target, "luck") * 0.16
    : effectiveStat(target, "defense") * guardRate + effectiveStat(target, "luck") * 0.16;
  const critical = random() < clamp(effectiveStat(actor, "luck") / (effectiveStat(target, "luck") * 12 + 260), 0.03, 0.18);
  const variance = 0.9 + random() * 0.2;
  const raw = Math.max(1, (attackSide - defenseSide) * variance);
  const capped = Math.min(raw * (critical ? 1.45 : 1), damageCap(target, type, Boolean(ability), critical));
  return { damage: Math.max(1, Math.round(capped)), missed: false, critical };
}

export function estimateDamage(actor, target, type, ability = null) {
  const power = ability?.power || 1;
  const attackSide = type === "magic"
    ? (effectiveStat(actor, "magic") * 1.05 + effectiveStat(actor, "luck") * 0.12) * power
    : type === "technique"
      ? (effectiveStat(actor, "technique") * 0.88 + effectiveStat(actor, "attack") * 0.5 + effectiveStat(actor, "speed") * 0.1) * power
      : effectiveStat(actor, "attack") * 0.9 + effectiveStat(actor, "luck") * 0.16;
  const defenseSide = type === "magic"
    ? effectiveStat(target, "magicDefense") * 0.78 + effectiveStat(target, "luck") * 0.16
    : effectiveStat(target, "defense") * 0.78 + effectiveStat(target, "luck") * 0.16;
  return Math.min(Math.max(1, attackSide - defenseSide), damageCap(target, type, Boolean(ability), false));
}

export function applyStatEffect(character, ability) {
  character.effects ||= {};
  const current = character.effects[ability.stat];
  if (!current || Math.abs(ability.amount) >= Math.abs(current.amount)) {
    character.effects[ability.stat] = { amount: ability.amount, turns: ability.duration || 3, fresh: true };
  } else {
    current.turns = Math.max(current.turns, ability.duration || 3);
    current.fresh = true;
  }
}

export function tickEffects(character) {
  if (!character.effects) return;
  Object.keys(character.effects).forEach((key) => {
    const effect = character.effects[key];
    if (effect.fresh) {
      effect.fresh = false;
      return;
    }
    effect.turns -= 1;
    if (effect.turns <= 0) delete character.effects[key];
  });
}

export function hasResource(character, ability) {
  return ability.kind === "technique" ? character.currentTp >= ability.cost : character.currentMp >= ability.cost;
}

// --- オート操作の思考 ---

export function pickAction(actor, target) {
  const magic = availableMagic(actor).filter((ability) => actor.currentMp >= ability.cost);
  const techniques = availableTechniques(actor).filter((ability) => actor.currentTp >= ability.cost);
  const heals = magic.filter((ability) => ability.kind === "heal");
  const buffs = [...techniques, ...magic].filter((ability) => ability.kind === "buff");
  const debuffs = [...techniques, ...magic].filter((ability) => ability.kind === "debuff");
  const attacks = [...techniques.filter((ability) => ability.kind === "technique"), ...magic.filter((ability) => ability.kind === "magic")];
  const hpRate = actor.currentHp / actor.stats.hp;
  const targetHpRate = target.currentHp / target.stats.hp;
  const killMove = bestAttack(actor, target, attacks, true);
  if (killMove) return killMove;
  if (hpRate < 0.34) {
    if (heals.length && (actor.healUses || 0) < 3) return { ability: heals[heals.length - 1] };
    return "defend";
  }
  const urgentDebuff = bestDebuff(actor, target, debuffs);
  if (urgentDebuff && !target.effects?.[urgentDebuff.stat]) return { ability: urgentDebuff };
  const usefulBuff = bestBuff(actor, target, buffs);
  if (usefulBuff && !actor.effects?.[usefulBuff.stat] && (hpRate > 0.42 || usefulBuff.stat === "defense" || usefulBuff.stat === "magicDefense")) {
    return { ability: usefulBuff };
  }
  const attack = bestAttack(actor, target, attacks, false);
  if (attack && (targetHpRate > 0.25 || Math.random() < 0.75)) return attack;
  if (hpRate < 0.38 && Math.random() < 0.45) return "defend";
  return "attack";
}

function bestAttack(actor, target, attacks, onlyKill) {
  const candidates = ["attack", ...attacks.map((ability) => ({ ability }))].map((command) => {
    const ability = command.ability;
    const type = ability?.kind || "attack";
    const costBias = ability ? 1 - Math.min(0.22, (ability.cost || 0) / 260) : 1;
    const estimate = estimateDamage(actor, target, type, ability) * costBias;
    return { command, estimate };
  }).sort((a, b) => b.estimate - a.estimate);
  const best = candidates[0];
  if (!best) return null;
  if (onlyKill && best.estimate < target.currentHp) return null;
  return best.command;
}

function bestBuff(actor, target, buffs) {
  const wantsMagic = actor.stats.magic > actor.stats.attack;
  const priorities = [
    actor.currentHp < actor.stats.hp * 0.52 ? "defense" : null,
    actor.currentHp < actor.stats.hp * 0.52 ? "magicDefense" : null,
    wantsMagic ? "magic" : "attack"
  ].filter(Boolean);
  return priorities.map((stat) => buffs.find((ability) => ability.stat === stat)).find(Boolean) || null;
}

function bestDebuff(actor, target, debuffs) {
  const targetPhysical = target.stats.attack + target.stats.technique > target.stats.magic * 1.15;
  const targetFaster = effectiveStat(target, "speed") > effectiveStat(actor, "speed") + 6;
  const priorities = [
    targetFaster ? "speed" : null,
    targetPhysical ? "attack" : "magic"
  ].filter(Boolean);
  return priorities.map((stat) => debuffs.find((ability) => ability.stat === stat)).find(Boolean) || null;
}
