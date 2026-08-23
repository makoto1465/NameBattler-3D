// NameBattler 3D — ゲームデータ
// 元の NameBattler と同じ数値・同じ生成規則を保つ。3D 用の見た目定義だけを足している。

export const SYMBOLS = ["◆", "◇", "●", "○", "★", "☆", "▲", "△", "■", "□", "▼", "▽", "✦", "✧", "※", "◎"];

export const STAT_LABELS = {
  hp: "HP",
  mp: "MP",
  tp: "TP",
  attack: "攻撃力",
  defense: "防御力",
  magic: "魔力",
  magicDefense: "魔法防御",
  technique: "技術",
  speed: "素早さ",
  luck: "運"
};


export const JOBS = [
  { name: "戦士", role: "物理前衛", note: "攻撃力と防御力が高く、TPを使う特技で押す。魔法は苦手。", hp: 1.22, mp: 0.62, tp: 1.12, attack: 1.28, defense: 1.18, magic: 0.62, magicDefense: 0.86, technique: 1.05, speed: 0.88, luck: 0.9 },
  { name: "魔法使い", role: "攻撃魔法", note: "通常攻撃は弱いが、低レベルからMPなしの魔法を使える。魔力で戦う。", hp: 0.82, mp: 1.35, tp: 0.62, attack: 0.72, defense: 0.78, magic: 1.42, magicDefense: 1.24, technique: 0.76, speed: 1.02, luck: 1.0 },
  { name: "僧侶", role: "回復・耐久", note: "魔法防御と回復が強い。攻撃力は控えめで長期戦向き。", hp: 0.98, mp: 1.2, tp: 0.72, attack: 0.82, defense: 1.04, magic: 1.12, magicDefense: 1.36, technique: 0.8, speed: 0.92, luck: 1.24 },
  { name: "忍者", role: "高速技巧", note: "素早さと技術で先手を取り、TP特技で削る。耐久は低め。", hp: 0.92, mp: 0.86, tp: 1.32, attack: 1.08, defense: 0.82, magic: 0.82, magicDefense: 0.92, technique: 1.42, speed: 1.48, luck: 1.18 },
  { name: "暗黒騎士", role: "物魔混合", note: "攻撃力と闇魔法を両立するが、運と素早さは低い。", hp: 1.12, mp: 0.92, tp: 0.98, attack: 1.35, defense: 1.05, magic: 1.06, magicDefense: 0.98, technique: 1.02, speed: 0.76, luck: 0.72 },
  { name: "武闘家", role: "特技連打", note: "技術と攻撃力で戦う。MPは低いがTPが高く、特技を連発しやすい。", hp: 1.08, mp: 0.58, tp: 1.48, attack: 1.22, defense: 0.92, magic: 0.58, magicDefense: 0.82, technique: 1.48, speed: 1.3, luck: 1.08 },
  { name: "賢者", role: "万能魔法", note: "攻撃魔法と回復魔法を覚える万能職。伸びるほど選択肢が増える。", hp: 0.96, mp: 1.42, tp: 0.76, attack: 0.9, defense: 0.96, magic: 1.34, magicDefense: 1.3, technique: 0.88, speed: 0.94, luck: 1.14 },
  { name: "盗賊", role: "運と技巧", note: "技術と運で崩す職業。TPが高く、高レベルで奇襲特技が強くなる。", hp: 0.9, mp: 0.74, tp: 1.38, attack: 0.96, defense: 0.8, magic: 0.74, magicDefense: 0.86, technique: 1.32, speed: 1.34, luck: 1.48 }
];

export const JOB_IDS = {
  "戦士": "warrior",
  "魔法使い": "mage",
  "僧侶": "priest",
  "忍者": "ninja",
  "暗黒騎士": "darkKnight",
  "武闘家": "martialArtist",
  "賢者": "sage",
  "盗賊": "thief"
};

// 3D モデルの外見定義。色は 0xRRGGBB。
// weapon: sword / greatsword / staff / rod / kunai / daggers / gauntlet
// robe:   なし / short / long
export const JOB_VISUALS = {
  warrior: {
    weapon: "sword", shield: true, robe: null, cape: 0x8e1f2c, hood: false, helm: "knight",
    skin: 0xe8b48c, primary: 0x8fa2b8, secondary: 0x3b4a63, accent: 0xf0c860, trim: 0xd8dee8,
    build: { chest: 1.16, arm: 1.14, leg: 1.05, height: 1.03 }, aura: 0xff8a5c, stance: "heavy"
  },
  mage: {
    weapon: "staff", shield: false, robe: "long", cape: null, hood: false, helm: "hat",
    skin: 0xf0c49c, primary: 0x4a3d8f, secondary: 0x241c4d, accent: 0x8fd0ff, trim: 0xc9a6ff,
    build: { chest: 0.9, arm: 0.9, leg: 0.96, height: 0.99 }, aura: 0x8f7bff, stance: "caster"
  },
  priest: {
    weapon: "rod", shield: false, robe: "long", cape: null, hood: false, helm: "halo",
    skin: 0xf2c9a4, primary: 0xf2ece0, secondary: 0xc9b078, accent: 0xffe08a, trim: 0xe8d7a8,
    build: { chest: 0.98, arm: 0.94, leg: 0.98, height: 1.0 }, aura: 0xffe9a8, stance: "caster"
  },
  ninja: {
    weapon: "kunai", shield: false, robe: null, cape: null, hood: true, helm: "mask",
    skin: 0xdca886, primary: 0x1e2740, secondary: 0x101725, accent: 0xd8455a, trim: 0x4d5f80,
    build: { chest: 0.94, arm: 0.94, leg: 1.02, height: 0.99 }, aura: 0x62e0d0, stance: "light"
  },
  darkKnight: {
    weapon: "greatsword", shield: false, robe: null, cape: 0x2a0d1c, hood: false, helm: "horned",
    skin: 0xc99b7e, primary: 0x2b2b38, secondary: 0x15151d, accent: 0xc0304a, trim: 0x6b5a72,
    build: { chest: 1.24, arm: 1.2, leg: 1.1, height: 1.06 }, aura: 0xa32ce0, stance: "heavy"
  },
  martialArtist: {
    weapon: "gauntlet", shield: false, robe: "short", cape: null, hood: false, helm: "band",
    skin: 0xe0a274, primary: 0xe07a3c, secondary: 0x8f3f1c, accent: 0xffd6a0, trim: 0xf5f0e6,
    build: { chest: 1.12, arm: 1.16, leg: 1.08, height: 1.0 }, aura: 0xffa63c, stance: "light"
  },
  sage: {
    weapon: "staff", shield: false, robe: "long", cape: null, hood: true, helm: "hood",
    skin: 0xefc39a, primary: 0x1f6b62, secondary: 0x123c3a, accent: 0xf5d98a, trim: 0x7fe0c8,
    build: { chest: 0.96, arm: 0.94, leg: 0.98, height: 1.02 }, aura: 0x6ff0d8, stance: "caster"
  },
  thief: {
    weapon: "daggers", shield: false, robe: null, cape: 0x2f4a2c, hood: true, helm: "hood",
    skin: 0xe3ab82, primary: 0x50633a, secondary: 0x2f3a25, accent: 0xd8b25c, trim: 0x8a6a44,
    build: { chest: 0.94, arm: 0.96, leg: 1.0, height: 0.98 }, aura: 0xbaf05c, stance: "light"
  }
};

// 演出用の属性。魔法・特技の名前から引く。
export const ABILITY_ELEMENTS = {
  "魔力弾": "arcane",
  "火炎弾": "fire",
  "魔力集中": "arcane",
  "霧縛り": "mist",
  "癒しの光": "holy",
  "守護結界": "barrier",
  "衰弱の呪い": "curse",
  "黒雷": "lightning",
  "聖光再生": "holy",
  "冥王炎": "dark",
  "星詠み": "star",
  "けん制": "slash",
  "強打": "impact",
  "影縫い": "shadow",
  "気合ため": "power",
  "足払い": "wind",
  "竜牙連撃": "slash",
  "鉄身": "stone",
  "覇王斬": "impact",
  "運命強奪": "shadow",
  "無双乱舞": "slash"
};

export const MAGIC_BOOK = [
  { name: "魔力弾", minLevel: 1, jobs: ["魔法使い", "僧侶", "賢者", "暗黒騎士"], cost: 0, kind: "magic", power: 1.12, type: "攻撃魔法", effect: "MPなしで撃てる基礎魔法。魔法職の通常攻撃代わりになる" },
  { name: "火炎弾", minLevel: 5, jobs: ["魔法使い", "賢者", "暗黒騎士"], cost: 18, kind: "magic", power: 1.0, type: "攻撃魔法", effect: "魔力で火球を放つ基本魔法" },
  { name: "魔力集中", minLevel: 10, jobs: ["魔法使い", "僧侶", "賢者"], cost: 16, kind: "buff", stat: "magic", amount: 0.24, duration: 3, type: "補助魔法", effect: "自分の魔力をしばらく上げる補助魔法" },
  { name: "霧縛り", minLevel: 14, jobs: ["魔法使い", "賢者"], cost: 22, kind: "debuff", stat: "speed", amount: -0.24, duration: 3, type: "状態異常魔法", effect: "相手の素早さを下げ、先手の有利を崩す" },
  { name: "癒しの光", minLevel: 8, jobs: ["僧侶", "賢者"], cost: 34, kind: "heal", power: 0.82, type: "回復魔法", effect: "HPを少し回復する。同じ戦闘で使うほど効果低下" },
  { name: "守護結界", minLevel: 16, jobs: ["魔法使い", "僧侶", "賢者"], cost: 24, kind: "buff", stat: "magicDefense", amount: 0.28, duration: 3, type: "補助魔法", effect: "自分の魔法防御を上げ、魔法ダメージを抑える" },
  { name: "衰弱の呪い", minLevel: 20, jobs: ["魔法使い", "暗黒騎士", "賢者"], cost: 28, kind: "debuff", stat: "attack", amount: -0.22, duration: 3, type: "状態異常魔法", effect: "相手の攻撃力を下げ、物理職の勢いを削ぐ" },
  { name: "黒雷", minLevel: 18, jobs: ["魔法使い", "賢者", "暗黒騎士"], cost: 38, kind: "magic", power: 1.34, type: "攻撃魔法", effect: "魔力を中心にした雷撃ダメージ" },
  { name: "聖光再生", minLevel: 24, jobs: ["僧侶", "賢者"], cost: 52, kind: "heal", power: 1.12, type: "回復魔法", effect: "HPを大きく回復するが消費MPが重い" },
  { name: "冥王炎", minLevel: 34, jobs: ["暗黒騎士", "魔法使い"], cost: 58, kind: "magic", power: 1.62, type: "攻撃魔法", effect: "魔力と攻撃力を混ぜた闇炎ダメージ" },
  { name: "星詠み", minLevel: 48, jobs: ["賢者"], cost: 76, kind: "magic", power: 1.92, type: "攻撃魔法", effect: "高い魔法防御も貫きやすい星光魔法" }
];

export const TECHNIQUE_BOOK = [
  { name: "けん制", minLevel: 1, jobs: ["盗賊", "忍者", "魔法使い", "僧侶", "賢者"], cost: 0, kind: "technique", power: 0.72, type: "特技", effect: "技術で相手の隙を突く軽い特技" },
  { name: "強打", minLevel: 1, jobs: ["戦士", "武闘家", "暗黒騎士"], cost: 0, kind: "technique", power: 0.92, type: "特技", effect: "技術と攻撃力で打ち込む基本特技" },
  { name: "影縫い", minLevel: 7, jobs: ["忍者", "盗賊"], cost: 14, kind: "technique", power: 1.08, type: "特技", effect: "技術と素早さを乗せた一撃" },
  { name: "気合ため", minLevel: 9, jobs: ["戦士", "武闘家", "暗黒騎士"], cost: 16, kind: "buff", stat: "attack", amount: 0.22, duration: 3, type: "補助特技", effect: "自分の攻撃力をしばらく上げる" },
  { name: "足払い", minLevel: 12, jobs: ["武闘家", "忍者", "盗賊"], cost: 18, kind: "debuff", stat: "speed", amount: -0.2, duration: 3, type: "妨害特技", effect: "相手の素早さを下げ、行動順の優位を崩す" },
  { name: "竜牙連撃", minLevel: 15, jobs: ["武闘家", "忍者"], cost: 24, kind: "technique", power: 1.34, type: "特技", effect: "連続攻撃を叩き込む中級特技" },
  { name: "鉄身", minLevel: 18, jobs: ["戦士", "武闘家"], cost: 22, kind: "buff", stat: "defense", amount: 0.28, duration: 3, type: "補助特技", effect: "自分の防御力を上げ、物理ダメージを抑える" },
  { name: "覇王斬", minLevel: 22, jobs: ["戦士", "暗黒騎士"], cost: 34, kind: "technique", power: 1.56, type: "特技", effect: "攻撃力と技術を合わせた重い斬撃" },
  { name: "運命強奪", minLevel: 30, jobs: ["盗賊"], cost: 32, kind: "technique", power: 1.42, type: "特技", effect: "運の高さも乗る奇襲ダメージ" },
  { name: "無双乱舞", minLevel: 45, jobs: ["武闘家", "忍者"], cost: 52, kind: "technique", power: 1.86, type: "特技", effect: "技術が高いほど伸びる上級特技" }
];

export const STAGE_LEVELS = [
  1, 2, 3, 4, 5, 6, 7, 8, 9, 10,
  11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  22, 24, 26, 28, 30, 32, 34, 36, 38, 40,
  43, 46, 49, 52, 55, 58, 61, 64, 67, 70,
  73, 76, 79, 82, 85, 88, 91, 94, 97, 99
];

export const STAGE_NAMES = [
  "影の見習い", "草原の番兵", "古井戸の剣士", "夕闇の盗賊", "森の格闘家",
  "薄明の僧兵", "黒衣の術士", "疾風の下忍", "土煙の武人", "夜叉の剣士",
  "白銀の祈祷師", "双刃の盗賊", "火花の魔導士", "骨砕きの拳士", "古城の隊長",
  "月読の僧兵", "疾風の刃", "竜骨の武人", "冥府の使者", "星屑の魔導士",
  "黒羽の剣豪", "氷雨の僧正", "影渡りの忍者", "紅蓮の拳王", "虚無の賢者",
  "黄金の盗王", "雷鳴の魔人", "鉄壁の戦鬼", "白夜の大僧正", "百影の忍頭",
  "深淵の騎将", "天文の賢王", "不滅の剣聖", "冥府の盗神", "星滅の魔導王",
  "神速の影皇", "破軍の拳聖", "聖盾の大神官", "黒翼の覇者", "虚空の賢帝",
  "焦熱の魔皇", "無明の暗黒騎士", "銀河の僧帝", "百鬼の盗帝", "天墜の武神",
  "終末の魔導王", "無限の賢帝", "神域の剣王", "終焉の前触れ", "終焉の暗黒王"
];

export const STAGE_JOBS = ["盗賊", "戦士", "戦士", "盗賊", "武闘家", "僧侶", "魔法使い", "忍者", "武闘家", "暗黒騎士", "僧侶", "盗賊", "魔法使い", "武闘家", "戦士", "僧侶", "忍者", "武闘家", "暗黒騎士", "魔法使い", "暗黒騎士", "僧侶", "忍者", "武闘家", "賢者"];

// ステージ帯ごとのアリーナ。第1〜10=草原、11〜20=古城、21〜30=溶岩、31〜40=氷雪、41〜50=虚空。
export const ARENAS = [
  {
    id: "plain", name: "夜明けの草原", from: 0, to: 9,
    sky: [0x0d1b2e, 0x3a5f7d, 0xf0a878],
    fog: 0x2a3f56, fogNear: 26, fogFar: 92,
    ground: 0x27502f, groundAccent: 0x3f6b3a, rock: 0x4a4d44,
    sun: 0xffd9a0, sunIntensity: 2.6, ambient: 0x4a6b8a, ambientIntensity: 0.85,
    sunAngle: [-0.6, 0.34, -1], props: "grass", motes: 0xd8f0a8, moteCount: 320,
    bloom: 0.62
  },
  {
    id: "castle", name: "古城の中庭", from: 10, to: 19,
    sky: [0x080a16, 0x1b2242, 0x4a4470],
    fog: 0x161a30, fogNear: 20, fogFar: 78,
    ground: 0x3a3a46, groundAccent: 0x4d4d5c, rock: 0x5b5b68,
    sun: 0xbfd0ff, sunIntensity: 1.5, ambient: 0x3a4a7a, ambientIntensity: 0.7,
    sunAngle: [0.4, 0.5, -1], props: "pillars", motes: 0xa8c0ff, moteCount: 240,
    bloom: 0.86
  },
  {
    id: "lava", name: "溶岩の断層", from: 20, to: 29,
    sky: [0x140406, 0x3d0d10, 0x8a2416],
    fog: 0x2a0a08, fogNear: 16, fogFar: 68,
    ground: 0x241413, groundAccent: 0x5e1f14, rock: 0x1a0f0e,
    sun: 0xff7a3c, sunIntensity: 2.2, ambient: 0x8a2c14, ambientIntensity: 0.9,
    sunAngle: [-0.8, 0.28, -0.6], props: "lava", motes: 0xff9a4c, moteCount: 420,
    bloom: 1.1
  },
  {
    id: "frost", name: "凍てつく氷原", from: 30, to: 39,
    sky: [0x0a1526, 0x1e4a68, 0x9fd8e8],
    fog: 0x2c5570, fogNear: 22, fogFar: 96,
    ground: 0xa6c6da, groundAccent: 0x7ba6c0, rock: 0x64849c,
    sun: 0xdff0ff, sunIntensity: 1.75, ambient: 0x6f9fc4, ambientIntensity: 0.85,
    sunAngle: [0.7, 0.42, -0.8], props: "ice", motes: 0xeafaff, moteCount: 500,
    bloom: 0.68
  },
  {
    id: "void", name: "終焉の虚空", from: 40, to: 49,
    sky: [0x030209, 0x120a2c, 0x2e1a58],
    fog: 0x0a0618, fogNear: 14, fogFar: 74,
    ground: 0x120c26, groundAccent: 0x33206b, rock: 0x1c1338,
    sun: 0xc4a0ff, sunIntensity: 1.8, ambient: 0x4a2c8a, ambientIntensity: 0.8,
    sunAngle: [-0.3, 0.6, -0.9], props: "void", motes: 0xd8b8ff, moteCount: 620,
    bloom: 1.25
  }
];

export const DUEL_ARENA = {
  id: "duel", name: "闘技場", from: 0, to: 0,
  sky: [0x0a0d1c, 0x243358, 0x6a5a8a],
  fog: 0x1a2038, fogNear: 22, fogFar: 88,
  ground: 0x3c3428, groundAccent: 0x584a34, rock: 0x4a4438,
  sun: 0xffe0b0, sunIntensity: 2.3, ambient: 0x5a6a9a, ambientIntensity: 0.85,
  sunAngle: [0.2, 0.55, -1], props: "arena", motes: 0xffd8a0, moteCount: 280,
  bloom: 0.8
};

export const SEED_SHOP = [
  { key: "hp", name: "命の種", price: 120, gain: 18, description: "HPを18上げる" },
  { key: "mp", name: "魔力の雫", price: 110, gain: 10, description: "MPを10上げる" },
  { key: "tp", name: "技の霊薬", price: 110, gain: 10, description: "TPを10上げる" },
  { key: "attack", name: "力の種", price: 150, gain: 3, description: "攻撃力を3上げる" },
  { key: "defense", name: "守りの種", price: 140, gain: 3, description: "防御力を3上げる" },
  { key: "magic", name: "魔力の種", price: 150, gain: 3, description: "魔力を3上げる" },
  { key: "magicDefense", name: "抗魔の種", price: 140, gain: 3, description: "魔法防御を3上げる" },
  { key: "technique", name: "技術の種", price: 145, gain: 3, description: "技術を3上げる" },
  { key: "speed", name: "疾風の種", price: 145, gain: 3, description: "素早さを3上げる" },
  { key: "luck", name: "幸運の種", price: 130, gain: 3, description: "運を3上げる" }
];

export const BATTLE_SPEEDS = [0.75, 1, 1.5, 2];
export const BATTLE_SPEED_BASE = 0.75;

export const MUSIC_TRACKS = {
  menu: "assets/audio/menu.mp3",
  battle: "assets/audio/battle.mp3"
};

export const MUSIC_VOLUMES = {
  menu: 0.18,
  battle: 0.22
};

export const SFX_TRACKS = {
  select: "assets/sfx/ui-select.mp3",
  confirm: "assets/sfx/ui-confirm.mp3",
  encounter: "assets/sfx/encounter.mp3",
  attack: "assets/sfx/attack.mp3",
  damage: "assets/sfx/damage.mp3",
  miss: "assets/sfx/miss.mp3",
  guard: "assets/sfx/guard.mp3",
  magic: "assets/sfx/magic.mp3",
  heal: "assets/sfx/heal.mp3",
  status: "assets/sfx/status.mp3",
  win: "assets/sfx/reward.mp3",
  shop: "assets/sfx/reward.mp3",
  down: "assets/sfx/defeat.mp3"
};

export const SFX_VOLUMES = {
  select: 0.42,
  confirm: 0.48,
  encounter: 0.38,
  attack: 0.44,
  damage: 0.5,
  miss: 0.36,
  guard: 0.42,
  magic: 0.42,
  heal: 0.44,
  status: 0.4,
  win: 0.42,
  shop: 0.42,
  down: 0.46
};

export const AUDIO_PREFS_KEY = "namebattler3d-audio-pref-v1";
export const GFX_PREFS_KEY = "namebattler3d-gfx-pref-v1";

export function arenaForStage(index) {
  return ARENAS.find((arena) => index >= arena.from && index <= arena.to) || ARENAS[ARENAS.length - 1];
}

export function elementOf(ability, fallback = "physical") {
  if (!ability) return fallback;
  return ABILITY_ELEMENTS[ability.name] || fallback;
}
