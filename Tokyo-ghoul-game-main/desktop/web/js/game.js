/* Ночной гуль — демо. Чистый JS + canvas. Нужны js/i18n.js и js/sprites.js (подключены раньше). */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const TAU = Math.PI * 2;
const rand = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[(Math.random() * arr.length) | 0];
const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const wrap = d => { d %= TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const angDiff = (a, b) => Math.abs(wrap(a - b));
const lerpAng = (a, b, k) => a + wrap(b - a) * Math.min(1, k);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} if (SYNC_KEYS.includes(k)) scheduleCloudSave(); }
};
const SYNC_KEYS = ['ng_unlocked', 'ng_beaten', 'ng_seen', 'ng_best', 'ng_nick', 'ng_char', 'ng_levels', 'ng_ach'];   // это уходит в аккаунт Google
const reduceMotion = (() => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } })();

/* ================= tuning ================= */
const CFG = {
  humansAlive: 20,       // людей на карте во время охоты
  humansSurvival: 8,     // людей во время облавы (их можно есть ради здоровья)
  bossTrigger: 100,      // очки до босса
  bossHp: 420,
  ultRadius: 340,
  ultDamage: 70,
  ultTime: 0.9,
  waveLength: 25,        // секунд на волну облавы
  eatHeal: 6,            // лечение за съеденного человека после босса
  buffEvery: [8, 13],    // как часто появляются бафы (сек)
  bossHealEvery: 9,
  coopBossHp: 1.6,       // во сколько раз больше здоровья у босса в коопе
  coopEnemies: 1.4,      // во сколько раз больше врагов в облаве в коопе
  reviveTime: 2.5,
  pvpWins: 3,            // PvP: побед в раундах для победы в матче
  pvpUltMul: 0.6,        // PvP: доля урона ульты по сопернику
  pvpUltRadius: 240,     // PvP: радиус ульты по сопернику
  pvpHumans: 6,          // PvP: людей на арене
  pvpFreeze: 1.6,        // PvP: пауза перед раундом (сек)       // сколько секунд стоять рядом, чтобы поднять напарника
  cheatsToBoard: true,   // true = забеги с читами тоже пишутся в лидерборд (для проверки). Перед релизом поставь false      // во время боя с боссом аптечка (+35 HP) появляется каждые N сек
  ultFxScale: 5.2,
  powMax: 20,            // максимум «Силы» — копится за каждое очко, тратится на навыки
  leapTime: 0.5,
  skillCd: 10            // перезарядка каждого навыка после использования (сек)
};
/* Уровни сложности. hp/spd — здоровье и скорость врагов, cnt — сколько их, dmg — урон по тебе,
   boss — здоровье босса, tempo — как быстро босс готовит атаки (меньше = быстрее), heal — лечение, rage — босс злой с самого начала. */
const DIFFS = {
  easy:      { hp: 0.7, spd: 0.9,  cnt: 0.75, dmg: 0.55, boss: 0.7, tempo: 1.15, heal: 1.4, color: '#5ee08a' },
  normal:    { hp: 1,   spd: 1,    cnt: 1,    dmg: 1,    boss: 1,   tempo: 1,    heal: 1,   color: '#e6dccb' },
  hard:      { hp: 1.3, spd: 1.06, cnt: 1.2,  dmg: 1.3,  boss: 1.3, tempo: 0.9,  heal: 0.85, color: '#ffb347' },
  nightmare: { hp: 1.7, spd: 1.12, cnt: 1.4,  dmg: 1.65, boss: 1.65, tempo: 0.8, heal: 0.7, color: '#ff4d5e' },
  insane:    { hp: 2.3, spd: 1.2,  cnt: 1.65, dmg: 2.1,  boss: 2.2, tempo: 0.68, heal: 0.5, rage: true, color: '#b06bff' }
};
const DIFF_LIST = ['easy', 'normal', 'hard', 'nightmare', 'insane'];
let diffSel = DIFFS[(() => { try { return localStorage.getItem('ng_diff'); } catch (e) { return null; } })()] ? localStorage.getItem('ng_diff') : 'normal';
const DF = () => DIFFS[S.diff] || DIFFS.normal;

/* Навыки за Силу. cost — сколько Силы стоит. */
const SKILLS = {
  shot: { cost: 3, key: 'Q' },    // выстрел кагуне: три пробивающих осколка
  leap: { cost: 5, key: 'R' },    // прыжок с ударом о землю
  spin: { cost: 8, key: 'F' }     // вихрь кагуне вокруг себя
};
const SKILL_LIST = ['shot', 'leap', 'spin'];
/* У каждого персонажа свои навыки на Q / R / F (цена по слоту: 3 / 5 / 8 Силы). */
const KITS = {
  kaneki:    { shot: 'spikes',   leap: 'leap',   spin: 'whirl' },
  touka:     { shot: 'feathers', leap: 'blink',  spin: 'rain' },
  tsukiyama: { shot: 'lunge',    leap: 'guard',  spin: 'crescents' },
  rize:      { shot: 'lash',     leap: 'grab',   spin: 'bigwhirl' },
  amon:      { shot: 'wave',     leap: 'leap',   spin: 'rage' },
  juuzou:    { shot: 'knives',   leap: 'roll',   spin: 'whirl' },
  arima:     { shot: 'bolt',     leap: 'thrust', spin: 'ixawall' },
  yamori:    { shot: 'lash',     leap: 'leap',   spin: 'bigwhirl' },
  eto:       { shot: 'spikes',   leap: 'blink',  spin: 'kspikes' },
  ayato:     { shot: 'feathers', leap: 'rabbitdash', spin: 'rain' },
  nishiki:   { shot: 'snakekick', leap: 'leap',  spin: 'lash' },
  haise:     { shot: 'yukimura', leap: 'grab',   spin: 'bigwhirl' },
  mado:      { shot: 'amatsu',   leap: 'roll',   spin: 'dualstrike' },
  shinohara: { shot: 'proto',    leap: 'leap',   spin: 'guard' }
};
const abilityOf = (charId, slot) => (KITS[charId] || KITS.kaneki)[slot];

/* Игровые персонажи. bosses — по порядку, кто приходит боссом: сначала первый ещё не побеждённый. */
const CHARS = {
  kaneki: {
    scale: 1.25, speed: 270, dmg: 12, range: 105, atkCd: 0.34, atkTime: 0.3, hp: 100, ult: 'eruption', kc: ['#c8102e', 'rgba(255,40,70,0.2)'], bosses: ['tsukiyama', 'touka', 'rize', 'juuzou', 'arima'],
    portrait: ['k_idle', 0]
  },
  tsukiyama: {
    scale: 1.3, speed: 290, dmg: 14, range: 130, atkCd: 0.4, atkTime: 0.32, hp: 110, ult: 'rapier', kc: ['#8f6bff', 'rgba(170,140,255,0.22)'], bosses: ['touka'],   // за Гурмана босс всегда Тоука
    portrait: ['g_pose', 0]
  },
  touka: {
    scale: 1.45, speed: 315, dmg: 11, range: 115, atkCd: 0.27, atkTime: 0.24, hp: 90, ult: 'storm', kc: ['#ff7a2a', 'rgba(255,170,60,0.24)'], bosses: ['kaneki', 'tsukiyama', 'rize', 'juuzou', 'arima'],
    portrait: ['t_ready', 0]
  },
  rize: {
    scale: 1.3, speed: 255, dmg: 15, range: 145, atkCd: 0.42, atkTime: 0.34, hp: 120, ult: 'vortex', kc: ['#a0102a', 'rgba(200,30,60,0.22)'], bosses: ['kaneki', 'tsukiyama', 'touka', 'juuzou', 'arima'],
    portrait: ['r_idle', 0]
  },
  /* ---- гули, которых открываешь в сюжете CCG: перекрашенные спрайты (y_ — Ямори, e_ — Это) ---- */
  yamori: {
    scale: 1.32, speed: 255, dmg: 17, range: 140, atkCd: 0.4, atkTime: 0.32, hp: 140, ult: 'frenzy', tent: 4,
    kc: ['#a50f25', 'rgba(255,40,70,0.2)'], bosses: ['tsukiyama', 'touka', 'rize', 'juuzou', 'arima'], portrait: ['y_ready', 0]
  },
  eto: {
    scale: 1.3, speed: 270, dmg: 16, range: 150, atkCd: 0.36, atkTime: 0.3, hp: 125, ult: 'owl', tent: 6,
    kc: ['#3f7a36', 'rgba(120,220,110,0.22)'], bosses: ['tsukiyama', 'touka', 'rize', 'juuzou', 'arima'], portrait: ['e_idle', 0]
  },
  /* ---- новые персонажи на своих спрайтах (custom: кадры из assets/<имя>.png) ---- */
  ayato: {
    custom: 'b', scale: 1.6, speed: 300, dmg: 12, range: 115, atkCd: 0.3, atkTime: 0.26, hp: 100, ult: 'talon',
    kc: ['#ff6a2a', 'rgba(255,120,60,0.22)'], bosses: ['tsukiyama', 'touka', 'rize', 'juuzou', 'arima'], portrait: ['b_idle', 0]
  },
  nishiki: {
    custom: 'n', scale: 1.55, speed: 290, dmg: 13, range: 112, atkCd: 0.3, atkTime: 0.28, hp: 105, ult: 'snake',
    kc: ['#d61f33', 'rgba(255,60,80,0.2)'], bosses: ['tsukiyama', 'touka', 'rize', 'juuzou', 'arima'], portrait: ['n_idle', 0]
  },
  haise: {
    fac: 'ccg', custom: 'q', scale: 1.6, speed: 285, dmg: 14, range: 130, atkCd: 0.32, atkTime: 0.28, hp: 115, ult: 'sasaki',
    kc: ['#a85cff', 'rgba(170,90,255,0.22)'], bosses: ['tsukiyama', 'touka', 'rize', 'kaneki', 'eyepatch', 'yamori', 'eto'], portrait: ['q_idle', 0]
  },
  mado: {
    fac: 'ccg', custom: 'd', scale: 1.6, speed: 275, dmg: 13, range: 135, atkCd: 0.3, atkTime: 0.28, hp: 100, ult: 'maelstrom',
    kc: ['#cfe3ff', 'rgba(150,200,255,0.22)'], bosses: ['tsukiyama', 'touka', 'rize', 'kaneki', 'eyepatch', 'yamori', 'eto'], portrait: ['d_idle', 0]
  },
  shinohara: {
    fac: 'ccg', custom: 'p', scale: 1.75, speed: 240, dmg: 17, range: 125, atkCd: 0.42, atkTime: 0.32, hp: 150, ult: 'arata',
    kc: ['#6fd3ff', 'rgba(111,211,255,0.22)'], bosses: ['tsukiyama', 'touka', 'rize', 'kaneki', 'eyepatch', 'yamori', 'eto'], portrait: ['p_idle', 0]
  },
  /* ---- CCG: спрайт следователя (c_ — Амон как есть, j_ — Джузо, a_ — Арима перекрашены), оружие рисуется кодом ---- */
  amon: {
    fac: 'ccg', sp: 'c', weapon: 'club', scale: 1.12, speed: 265, dmg: 14, range: 118, atkCd: 0.38, atkTime: 0.3, hp: 115, ult: 'quake',
    kc: ['#d9d4c7', 'rgba(230,220,203,0.2)'], bosses: ['tsukiyama', 'touka', 'rize', 'kaneki', 'eyepatch', 'yamori', 'eto'], portrait: ['c_ready', 0]
  },
  juuzou: {
    fac: 'ccg', sp: 'j', weapon: 'jason', scale: 1.0, speed: 325, dmg: 10, range: 122, atkCd: 0.24, atkTime: 0.24, hp: 90, ult: 'knives',
    kc: ['#c8102e', 'rgba(255,40,70,0.2)'], bosses: ['tsukiyama', 'touka', 'rize', 'kaneki', 'eyepatch', 'yamori', 'eto'], portrait: ['j_ready', 0]
  },
  arima: {
    fac: 'ccg', sp: 'a', weapon: 'ixa', scale: 1.15, speed: 280, dmg: 16, range: 150, atkCd: 0.36, atkTime: 0.3, hp: 125, ult: 'narukami',
    kc: ['#6fd3ff', 'rgba(111,211,255,0.22)'], bosses: ['tsukiyama', 'touka', 'rize', 'kaneki', 'eyepatch', 'yamori', 'eto'], portrait: ['a_ready', 0]
  }
};
for (const id in CHARS) if (!CHARS[id].fac) CHARS[id].fac = 'ghoul';
const ROSTER = ['kaneki', 'tsukiyama', 'touka', 'rize', 'yamori', 'eto', 'ayato', 'nishiki', 'amon', 'juuzou', 'arima', 'haise', 'mado', 'shinohara'];
const FACTIONS = ['ghoul', 'ccg'];
const facOf = id => (CHARS[id] && CHARS[id].fac) || 'ghoul';
/* Победа над боссом открывает этого персонажа. */
const UNLOCKS = { tsukiyama: 'tsukiyama', touka: 'touka', rize: 'rize', juuzou: 'juuzou', arima: 'arima', yamori: 'yamori', eto: 'eto', ayato: 'ayato', nishiki: 'nishiki', haise: 'haise', mado: 'mado', shinohara: 'shinohara' };

/* Боссы: какие кадры показывать в каждом состоянии. p — прогресс подготовки атаки 0..1. */
const BOSSES = {
  tsukiyama: {
    scale: 1.35, shot: 'crescent',
    intro: (b, p) => ['g_pose', Math.min(3, p * 4.5)],
    chase: b => b.enraged ? ['g_super', 1 + Math.floor(b.anim * 6) % 2] : ['g_walk', Math.floor(b.anim * 7) % 4],
    swipeW: (b, p) => ['g_flourish', p * 2.99],
    swipeRec: b => ['g_flourish', b.swipeFx > 0 ? 4 : 3],
    dashW: () => ['g_pose', 4], dash: () => ['g_pose', 5], dashRec: () => ['g_pose', 5],
    volleyW: (b, p) => ['g_super', p * 3.99], volleyRec: () => ['g_super', 6],
    stun: () => ['g_pose', 0], eat: () => ['g_super', 6], die: () => ['g_flourish', 0]
  },
  touka: {
    scale: 1.5, shot: 'feather', volley: 'fan', speed: [205, 245],
    intro: (b, p) => ['t_super', Math.min(2, p * 3.5)],
    chase: b => ['t_run', Math.floor(b.anim * (b.enraged ? 13 : 10)) % 5],
    swipeW: (b, p) => ['t_ready', p * 2.99],
    swipeRec: () => ['t_dash', 1],
    dashW: () => ['t_ready', 0], dash: b => ['t_dash', Math.floor(b.anim * 12) % 3], dashRec: () => ['t_jump', 4],
    volleyW: (b, p) => ['t_jump', p * 3.99], volleyRec: () => ['t_super', 1],
    stun: () => ['t_super', 5], eat: () => ['t_ready', 1], die: () => ['t_super', 5]
  },
  rize: {
    scale: 1.4, shot: 'shard', volley: 'spiral', speed: [140, 185],
    intro: (b, p) => ['r_super', Math.min(3, p * 4.5)],
    chase: b => b.enraged ? ['r_kagune', Math.floor(b.anim * 6) % 5] : ['r_sway', Math.floor(b.anim * 5) % 4],
    swipeW: (b, p) => ['r_twirl', p * 2.99],
    swipeRec: b => ['r_kagune', b.swipeFx > 0 ? 1 : 3],
    dashW: () => ['r_kagune', 0], dash: b => ['r_twirl', Math.floor(b.anim * 10) % 3], dashRec: () => ['r_kagune', 4],
    volleyW: (b, p) => ['r_super', 1 + p * 2.99], volleyRec: () => ['r_super', 4],
    stun: () => ['r_sway', 0], eat: () => ['r_super', 4], die: () => ['r_twirl', 2]
  },
  kaneki: {
    scale: 1.45, shot: 'shard',
    intro: (b, p) => ['k_deploy', Math.min(5, p * 6.5)],
    chase: b => ['k_deploy', 4 + Math.floor(b.anim * (b.enraged ? 11 : 7)) % 2],
    swipeW: (b, p) => ['k_attack', p * 2.99],
    swipeRec: b => ['k_attack', b.swipeFx > 0 ? 4 : 5],
    dashW: () => ['k_attack', 1], dash: () => ['k_attack', 3], dashRec: () => ['k_attack', 5],
    volleyW: (b, p) => ['k_super', p * 2.99], volleyRec: () => ['k_deploy', 5],
    stun: () => ['k_idle', 0], eat: () => ['k_attack', 1], die: () => ['k_idle', 0]
  },
  /* Финальный босс за CCG: Канеки в полную силу */
  eyepatch: null,
  /* Следователи CCG. Своих спрайтов нет — берём спрайт следователя и перекрашиваем (a_ — Арима, j_ — Джузо),
     оружие (IXA, Наруками, коса Джейсон) рисуем поверх. */
  juuzou: {
    scale: 1.12, shot: 'knife', volley: 'knives', speed: [235, 285], swipeR: 165, swipeArc: Math.PI, swipeDmg: 16, dashChain: 2, weapon: 'jason', closeVolley: 0.3,
    intro: (b, p) => JZ.ready ? (p < 0.6 ? ['j_ult0', 0] : ['j_act', 2]) : ['j_ready', p > 0.5 ? 1 : 0],
    chase: b => JZ.ready ? ['j_idle', Math.floor(b.anim * (b.enraged ? 14 : 11)) % 3] : ['j_run', Math.floor(b.anim * (b.enraged ? 14 : 11)) % 3],
    swipeW: (b, p) => JZ.ready ? ['j_slam', Math.min(2, (p || 0) * 3)] : ['j_ready', 1], swipeRec: () => JZ.ready ? ['j_slam', 4] : ['j_ready', 0],
    dashW: () => JZ.ready ? ['j_dash', 0] : ['j_ready', 1], dash: b => JZ.ready ? ['j_dash', 1] : ['j_run', Math.floor(b.anim * 16) % 3], dashRec: () => JZ.ready ? ['j_act', 2] : ['j_ready', 0],
    volleyW: () => JZ.ready ? ['j_act', 0] : ['j_ready', 1], volleyRec: () => JZ.ready ? ['j_act', 1] : ['j_ready', 0],
    stun: () => JZ.ready ? ['j_death', 0] : ['j_knock', 0], eat: () => JZ.ready ? ['j_slam', 3] : ['j_ready', 1], die: () => JZ.ready ? ['j_death', 3] : ['j_knock', 2]
  },
  arima: {
    scale: 1.32, shot: 'bolt', volley: 'bolts', speed: [165, 205], swipeR: 215, swipeArc: 0.75, swipeDmg: 26, weapon: 'ixa', dashP: 0.3, closeVolley: 0.4,
    intro: (b, p) => AR.ready ? (p < 0.35 ? ['a_deploy', 0] : p < 0.6 ? ['a_deploy', 1] : ['a_act', (p - 0.6) / 0.4 * 3.99]) : ['a_ready', p > 0.5 ? 1 : 0],
    chase: b => AR.ready ? ['a_idle', Math.floor(b.anim * (b.enraged ? 9 : 7)) % 3] : ['a_walk', Math.floor(b.anim * (b.enraged ? 9 : 7)) % 4],
    swipeW: (b, p) => AR.ready ? ['a_lance', Math.min(2.99, (p || 0) * 3)] : ['a_ready', 1], swipeRec: () => AR.ready ? ['a_lance', 4] : ['a_ready', 0],
    dashW: () => AR.ready ? ['a_dash', 0] : ['a_ready', 1], dash: b => AR.ready ? ['a_dash', 1] : ['a_run', Math.floor(b.anim * 12) % 3], dashRec: () => AR.ready ? ['a_dash', 2] : ['a_ready', 0],
    volleyW: b => AR.ready ? ['a_ult0', Math.floor(b.anim * 8) % 3] : ['a_ready', 1], volleyRec: () => AR.ready ? ['a_shield', 2] : ['a_ready', 0],
    stun: () => AR.ready ? ['a_death', 0] : ['a_knock', 0], eat: () => AR.ready ? ['a_lance', 3] : ['a_ready', 1], die: () => AR.ready ? ['a_death', 3] : ['a_knock', 2]
  }
};

/* Ямори «Джейсон» — громила с ринкаку; Это «Одноглазая сова» — огромный кагуне, колья из-под земли. */
BOSSES.yamori = {
  scale: 1.6, shot: 'shard', volley: 'spiral', speed: [180, 220], swipeR: 195, swipeArc: 1.4, swipeDmg: 26, dashChain: 1, tentacles: ['#a50f25', 'rgba(255,40,70,0.2)', 4],
  intro: (b, p) => ['y_ready', p > 0.5 ? 1 : 0],
  chase: b => ['y_run', Math.floor(b.anim * (b.enraged ? 12 : 9)) % 3],
  swipeW: () => ['y_ready', 1], swipeRec: () => ['y_ready', 0],
  dashW: () => ['y_ready', 1], dash: b => ['y_run', Math.floor(b.anim * 14) % 3], dashRec: () => ['y_ready', 0],
  volleyW: () => ['y_ready', 1], volleyRec: () => ['y_ready', 0],
  stun: () => ['y_knock', 0], eat: () => ['y_ready', 1], die: () => ['y_knock', 2]
};
BOSSES.eto = {
  scale: 1.5, shot: 'shard', volley: 'owl', speed: [165, 205], swipeR: 205, swipeArc: 1.2, swipeDmg: 28, aura: true, tentacles: ['#3f7a36', 'rgba(120,220,110,0.18)', 6],
  intro: (b, p) => ['e_super', Math.min(3, p * 4.5)],
  chase: b => b.enraged ? ['e_kagune', Math.floor(b.anim * 6) % 5] : ['e_sway', Math.floor(b.anim * 5) % 4],
  swipeW: (b, p) => ['e_twirl', p * 2.99], swipeRec: b => ['e_kagune', b.swipeFx > 0 ? 1 : 3],
  dashW: () => ['e_kagune', 0], dash: b => ['e_twirl', Math.floor(b.anim * 10) % 3], dashRec: () => ['e_kagune', 4],
  volleyW: (b, p) => ['e_super', 1 + p * 2.99], volleyRec: () => ['e_super', 4],
  stun: () => ['e_sway', 0], eat: () => ['e_super', 4], die: () => ['e_twirl', 2]
};
/* боссы на своих спрайтах: какие кадры в каком состоянии */
const cb = (o) => ({
  intro: (b, p) => [o.intro[0], Math.min(o.intro[1] - 0.01, p * o.intro[1])],
  chase: b => [o.move[0], Math.floor(b.anim * (b.enraged ? 10 : 7)) % o.move[1]],
  swipeW: (b, p) => [o.swipe[0], Math.min(o.swipe[1] - 1.01, (p || 0) * (o.swipe[1] - 1))], swipeRec: () => [o.swipe[0], o.swipe[1] - 1],
  dashW: () => o.dashW, dash: () => o.dash, dashRec: () => o.dashRec || o.dash,
  volleyW: (b, p) => [o.volley[0], Math.min(o.volley[1] - 0.01, (p || 0) * o.volley[1])], volleyRec: () => [o.volley[0], o.volley[1] - 1],
  stun: () => o.stun, eat: () => [o.swipe[0], o.swipe[1] - 1], die: () => o.stun
});
Object.assign(BOSSES, {
  ayato: Object.assign({ scale: 1.75, shot: 'feather', volley: 'fan', speed: [215, 260], swipeR: 160, swipeDmg: 18, dashChain: 0, dashP: 0.6, air: true },
    cb({ intro: ['b_kag', 3], move: ['b_idle', 3], swipe: ['b_kag', 3], dashW: ['b_idle', 0], dash: ['b_dash', 0], volley: ['b_ult', 3], stun: ['b_idle', 0] })),
  nishiki: Object.assign({ scale: 1.7, shot: 'lash', volley: 'spiral', speed: [200, 245], swipeR: 170, swipeDmg: 19, dashChain: 1 },
    cb({ intro: ['n_idle', 3], move: ['n_idle', 3], swipe: ['n_kick', 4], dashW: ['n_ult', 0], dash: ['n_ult', 1], volley: ['n_ult', 5], stun: ['n_idle', 0] })),
  haise: Object.assign({ scale: 1.75, shot: 'shard', volley: 'spiral', speed: [195, 240], swipeR: 180, swipeDmg: 21, dashChain: 1, aura: true, zoneRain: true },
    cb({ intro: ['q_act', 3], move: ['q_act', 1], swipe: ['q_strike', 3], dashW: ['q_ult', 0], dash: ['q_strike', 2], volley: ['q_ult', 6], stun: ['q_idle', 0] })),
  mado: Object.assign({ scale: 1.75, shot: 'knife', volley: 'knives', speed: [185, 230], swipeR: 175, swipeDmg: 19, dashChain: 2, closeVolley: 0.3 },
    cb({ intro: ['d_idle', 2], move: ['d_idle', 2], swipe: ['d_strike', 3], dashW: ['d_strike', 0], dash: ['d_strike', 2], volley: ['d_strike', 3], stun: ['d_idle', 0] })),
  shinohara: Object.assign({ scale: 1.85, shot: 'wave', volley: 'fan', speed: [150, 190], swipeR: 200, swipeArc: 1.6, swipeDmg: 26, dashP: 0.25, armor: true },
    cb({ intro: ['p_proto', 5], move: ['p_act', 2], swipe: ['p_proto', 3], dashW: ['p_act', 1], dash: ['p_proto', 2], volley: ['p_proto', 5], stun: ['p_idle', 0] }))
});
BOSSES.eyepatch = Object.assign({}, BOSSES.kaneki, { scale: 1.6, volley: 'spiral', speed: [185, 230], swipeR: 190, swipeDmg: 24, dashChain: 1, aura: true });

/* Враги облавы. Значения растут с каждой волной. */
const ENEMIES = {
  ghoul: { hp: 36, speed: 175, dmg: 10, points: 3, r: 13 },
  ccg: { hp: 30, speed: 125, dmg: 8, points: 5, r: 13 },
  rghoul: { hp: 30, speed: 135, dmg: 9, points: 5, r: 13 }   // гуль, который стреляет кагуне (враг для игры за CCG)
};

/* Бафы на земле. dur — сколько секунд действует (0 = мгновенный). */
const BUFFS = {
  kagune: { color: '#ff2a45', dur: 12, w: 3 },
  speed: { color: '#ffb347', dur: 10, w: 2 },
  heal: { color: '#5ee08a', dur: 0, w: 3, needHp: true },
  ult: { color: '#a77bff', dur: 0, w: 2 },
  shield: { color: '#6fd3ff', dur: 7, w: 2, needHp: true }
};

/* ================= i18n ================= */
const I18N = window.I18N;
let lang = store.get('ng_lang'); if (lang !== 'ru' && lang !== 'en') lang = 'ru';
let device = store.get('ng_device'); if (device !== 'pc' && device !== 'phone') device = null;
const t = (k, n) => { let s = I18N[lang][k] !== undefined ? I18N[lang][k] : I18N.en[k]; if (typeof s === 'string' && n !== undefined) s = s.replace('{n}', n); return s; };

/* ================= progress (сохраняется в браузере) ================= */
const readJSON = (k, def) => { try { const v = JSON.parse(store.get(k)); return v == null ? def : v; } catch (e) { return def; } };
let unlocked = readJSON('ng_unlocked', ['kaneki']);
if (!Array.isArray(unlocked) || !unlocked.includes('kaneki')) unlocked = ['kaneki'];
if (!unlocked.includes('amon')) unlocked.push('amon');   // первый персонаж CCG открыт сразу
let seen = readJSON('ng_seen', ['kaneki']);
let beaten = readJSON('ng_beaten', []);
if (!Array.isArray(beaten)) beaten = [];
let selected = store.get('ng_char'); if (!unlocked.includes(selected)) selected = 'kaneki';
let best = parseInt(store.get('ng_best') || '0', 10) || 0;


/* ================= прокачка, трофеи, ранги, путь трофеев =================
   У каждого персонажа свой уровень (1–10, за RC-клетки) и свои трофеи (ранг).
   Уровень: больше здоровья и урона, на 4 и 8 уровне — перк.
   В бесконечном режиме враги растут вместе с уровнем, а награда за забег — тоже. */
const PROG_MAX = 10;
const LV_COST = [0, 0, 20, 35, 50, 70, 95, 125, 160, 200, 250];   // сколько RC стоит перейти НА этот уровень
const LV_HP = 0.06, LV_DMG = 0.05;
const PERK_LV = [4, 8];
const PERKS = {
  kaneki: ['rage', 'second'], tsukiyama: ['gourmet', 'swift'], touka: ['dashcd', 'powgain'], rize: ['vamp', 'ultgain'],
  yamori: ['tough', 'rage'], eto: ['skillcd', 'ultgain'], amon: ['tough', 'shield'], juuzou: ['swift', 'killpow'], arima: ['skillcd', 'second'],
  ayato: ['dashcd', 'ultgain'], nishiki: ['swift', 'gourmet'], haise: ['vamp', 'second'], mado: ['skillcd', 'killpow'], shinohara: ['tough', 'shield']
};
const RANK_AT = [0, 60, 150, 300, 500, 800];
const ROAD = [
  { at: 20, rc: 40 }, { at: 60, frame: 'blood' }, { at: 120, rc: 60 }, { at: 200, skin: 'crimson' }, { at: 300, rc: 80 },
  { at: 420, frame: 'mask' }, { at: 560, rc: 100 }, { at: 720, skin: 'azure' }, { at: 900, rc: 130 }, { at: 1100, frame: 'owl' },
  { at: 1350, rc: 160 }, { at: 1600, skin: 'gold' }, { at: 1900, rc: 200 }, { at: 2250, frame: 'king' }, { at: 2600, skin: 'void' }, { at: 3000, rc: 300 }
];
const KAG_SKINS = { crimson: ['#ff1f3d', 'rgba(255,31,61,0.3)'], azure: ['#3d7bff', 'rgba(90,150,255,0.3)'], gold: ['#ffc23d', 'rgba(255,200,70,0.3)'], void: ['#8a3dff', 'rgba(140,70,255,0.32)'] };
let PROG = (() => {
  const v = readJSON('ng_prog', null) || {};
  return { rc: Math.max(0, v.rc | 0), c: v.c && typeof v.c === 'object' ? v.c : {}, claimed: Array.isArray(v.claimed) ? v.claimed : [], frame: v.frame || '', skin: v.skin || '', at: v.at || 0 };
})();
function saveProg() {
  PROG.at = Date.now();
  store.set('ng_prog', JSON.stringify(PROG));
  try { scheduleCloudSave(); } catch (e) {}
}
const cp = id => PROG.c[id] || (PROG.c[id] = { lv: 1, tr: 0, hi: 0 });
const charLv = id => clamp((PROG.c[id] && PROG.c[id].lv) | 0 || 1, 1, PROG_MAX);
const charTr = id => Math.max(0, (PROG.c[id] && PROG.c[id].tr) | 0);
const totalTr = () => ROSTER.reduce((s, id) => s + charTr(id), 0);
const rankIdx = tr => { let i = 0; while (i + 1 < RANK_AT.length && tr >= RANK_AT[i + 1]) i++; return i; };
const rankName = (id, tr) => t('rank_' + facOf(id) + '_' + rankIdx(tr));
const perksAt = (id, lv) => (PERKS[id] || []).filter((_, i) => lv >= PERK_LV[i]);
const pk = k => !!(P && P.perks && P.perks.includes(k));
const ownedFrames = () => ROAD.filter((r, i) => r.frame && PROG.claimed.includes(i)).map(r => r.frame);
const ownedSkins = () => ROAD.filter((r, i) => r.skin && PROG.claimed.includes(i)).map(r => r.skin);
const roadReady = () => ROAD.some((r, i) => totalTr() >= r.at && !PROG.claimed.includes(i));
function upgradeChar(id) {
  const c = cp(id); if (c.lv >= PROG_MAX) return false;
  const cost = LV_COST[c.lv + 1];
  if (PROG.rc < cost) return false;
  PROG.rc -= cost; c.lv++;
  const np = PERK_LV.indexOf(c.lv);
  saveProg(); achCheck();
  banner(t('lvUpBanner', c.lv), np >= 0 ? t('perkNew') + ': ' + t('pk_' + PERKS[id][np]) : t('char_' + id), 2.4, true);
  return true;
}
function claimRoad(i) {
  const r = ROAD[i]; if (!r || PROG.claimed.includes(i) || totalTr() < r.at) return;
  PROG.claimed.push(i);
  if (r.rc) PROG.rc += r.rc;
  if (r.frame) PROG.frame = r.frame;
  if (r.skin) PROG.skin = r.skin;
  saveProg(); renderRoad(); renderProfBar(); renderCharProg();
}
/* бесконечный режим: враги сильнее от уровня твоего персонажа (в коопе — средний уровень) */
function endlessK() {
  if (S.lvl || S.pvp || !S.elv || S.elv <= 1) return { hp: 1, dmg: 1 };
  const k = S.elv - 1;
  return { hp: 1 + 0.08 * k, dmg: 1 + 0.06 * k };
}
const DIFF_TR = { easy: 0.6, normal: 1, hard: 1.25, nightmare: 1.5, insane: 1.8 };
/* Итог забега: трофеи и RC персонажу, за которого играл. kind: win | lose | pvpWin | pvpLose */
function awardRun(kind) {
  if (S.trDone) return S.trRes || null;
  S.trDone = true; S.trRes = null;
  if (!ME || !CHARS[ME.char]) return null;
  const id = ME.char, c = cp(id), tr0 = charTr(id), tax = Math.floor(tr0 / 100), dm = DIFF_TR[S.diff] || 1, lv = charLv(id);
  let d = 0, rc = 0;
  if (kind === 'win') {
    const extra = ((S.lvl && S.lvl.mods) || []).length + (S.objBonus || 0);
    d = Math.max(2, Math.round(8 * dm * (1 + 0.25 * extra)) - Math.floor(tax / 2));
    rc = Math.round((20 + 4 * (S.lvl ? chNum(S.lvl, S.fac) : 1)) * dm);
    if (S.choice === 'a') rc += 40;
    if (S.choice === 'b') d += 6;
  } else if (kind === 'lose') {
    if (S.lvl) {
      d = tr0 < 20 ? 0 : -Math.min(12, Math.round((1 + tax) * (S.diff === 'easy' ? 0.5 : 1)));
      rc = Math.round(Math.min(25, S.score / 10) * dm);
    } else {   // бесконечный: чем дальше прошёл, тем больше; на высоком ранге слабый забег уводит в минус
      const lk = 1 + 0.05 * (lv - 1);
      const perf = Math.min(30, Math.floor(S.score / 30) + (S.phase === 'survival' ? S.wave : 0));
      d = Math.round(perf * dm * lk) - (2 + tax);
      if (tr0 < 20) d = Math.max(d, 1);
      d = Math.max(d, -12);
      rc = Math.round(Math.min(70, S.score / 8 + (S.phase === 'survival' ? S.wave * 3 : 0)) * dm * (1 + 0.08 * (lv - 1)));
    }
  } else if (kind === 'pvpWin') { d = 8; rc = 25; }
  else { d = tr0 < 20 ? 0 : -3; rc = 10; }
  c.tr = Math.max(0, tr0 + d); c.hi = Math.max(c.hi | 0, c.tr); PROG.rc += Math.max(0, rc);
  const r0 = rankIdx(tr0), r1 = rankIdx(c.tr);
  saveProg(); achCheck();
  return (S.trRes = { id, d: c.tr - tr0, tr: c.tr, rc: Math.max(0, rc), up: r1 > r0, down: r1 < r0 });
}
function showTrophyRes(elId, res) {
  const el = $(elId); if (!el) return;
  el.hidden = !res; if (!res) return;
  el.className = 'tr-res' + (res.d > 0 ? ' up' : res.d < 0 ? ' down' : '');
  el.textContent = '';
  const a = document.createElement('b'); a.textContent = '🏆 ' + (res.d > 0 ? '+' : '') + res.d;
  const b = document.createElement('span'); b.textContent = t('char_' + res.id) + ': ' + res.tr + ' · ' + rankName(res.id, res.tr);
  const c = document.createElement('span'); c.className = 'rc'; c.textContent = '+' + res.rc + ' 🧬';
  el.append(a, b, c);
  if (res.up || res.down) { const d = document.createElement('em'); d.textContent = t(res.up ? 'rankUp' : 'rankDown', rankName(res.id, res.tr)); el.append(d); }
  if (roadReady()) { const e = document.createElement('em'); e.className = 'road'; e.textContent = t('roadReadyNote'); el.append(e); }
}

/* ---- мутации волн в бесконечном режиме: каждая волна — новое сочетание ---- */
const MUTS = {
  fast: { c: '#ffd166', g: '⚡' }, armored: { c: '#6fd3ff', g: '🛡' }, regen: { c: '#5ee08a', g: '✚' },
  explosive: { c: '#ff8a3d', g: '💣' }, splitter: { c: '#c084ff', g: '✂' }, berserk: { c: '#ff4d5e', g: '😡' }, blink: { c: '#e6dccb', g: '👻' }
};
const MUT_IDS = Object.keys(MUTS);
let bombs = [], jzFx = [];   // jzFx — взрыв и воронка ульты Джузо
function rollWaveMuts() {
  if (S.lvl || S.pvp) { S.muts = []; return; }
  const n = Math.min(3, 1 + (S.wave >= 4 ? 1 : 0) + (S.wave >= 9 ? 1 : 0) + ((S.elv || 1) >= 6 && S.wave >= 2 ? 1 : 0));
  const prev = S.muts || [];
  let pool = MUT_IDS.filter(m => !prev.includes(m));
  if (pool.length < n) pool = MUT_IDS.slice();
  const out = [];
  while (out.length < n && pool.length) { const i = (Math.random() * pool.length) | 0; out.push(pool.splice(i, 1)[0]); }
  S.muts = out;
}
const mutLine = () => (S.muts || []).map(m => MUTS[m].g + ' ' + t('mut_' + m)).join(' · ');
function applyMut(en) {
  if (S.lvl || S.pvp || !S.muts || !S.muts.length || en.mini) return;
  const ch = Math.min(0.85, 0.45 + 0.04 * S.wave + 0.02 * ((S.elv || 1) - 1));
  if (Math.random() > ch) return;
  const m = pick(S.muts); en.mut = [m];
  if (S.muts.length > 1 && S.wave >= 7 && Math.random() < 0.25) { const m2 = pick(S.muts.filter(x => x !== m)); if (m2) en.mut.push(m2); }
  for (const k of en.mut) {
    if (k === 'fast') { en.spd *= 1.45; en.hp *= 0.85; }
    else if (k === 'armored') { en.hp *= 1.9; }
    else if (k === 'blink') en.blinkT = rand(2.5, 4.5);
  }
  en.max = en.hp;
}
const hasMut = (e, k) => !!(e.mut && e.mut.includes(k));
function updateMuts(e, dt, T, d) {
  if (!e.mut) return;
  if (hasMut(e, 'regen') && e.hurt <= 0) { e.regT = (e.regT || 0) + dt; if (e.regT > 1.5 && e.hp < e.max) e.hp = Math.min(e.max, e.hp + e.max * 0.05 * dt); }
  if (e.hurt > 0) e.regT = 0;
  if (hasMut(e, 'berserk') && !e.rage && e.hp < e.max * 0.5) { e.rage = true; e.spd *= 1.5; e.dmg *= 1.4; floatText(t('mutRage'), e.x, e.y - 120, '#ff4d5e', 15); }
  if (hasMut(e, 'blink')) {
    e.blinkT -= dt;
    if (e.blinkT <= 0 && d > 200 && d < 900) {
      const a = rand(0, TAU), nx = T.x + Math.cos(a) * 150, ny = T.y + Math.sin(a) * 150;
      if (freeAt(nx, ny, e.r)) { burst(e.x, e.y - 40, 12, ['#e6dccb', '#9aa0b4'], 180, 2, 4, 0.2, 0.5); e.x = nx; e.y = ny; burst(nx, ny - 40, 12, ['#e6dccb', '#9aa0b4'], 180, 2, 4, 0.2, 0.5); e.op = 0.3; }
      e.blinkT = rand(3.5, 5.5);
    }
  }
}
function mutOnDeath(e) {
  if (!e.mut) return;
  if (hasMut(e, 'explosive')) { bombs.push({ x: e.x, y: e.y, t: 0.75, dmg: Math.max(8, e.dmg * 1.3) }); addRing(e.x, e.y, 110, '255,138,61', 0.75); }
  if (hasMut(e, 'splitter')) {
    for (let i = 0; i < 2; i++) {
      const a = rand(0, TAU), x = e.x + Math.cos(a) * 26, y = e.y + Math.sin(a) * 26;
      if (!freeAt(x, y, 10)) continue;
      const hp = e.max * 0.32;
      enemies.push({ id: uid++, type: e.type, x, y, r: 10, hp, max: hp, spd: e.spd * 1.3, dmg: e.dmg * 0.6, state: 'move', t: 0, a: 0, walk: rand(0, 9), hurt: 0, op: 1, kx: Math.cos(a) * 200, ky: Math.sin(a) * 200, cd: rand(0.6, 1.2), strafe: 1, mini: true });
    }
  }
}
function updateBombs(dt) {
  for (let i = bombs.length - 1; i >= 0; i--) {
    const b = bombs[i]; b.t -= dt;
    if (b.t > 0) continue;
    bombs.splice(i, 1);
    burst(b.x, b.y - 20, 26, ['#ff8a3d', '#ffd166', '#d61f33'], 320, 2, 5, 0.3, 0.7); S.shake = Math.max(S.shake, 8);
    for (const pl of alivePlayers()) if (Math.hypot(pl.x - b.x, pl.y - b.y) < 110 + pl.r) hurtPlayer(b.dmg, b.x, b.y, pl);
  }
}
function drawMutAura(e) {
  if (!e.mut) return;
  e.mut.forEach((k, i) => {
    const pl = 0.5 + 0.5 * Math.sin(S.time * 5 + i);
    ctx.strokeStyle = MUTS[k].c; ctx.globalAlpha = 0.45 + pl * 0.4; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.ellipse(e.x, e.y, 24 + i * 6, 9 + i * 2, 0, 0, TAU); ctx.stroke();
  });
  ctx.globalAlpha = 1;
}
function drawMutGlyphs(e) {
  if (!e.mut) return;
  ctx.font = '13px system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(e.mut.map(k => MUTS[k].g).join(''), e.x, e.y - 112);
}
/* эффекты ульт с листов: что рисовать на земле (сначала / потом) и сверху */
const CFX = {
  b: { ground: ['b_beam', 'b_crater'], top: 'b_orb', add: true },
  q: { ground: ['q_impact', 'q_impact'] },
  n: { ground: ['n_ring', 'n_ring'] },
  p: { ground: ['p_crater', 'p_crater'] }
};
function fxPush(k) { if (!CSHEETS[k] || !CSHEETS[k].ready) return; jzFx.push({ x: P.x, y: P.y, t: 0, k }); emit('jz', Math.round(P.x), Math.round(P.y), k); }
function drawJzFx(top) {
  for (let i = jzFx.length - 1; i >= 0; i--) {
    const f = jzFx[i];
    if (CFX[f.k]) {
      const X = CFX[f.k], img = CSHEETS[f.k].img;
      if (!top) {
        const G = (ATLAS[f.t < 0.9 ? X.ground[0] : X.ground[1]] || [])[0], a = f.t < 4 ? 1 : clamp(5 - f.t, 0, 1);
        if (G) { ctx.save(); ctx.globalAlpha = a * 0.9; ctx.translate(f.x, f.y); ctx.scale(1.4, 0.7); ctx.drawImage(img, G[0], G[1], G[2], G[3], -G[2] / 2, -G[3] * 0.6, G[2], G[3]); ctx.restore(); }
      } else if (X.top && f.t < 0.6) {
        const k = f.t / 0.6, G = ATLAS[X.top] && ATLAS[X.top][0];
        if (G) { ctx.save(); ctx.globalAlpha = 1 - k * k; if (X.add) ctx.globalCompositeOperation = 'lighter'; ctx.translate(f.x, f.y - 40); const sc = 1.2 + k * 0.9; ctx.drawImage(img, G[0], G[1], G[2], G[3], -G[2] / 2 * sc, -G[3] / 2 * sc, G[2] * sc, G[3] * sc); ctx.restore(); }
      }
      continue;
    }
    if (f.k === 'a') {   // Арима
      if (!top) {
        const F = (f.t < 0.9 ? ATLAS.a_impact : ATLAS.a_crater) || [], G = F[0], a = f.t < 4 ? 1 : clamp(5 - f.t, 0, 1);
        if (G) { ctx.save(); ctx.globalAlpha = a * 0.9; ctx.translate(f.x, f.y); ctx.scale(1.3, 0.66); ctx.drawImage(arImg, G[0], G[1], G[2], G[3], -G[2] / 2, -G[3] / 2, G[2], G[3]); ctx.restore(); }
      } else if (f.t < 0.6) {
        const k = f.t / 0.6, G = ATLAS.a_orb && ATLAS.a_orb[0];
        if (G) { ctx.save(); ctx.globalAlpha = 1 - k * k; ctx.globalCompositeOperation = 'lighter'; ctx.translate(f.x, f.y - 40); const sc = 1.2 + k * 0.9; ctx.drawImage(arImg, G[0], G[1], G[2], G[3], -G[2] / 2 * sc, -G[3] / 2 * sc, G[2] * sc, G[3] * sc); ctx.restore(); }
      }
      continue;
    }
    if (!top) {   // воронка на земле
      const a = f.t < 4 ? 1 : clamp(5 - f.t, 0, 1), F = ATLAS.j_crater && ATLAS.j_crater[0];
      if (F) { ctx.save(); ctx.globalAlpha = a * 0.9; ctx.translate(f.x, f.y); ctx.scale(1.25, 0.62); ctx.drawImage(jzImg, F[0], F[1], F[2], F[3], -F[2] / 2, -F[3] / 2, F[2], F[3]); ctx.restore(); }
    } else if (f.t < 0.7) {   // взрыв кагуне
      const k = f.t / 0.7, F = ATLAS.j_fin && ATLAS.j_fin[0];
      if (F) { ctx.save(); ctx.globalAlpha = 1 - k * k; ctx.translate(f.x, f.y - 30); const sc = 1.1 + k * 0.6; ctx.drawImage(jzImg, F[0], F[1], F[2], F[3], -F[2] / 2 * sc, -F[3] * 0.62 * sc, F[2] * sc, F[3] * sc); ctx.restore(); }
    }
  }
}
function drawBombs() {
  for (const b of bombs) {
    const k = 1 - b.t / 0.75;
    ctx.fillStyle = 'rgba(255,138,61,' + (0.12 + k * 0.25) + ')';
    ctx.beginPath(); ctx.ellipse(b.x, b.y, 110 * (0.5 + k * 0.5), 60 * (0.5 + k * 0.5), 0, 0, TAU); ctx.fill();
  }
}

/* ================= настройки, клавиши, геймпад =================
   Всё хранится в ng_settings. Клавиши — по физическому коду (KeyW…), поэтому работают в любой раскладке. */
const KEY_ACTIONS = ['up', 'down', 'left', 'right', 'atk', 'dash', 'ult', 'shot', 'leap', 'spin', 'turnL', 'turnR', 'view', 'mute', 'pause'];
const KEY_DEFAULTS = {
  up: ['KeyW', 'ArrowUp'], down: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'],
  atk: ['KeyJ', 'KeyK'], dash: ['ShiftLeft', 'KeyL'], ult: ['Space', 'KeyE'],
  shot: ['KeyQ', 'Digit1'], leap: ['KeyR', 'Digit2'], spin: ['KeyF', 'Digit3'],
  turnL: ['ArrowLeft', ''], turnR: ['ArrowRight', ''], view: ['KeyV', ''], mute: ['KeyM', ''], pause: ['Escape', 'KeyP']
};
/* Кнопки геймпада (стандартная раскладка Xbox): 0 A, 1 B, 2 X, 3 Y, 4 LB, 5 RB, 6 LT, 7 RT, 8 View/Back, 9 Menu/Start, 12–15 крестовина */
const PAD_ACTIONS = ['atk', 'dash', 'ult', 'shot', 'leap', 'spin', 'view', 'pause'];
const PAD_DEFAULTS = { atk: [2, 7], dash: [0, -1], ult: [3, -1], shot: [4, -1], leap: [5, -1], spin: [6, -1], view: [8, -1], pause: [9, -1] };
const PAD_NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'L3', 'R3', '↑', '↓', '←', '→', 'Home'];
const SET_DEFAULTS = { music: 0.8, sfx: 0.8, shake: true, dmgNums: true, minimap: true, assist: true, mouse: 1, touch: 1, pad: 1, rumble: true };
const SET = (() => {
  const v = readJSON('ng_settings', {}) || {};
  const o = Object.assign({}, SET_DEFAULTS, v);
  o.keys = {}; o.padKeys = {};
  for (const a of KEY_ACTIONS) o.keys[a] = (v.keys && Array.isArray(v.keys[a]) ? v.keys[a] : KEY_DEFAULTS[a]).slice(0, 2).concat(['', '']).slice(0, 2);
  for (const a of PAD_ACTIONS) o.padKeys[a] = (v.padKeys && Array.isArray(v.padKeys[a]) ? v.padKeys[a] : PAD_DEFAULTS[a]).slice(0, 2).concat([-1, -1]).slice(0, 2);
  return o;
})();
function saveSettings() { try { localStorage.setItem('ng_settings', JSON.stringify(SET)); } catch (e) {} }
const kIs = (code, a) => !!code && SET.keys[a].includes(code);
const kHeld = a => SET.keys[a].some(c => c && keys[c]);
const shakeAmt = () => (SET.shake && !reduceMotion ? S.shake : 0);
function keyLabel(code) {
  if (!code) return '—';
  const m = { Space: t('kSpace'), Escape: 'Esc', ShiftLeft: 'Shift', ShiftRight: 'Shift R', ControlLeft: 'Ctrl', ControlRight: 'Ctrl R', AltLeft: 'Alt', AltRight: 'Alt R', Enter: 'Enter', Backspace: '⌫', Tab: 'Tab',
    ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', CapsLock: 'Caps', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' };
  if (m[code]) return m[code];
  let r = /^Key([A-Z])$/.exec(code); if (r) return r[1];
  r = /^Digit(\d)$/.exec(code); if (r) return r[1];
  r = /^Numpad(.+)$/.exec(code); if (r) return 'Num ' + r[1];
  return code;
}
const PAD_NAMES_PS = ['✕', '○', '□', '△', 'L1', 'R1', 'L2', 'R2', 'Create', 'Options', 'L3', 'R3', '↑', '↓', '←', '→', 'PS', 'Touch'];
const isPS = id => /054c|dualsense|dualshock|playstation|wireless controller|ps[345]/i.test(id || '');
function padStyleId() { return PAD.on ? PAD.id : LOC.padId || ''; }
const padLabel = (i, id) => i < 0 ? '—' : (isPS(id === undefined ? padStyleId() : id) ? PAD_NAMES_PS : PAD_NAMES)[i] || ('B' + i);
const padNiceName = id => isPS(id) ? (/dualshock|05c4|09cc/i.test(id) ? 'DualShock 4' : 'DualSense') : String(id || '').replace(/\s*\(.*$/, '').slice(0, 32) || 'Gamepad';

/* ---- геймпад: опрос каждый кадр ---- */
const PAD = { on: false, idx: -1, id: '', lx: 0, ly: 0, rx: 0, ry: 0, prev: [], held: {}, aim: null, atk: false, navT: 0 };
const dz = v => Math.abs(v) < 0.2 ? 0 : (v - Math.sign(v) * 0.2) / 0.8;
function padRumble(ms, strong, idx) {
  if (idx === undefined) { if (!PAD.on) return; idx = PAD.idx; }
  if (!SET.rumble || idx < 0) return;
  try { const g = navigator.getGamepads()[idx]; const va = g && g.vibrationActuator; if (va && va.playEffect) va.playEffect('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: strong * 0.6 }); } catch (e) {}
}
let padCapture = null;   // перебинд кнопки геймпада: { action, slot }
/* Геймпадов может быть несколько. Каждому при первом нажатии задаём роль: p1 — «это я», p2 — второй игрок на этом экране. */
const PADROLE = {};            // ключ «индекс|id» → 'p1' | 'p2'
let padAsk = null;             // открытый вопрос «это второй игрок?»
const padKeyOf = g => g.index + '|' + g.id;
const padsNow = () => { try { return [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(g => g && g.connected); } catch (e) { return []; } };
const canLocal2 = () => !NET.role && !S.pvp;
const padBtns = g => g.buttons.map(x => !!x && (x.pressed || x.value > 0.5));
function pollPad(dt) {
  const all = padsNow();
  // перебинд — с любого геймпада
  if (padCapture) {
    for (const g of all) {
      const b = padBtns(g), pr = g.index === PAD.idx ? PAD.prev : g.index === LOC.idx ? LOC.prev : (g._pr || []);
      if (g.index === PAD.idx) PAD.prev = b; else if (g.index === LOC.idx) LOC.prev = b;
      const i = b.findIndex((x, k) => x && !pr[k]);
      if (i >= 0) { const { action, slot } = padCapture; padCapture = null; for (const a of PAD_ACTIONS) SET.padKeys[a] = SET.padKeys[a].map(v => v === i ? -1 : v); SET.padKeys[action][slot] = i; saveSettings(); renderBinds(); return; }
    }
    return;
  }
  // новый геймпад: спрашиваем, чей он (в онлайне и PvP второго игрока на экране нет — сразу «я»)
  for (const g of all) {
    const k = padKeyOf(g);
    if (PADROLE[k]) continue;
    if (!canLocal2()) { PADROLE[k] = 'p1'; continue; }
    if (!padAsk) openPadAsk(g);
  }
  if (padAsk) {
    const g = all.find(x => padKeyOf(x) === padAsk.key);
    if (!g) { closePadAsk(null); return; }
    const b = padBtns(g), pr = padAsk.prev, down = i => b[i] && !pr[i]; padAsk.prev = b;
    const lx = dz(g.axes[0] || 0), fl = Math.abs(lx) > 0.6 && !padAsk.flick;
    padAsk.flick = Math.abs(lx) > 0.6 ? true : Math.abs(lx) < 0.3 ? false : padAsk.flick;
    if (down(14) || down(15) || down(12) || down(13) || fl) { padAsk.focus = 1 - padAsk.focus; renderPadAsk(); }
    if (down(0)) closePadAsk(padAsk.focus === 1 ? 'p2' : 'p1');
    else if (down(1)) closePadAsk('p1');
    return;
  }
  const g1 = all.find(g => PADROLE[padKeyOf(g)] === 'p1') || null;
  const g2 = all.find(g => PADROLE[padKeyOf(g)] === 'p2') || null;
  pollPad2(g2, dt);
  pollPad1(g1, dt);
}
function pollPad1(g, dt) {
  if (!g) { if (PAD.on) { PAD.on = false; PAD.idx = -1; renderPadStatus(); } PAD.lx = PAD.ly = PAD.rx = PAD.ry = 0; PAD.aim = null; PAD.atk = false; return; }
  if (!PAD.on || PAD.id !== g.id || PAD.idx !== g.index) { PAD.on = true; PAD.id = g.id; PAD.idx = g.index; PAD.prev = padBtns(g); renderPadStatus(); renderBinds(); }
  const b = g.buttons.map(x => x && (x.pressed || x.value > 0.5)), prev = PAD.prev;
  const down = i => b[i] && !prev[i];
  PAD.prev = b;
  PAD.lx = dz(g.axes[0] || 0); PAD.ly = dz(g.axes[1] || 0); PAD.rx = dz(g.axes[2] || 0); PAD.ry = dz(g.axes[3] || 0);
  // в игре крестовина тоже ходит
  if (S.mode === 'play' && !QTE) { if (b[12]) PAD.ly = -1; if (b[13]) PAD.ly = 1; if (b[14]) PAD.lx = -1; if (b[15]) PAD.lx = 1; }
  const pa = a => SET.padKeys[a].some(i => i >= 0 && down(i));
  const ph = a => SET.padKeys[a].some(i => i >= 0 && b[i]);
  // QTE
  if (QTE) {
    if (down(12)) qteInput('up'); if (down(13)) qteInput('down'); if (down(14)) qteInput('left'); if (down(15)) qteInput('right');
    const m = Math.hypot(PAD.lx, PAD.ly);
    if (m > 0.7 && !PAD.flick) { PAD.flick = true; qteInput(Math.abs(PAD.lx) > Math.abs(PAD.ly) ? (PAD.lx > 0 ? 'right' : 'left') : (PAD.ly > 0 ? 'down' : 'up')); } else if (m < 0.3) PAD.flick = false;
    if ([0, 1, 2, 3, 7].some(down)) qteInput('mash');
    return;
  }
  // заставка
  if (CUT && !$('cutChoice').hidden) { if (down(14) || down(15)) { CUT.choiceF = 1 - CUT.choiceF; cutChoiceFocus(); } if (down(0)) cutChoose(CUT.choiceF); return; }
  if (CUT && !CUT.waiting && !CUT.inQte) { if (down(0) || down(2)) cutNext(); if (down(1) || down(9)) { cutFinish(); } return; }
  if (S.mode === 'play') {
    PAD.atk = ph('atk');
    if (pa('atk')) act('atk');
    if (pa('dash')) act('dash');
    if (pa('ult')) act('ult');
    if (pa('shot')) act('shot');
    if (pa('leap')) act('leap');
    if (pa('spin')) act('spin');
    if (pa('view')) setView(view === 'fp' ? 'top' : 'fp');
    if (pa('pause')) togglePause();
    const rm = Math.hypot(PAD.rx, PAD.ry);
    if (view === 'fp' && ME) { if (Math.abs(PAD.rx) > 0) ME.yaw = myYaw() + PAD.rx * 3.2 * SET.pad * dt; PAD.aim = null; }
    else PAD.aim = rm > 0.35 ? Math.atan2(PAD.ry, PAD.rx) : null;
    return;
  }
  PAD.atk = false; PAD.aim = null;
  if (S.mode === 'pause' && pa('pause')) { togglePause(); return; }
  // меню: крестовина / стик двигают фокус, A — нажать, B — назад
  PAD.navT -= dt;
  let dir = null;
  if (down(12)) dir = 'up'; else if (down(13)) dir = 'down'; else if (down(14)) dir = 'left'; else if (down(15)) dir = 'right';
  else if (PAD.navT <= 0 && Math.hypot(PAD.lx, PAD.ly) > 0.6) dir = Math.abs(PAD.lx) > Math.abs(PAD.ly) ? (PAD.lx > 0 ? 'right' : 'left') : (PAD.ly > 0 ? 'down' : 'up');
  if (dir) { PAD.navT = 0.22; padNav(dir); }
  if (down(0)) { const el = document.activeElement; if (el && el !== document.body && el.click) el.click(); else padNav('down'); }
  if (down(1)) padBack();
}

/* ---- второй игрок на этом экране (свой геймпад) ----
   Устроен как напарник из онлайна: игрок с remote=true, только input заполняет не сеть, а его геймпад. */
const LOC = { on: false, idx: -1, padId: '', char: null, prev: [], flick: false, game: false, fpBack: false, navT: 0 };
const localP2 = () => players.find(p => p.local);
function p2Chars() { return ROSTER.filter(id => CHARS[id] && !CHARS[id].soon && unlocked.includes(id)); }
function p2DefaultChar() {
  const list = p2Chars(), f = facOf(selected);
  return list.find(id => id !== selected && CHARS[id].fac === f) || list.find(id => id !== selected) || selected;
}
function setTextEl(id, v) { const el = $(id); if (el) el.textContent = v; }
function openPadAsk(g) {
  padAsk = { key: padKeyOf(g), idx: g.index, id: g.id, focus: device === 'phone' ? 0 : 1, prev: padBtns(g), flick: false, pausedByAsk: false };
  if (S.mode === 'play' && !NET.inGame) { togglePause(); padAsk.pausedByAsk = true; }
  renderPadAsk(); $('padAsk').hidden = false;
}
function renderPadAsk() {
  if (!padAsk) return;
  setTextEl('padAskName', padNiceName(padAsk.id));
  const ps = isPS(padAsk.id);
  setTextEl('padAskHint', t('padAskHint').replace('{A}', ps ? '✕' : 'A').replace('{B}', ps ? '○' : 'B'));
  $('padAskMe').classList.toggle('on', padAsk.focus === 0); $('padAskP2').classList.toggle('on', padAsk.focus === 1);
}
function closePadAsk(role) {
  const a = padAsk; padAsk = null; $('padAsk').hidden = true;
  if (!a) return;
  if (role === 'p2') { for (const k in PADROLE) if (PADROLE[k] === 'p2') PADROLE[k] = 'p1'; }
  if (role) PADROLE[a.key] = role;
  if (role === 'p2') { setLocal2(true, a.idx, a.id); LOC.prev = a.prev; }
  else if (role === 'p1') banner(t('padConnected'), padNiceName(a.id), 1.6, true);
  if (a.pausedByAsk && S.mode === 'pause') togglePause();
  renderPadStatus();
}
function setLocal2(on, idx, id) {
  if (on) {
    const first = !LOC.on;
    Object.assign(LOC, { on: true, idx, padId: id, prev: [] });
    if (!LOC.char || !p2Chars().includes(LOC.char)) LOC.char = p2DefaultChar();
    if (first) banner(t('p2Joined'), t('p2JoinedSub'), 2.6, true);
    if (['play', 'pause'].includes(S.mode) && canLocal2() && ME && ME.visible && !localP2()) addLocalP2(true);
    padRumble(220, 0.6, idx);
  } else {
    Object.assign(LOC, { on: false, idx: -1, padId: '' });
    for (const k in PADROLE) if (PADROLE[k] === 'p2') delete PADROLE[k];
    const pl = localP2();
    if (pl) { players = players.filter(p => p !== pl); LOC.game = false; if (LOC.fpBack) { LOC.fpBack = false; setView('fp'); } }
  }
  renderP2Box();
}
function addLocalP2(midGame) {
  const G = makePlayer(ME.x + 60, ME.y, LOC.char || p2DefaultChar(), 'l2', { lv: charLv(LOC.char || p2DefaultChar()) });
  G.remote = true; G.local = true; G.name = t('p2Name'); G.input = { mx: 0, my: 0, ds: 0, us: 0, as: 0, qs: 0, rs: 0, fs: 0, atk: false };
  collideCircle(G);
  players.push(G); LOC.game = true;
  if (view === 'fp') { LOC.fpBack = true; view = 'top'; document.body.dataset.view = 'top'; if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} } if (midGame) setTimeout(() => banner(t('p2NoFp'), '', 2.2, true), 2700); }
  return G;
}
function cycleP2Char(d) {
  const list = p2Chars(); if (!list.length) return;
  let i = list.indexOf(LOC.char); i = (i + d + list.length) % list.length; LOC.char = list[i];
  renderP2Box();
}
function renderP2Box() {
  const box = $('p2Box'); if (!box) return;
  box.hidden = !LOC.on;
  if (!LOC.on) return;
  const ps = isPS(LOC.padId), connected = LOC.idx >= 0 && padsNow().some(g => g.index === LOC.idx);
  setTextEl('p2Pad', '🎮 ' + padNiceName(LOC.padId) + (connected ? '' : ' · ' + t('p2PadOff')));
  setTextEl('p2Hint', t('p2Hint').replace('{L}', ps ? 'L1' : 'LB').replace('{R}', ps ? 'R1' : 'RB'));
  const wrap = $('p2Chars'); wrap.textContent = '';
  for (const id of p2Chars()) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'p2-chip' + (id === LOC.char ? ' on' : '');
    b.textContent = t('char_' + id); b.setAttribute('aria-pressed', String(id === LOC.char)); b.dataset.fac = CHARS[id].fac;
    b.addEventListener('click', () => { LOC.char = id; renderP2Box(); });
    wrap.append(b);
  }
}
function pollPad2(g, dt) {
  const pl = localP2();
  if (!g) {
    if (LOC.on && LOC.idx >= 0) { LOC.idx = -1; renderP2Box(); renderPadStatus(); banner(t('p2PadOffBanner'), '', 2, true); }
    if (pl) Object.assign(pl.input, { mx: 0, my: 0, atk: false, aim: undefined });
    return;
  }
  if (!LOC.on) setLocal2(true, g.index, g.id);
  if (LOC.idx !== g.index || LOC.padId !== g.id) { LOC.idx = g.index; LOC.padId = g.id; LOC.prev = padBtns(g); renderPadStatus(); }
  const b = padBtns(g), prev = LOC.prev;
  const down = i => b[i] && !prev[i];
  LOC.prev = b;
  let mx = dz(g.axes[0] || 0), my = dz(g.axes[1] || 0);
  const rx = dz(g.axes[2] || 0), ry = dz(g.axes[3] || 0);
  const pa = a => SET.padKeys[a].some(i => i >= 0 && down(i));
  const ph = a => SET.padKeys[a].some(i => i >= 0 && b[i]);
  if (QTE) {   // второй тоже помогает в QTE
    if (down(12)) qteInput('up'); if (down(13)) qteInput('down'); if (down(14)) qteInput('left'); if (down(15)) qteInput('right');
    const m = Math.hypot(mx, my);
    if (m > 0.7 && !LOC.flick) { LOC.flick = true; qteInput(Math.abs(mx) > Math.abs(my) ? (mx > 0 ? 'right' : 'left') : (my > 0 ? 'down' : 'up')); } else if (m < 0.3) LOC.flick = false;
    if ([0, 1, 2, 3, 7].some(down)) qteInput('mash');
    return;
  }
  if (CUT && !CUT.waiting && !CUT.inQte) { if (down(0) || down(2)) cutNext(); if (down(9)) cutFinish(); return; }
  if (S.mode === 'play' && pl) {
    if (b[12]) my = -1; if (b[13]) my = 1; if (b[14]) mx = -1; if (b[15]) mx = 1;
    const I = pl.input;
    I.mx = mx; I.my = my;
    I.aim = Math.hypot(rx, ry) > 0.35 ? Math.atan2(ry, rx) : undefined;   // без правого стика — автонаводка на ближнего
    I.atk = ph('atk');
    if (pa('atk')) I.as++;
    if (pa('dash')) I.ds++;
    if (pa('ult')) I.us++;
    if (pa('shot')) I.qs++;
    if (pa('leap')) I.rs++;
    if (pa('spin')) I.fs++;
    if (pa('pause')) togglePause();
    return;
  }
  if (S.mode === 'pause' && pa('pause')) { togglePause(); return; }
  if (S.mode === 'menu' && !$('scrMenu').hidden) {   // в меню: свой персонаж — LB/RB или крестовина ◀ ▶
    LOC.navT -= dt;
    let d = 0;
    if (down(4) || down(14)) d = -1; else if (down(5) || down(15)) d = 1;
    else if (LOC.navT <= 0 && Math.abs(mx) > 0.6) d = mx > 0 ? 1 : -1;
    if (d) { LOC.navT = 0.25; cycleP2Char(d); }
  }
}
/* камера: при двоих на экране — посередине, и разойтись дальше краёв экрана нельзя */
function camTarget() {
  const pl = LOC.game && localP2();
  if (!pl || !ME.visible) return { x: ME.x, y: ME.y - 40 };
  return { x: (ME.x + pl.x) / 2, y: (ME.y + pl.y) / 2 - 40 };
}
function tetherLocal() {
  const pl = LOC.game && localP2(); if (!pl || !ME.visible || S.mode !== 'play') return;
  const lim = { x: Math.max(200, VW / ZOOM - 140), y: Math.max(160, VH / ZOOM - 240) };
  for (const k of ['x', 'y']) {
    const d = pl[k] - ME[k], m = lim[k];
    if (Math.abs(d) <= m) continue;
    const ex = (Math.abs(d) - m) * Math.sign(d);
    // тянем того, кто убегает; упавшего не двигаем
    if (pl.down) ME[k] += ex; else if (ME.down) pl[k] -= ex; else { pl[k] -= ex / 2; ME[k] += ex / 2; }
  }
}
function padFocusables() {
  const scr = [...document.querySelectorAll('.screen')].find(s => !s.hidden);
  if (!scr) return [];
  const gear = $('settingsBtn');
  return [...scr.querySelectorAll('button, a.btn, input, select')].concat(gear && !gear.classList.contains('hide') ? [gear] : []).filter(el => !el.disabled && el.offsetParent !== null && !el.closest('[hidden]'));
}
function padNav(dir) {
  const list = padFocusables(); if (!list.length) return;
  const cur = document.activeElement;
  if (!list.includes(cur)) { list[0].focus(); return; }
  if (cur.type === 'range' && (dir === 'left' || dir === 'right')) { cur.value = +cur.value + (dir === 'right' ? 1 : -1) * (+cur.step || 0.1); cur.dispatchEvent(new Event('input', { bubbles: true })); return; }
  const r0 = cur.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2;
  let best = null, bs = Infinity;
  for (const el of list) {
    if (el === cur) continue;
    const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, dx = x - cx, dy = y - cy;
    const ok = dir === 'up' ? dy < -4 : dir === 'down' ? dy > 4 : dir === 'left' ? dx < -4 : dx > 4;
    if (!ok) continue;
    const main = dir === 'up' || dir === 'down' ? Math.abs(dy) : Math.abs(dx), side = dir === 'up' || dir === 'down' ? Math.abs(dx) : Math.abs(dy);
    const sc = main + side * 2.2;
    if (sc < bs) { bs = sc; best = el; }
  }
  if (best) { best.focus(); best.scrollIntoView({ block: 'nearest' }); }
}
function padBack() {
  if (padAsk) { closePadAsk('p1'); return; }
  const open = [...document.querySelectorAll('.screen')].find(s => !s.hidden);
  if (!open) return;
  const back = { scrSettings: 'setBackBtn', scrAch: 'achBackBtn', scrStory: 'storyBackBtn', scrOnline: 'onlineBackBtn', scrPause: 'resumeBtn', scrReset: 'resetNoBtn', scrRoad: 'roadBackBtn' }[open.id];
  if (back && $(back)) $(back).click();
}

/* ---- экран настроек ---- */
let setBackTo = 'scrMenu', keyCapture = null;
function openSettings(from) {
  setBackTo = from || 'scrMenu';
  const inMenu = S.mode === 'menu';   // профиль и сброс — только из меню, не посреди забега
  $('setProfile').hidden = $('setDanger').hidden = !inMenu; $('setMenuOnly').hidden = inMenu;
  renderSettings(); showScreen('scrSettings');
}
function renderSettings() {
  for (const k of ['music', 'sfx', 'mouse', 'touch', 'pad']) { const el = $('set_' + k); if (el) { el.value = SET[k]; const o = $('set_' + k + '_v'); if (o) o.textContent = k === 'music' || k === 'sfx' ? Math.round(SET[k] * 100) + '%' : '×' + (+SET[k]).toFixed(1); } }
  for (const k of ['shake', 'dmgNums', 'minimap', 'assist', 'rumble']) { const el = $('set_' + k); if (el) el.checked = !!SET[k]; }
  const ms = $('set_muted'); if (ms) ms.checked = !SND.muted;
  renderBinds(); renderPadStatus();
}
function renderBinds() {
  const kl = $('keyList'); if (kl) {
    kl.textContent = '';
    for (const a of KEY_ACTIONS) {
      const row = document.createElement('div'); row.className = 'bind-row';
      const nm = document.createElement('span'); nm.textContent = t('act_' + a);
      row.append(nm);
      for (let s = 0; s < 2; s++) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'bind';
        const cap = keyCapture && keyCapture.action === a && keyCapture.slot === s;
        b.textContent = cap ? t('bindPress') : keyLabel(SET.keys[a][s]);
        if (cap) b.classList.add('wait');
        b.addEventListener('click', () => { keyCapture = { action: a, slot: s }; renderBinds(); });
        row.append(b);
      }
      kl.append(row);
    }
  }
  const pl = $('padList'); if (pl) {
    pl.textContent = '';
    for (const a of PAD_ACTIONS) {
      const row = document.createElement('div'); row.className = 'bind-row';
      const nm = document.createElement('span'); nm.textContent = t('act_' + a);
      row.append(nm);
      for (let s = 0; s < 2; s++) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'bind';
        const cap = padCapture && padCapture.action === a && padCapture.slot === s;
        b.textContent = cap ? t('bindPad') : padLabel(SET.padKeys[a][s]);
        if (cap) b.classList.add('wait');
        b.addEventListener('click', () => { padCapture = { action: a, slot: s }; renderBinds(); });
        row.append(b);
      }
      pl.append(row);
    }
  }
}
function renderPadStatus() {
  const el = $('padStatus'); if (!el) return;
  const all = padsNow();
  const lines = all.map(g => '🎮 ' + padNiceName(g.id) + ' — ' + t(PADROLE[padKeyOf(g)] === 'p2' ? 'padRoleP2' : PADROLE[padKeyOf(g)] === 'p1' ? 'padRoleP1' : 'padRoleAsk'));
  el.textContent = lines.length ? lines.join('\n') : t('padOff');
  el.classList.toggle('on', lines.length > 0);
  const ra = $('padReask'); if (ra) ra.hidden = !all.length;
  setTextEl('padHintTxt', t('padHint').replace(/\{A\}/g, padLabel(0)).replace(/\{B\}/g, padLabel(1)));
  renderP2Box();
}
/* Нажатие клавиши, пока ждём перебинд. true — клавиша съедена. */
function captureKey(e) {
  if (!keyCapture) return false;
  e.preventDefault();
  const { action, slot } = keyCapture; keyCapture = null;
  if (e.code === 'Escape' && !(action === 'pause' && slot === 0)) { renderBinds(); return true; }   // Esc — отмена
  if (e.code === 'Backspace' || e.code === 'Delete') SET.keys[action][slot] = '';
  else {
    for (const a of KEY_ACTIONS) {   // клавиша была у другого действия — снимаем её там (кроме пар «влево/поворот» по умолчанию)
      if (a === action) continue;
      const pair = (action === 'left' && a === 'turnL') || (action === 'turnL' && a === 'left') || (action === 'right' && a === 'turnR') || (action === 'turnR' && a === 'right');
      if (!pair) SET.keys[a] = SET.keys[a].map(c => c === e.code ? '' : c);
    }
    SET.keys[action][slot] = e.code;
  }
  saveSettings(); renderBinds(); refreshCtrlHints();
  return true;
}
function refreshCtrlHints() {
  // подсказки Q/R/F на HUD — по текущим клавишам
  const m = { shot: 'sk_shot', leap: 'sk_leap', spin: 'sk_spin' };
  for (const a in m) { const li = $(m[a]); if (li && li.children[0]) li.children[0].textContent = keyLabel(SET.keys[a][0]); }
}


/* ================= уровни =================
   Уровень = 10 волн гулей и CCG (волна кончается, когда перебиты все её враги), потом босс.
   Победа над боссом открывает его как персонажа. После всех уровней открывается бесконечный режим. */
const LEVELS = [
  { id: 1, boss: 'tsukiyama', bossCcg: 'tsukiyama', unlock: 'tsukiyama', waves: 10, mul: 1.0, bossHp: 420 },
  { id: 2, boss: 'touka', bossCcg: 'touka', unlock: 'touka', waves: 10, mul: 1.25, bossHp: 520 },
  { id: 3, boss: 'rize', bossCcg: 'rize', unlock: 'rize', waves: 10, mul: 1.5, bossHp: 640 },
  { id: 4, boss: 'juuzou', bossCcg: 'kaneki', unlock: 'juuzou', waves: 10, mul: 1.7, bossHp: 720 },
  { id: 5, boss: 'arima', bossCcg: 'eyepatch', unlock: 'arima', waves: 10, mul: 1.9, bossHp: 900 },
  // главы только для CCG: играешь за конкретного следователя
  { id: 6, only: 'ccg', boss: 'yamori', bossCcg: 'yamori', forceChar: 'juuzou', unlock: 'yamori', waves: 10, mul: 2.0, bossHp: 1000 },
  { id: 7, only: 'ccg', boss: 'eyepatch', bossCcg: 'eyepatch', boss2: 'eto', forceChar: 'arima', unlock: 'eto', waves: 10, mul: 2.15, bossHp: 1000, bossHp2: 1250 },
  // глава только для гулей (у гулей она шестая): 11-й район, «Аогири» — сначала Ямори, потом приходит Сова
  { id: 8, only: 'ghoul', boss: 'yamori', bossCcg: 'yamori', boss2: 'eto', unlock: 'eto', waves: 10, mul: 2.05, bossHp: 950, bossHp2: 1200 },
  // главы с заданиями (у гулей 7 и 8, у CCG 8, 9 и 10)
  { id: 9, only: 'ghoul', boss: 'ayato', bossCcg: 'ayato', unlock: 'ayato', waves: 8, mul: 2.15, bossHp: 1100, obj: { type: 'defend', npc: 'touka' } },
  { id: 10, only: 'ghoul', boss: 'nishiki', bossCcg: 'nishiki', unlock: 'nishiki', waves: 0, mul: 2.25, bossHp: 1150, obj: { type: 'stealth', n: 9 }, mods: ['noheal'] },
  { id: 11, only: 'ccg', boss: 'haise', bossCcg: 'haise', unlock: 'haise', waves: 0, mul: 2.25, bossHp: 1150, obj: { type: 'rescue', n: 4 }, ally: 'juuzou' },
  { id: 12, only: 'ccg', boss: 'touka', bossCcg: 'touka', forceChar: 'mado', unlock: 'mado', waves: 0, mul: 2.3, bossHp: 1150, obj: { type: 'chase', who: 'touka', time: 80, hp: 320, spd: 245 } },
  { id: 13, only: 'ccg', boss: 'shinohara', bossCcg: 'shinohara', unlock: 'shinohara', waves: 0, mul: 2.4, bossHp: 1300, obj: { type: 'escape', who: 'eto', spd: 0.8 }, mods: ['dark'] }
];
const STORY_BASE = 5;   // сколько глав общие; после них открывается бесконечный режим
const levelFor = (L, fac) => !L.only || L.only === fac;
const facLevels = fac => LEVELS.filter(L => levelFor(L, fac));
const lastLevelFor = fac => { const l = facLevels(fac); return l.length ? l[l.length - 1].id : 0; };   // id последней главы фракции
/* номер главы так, как его видит игрок: у каждой фракции главы идут подряд 1, 2, 3… */
const chNum = (L, fac) => { if (typeof L === 'number') L = LEVELS[L - 1]; const i = facLevels(fac || facOf(selected)).indexOf(L); return i >= 0 ? i + 1 : (L ? L.id : 1); };
const nextLevelFor = (L, fac) => { const l = facLevels(fac), i = l.indexOf(L); return i >= 0 && i + 1 < l.length ? l[i + 1] : null; };
/* Босс уровня зависит от фракции: гули дерутся с CCG, CCG — с гулями. */
const lvlBoss = (L, fac) => (fac || S.fac) === 'ccg' ? L.bossCcg : L.boss;
let levelsDone = parseInt(store.get('ng_levels'), 10);
if (!Number.isFinite(levelsDone)) {   // старый прогресс: засчитываем уровни, чьих боссов уже победили
  levelsDone = 0;
  for (const L of LEVELS) { if (beaten.includes(L.boss)) levelsDone = L.id; else break; }
}
/* пройденные главы (по id); раньше хранилось одно число levelsDone — переносим его */
let chDone = readJSON('ng_chdone', null);
if (!Array.isArray(chDone)) { chDone = []; for (const L of LEVELS) if (L.id <= levelsDone && L.id <= 7) chDone.push(L.id); }
const chIsDone = id => chDone.includes(id);
function markChDone(id) { if (!chDone.includes(id)) { chDone.push(id); store.set('ng_chdone', JSON.stringify(chDone)); } }
const modeOpen = m => {
  if (m === 'endless') return levelsDone >= STORY_BASE;
  if (!/^l\d+$/.test(m)) return false;
  const L = LEVELS[+m.slice(1) - 1], fac = facOf(selected);
  if (!L || !levelFor(L, fac)) return false;
  const l = facLevels(fac), i = l.indexOf(L);
  return i === 0 || chIsDone(l[i - 1].id);
};
let modeSel = store.get('ng_mode') || 'l' + Math.min(STORY_BASE, levelsDone + 1);
if (!modeOpen(modeSel)) modeSel = 'l1';
let nick = (store.get('ng_nick') || '').slice(0, 16);
let board = readJSON('ng_board', []);
let lastEntry = null;
if (!Array.isArray(board)) board = [];

/* ================= sprites ================= */
const ATLAS = window.SPRITE_ATLAS || {};
const atlasImg = new Image();
let atlasReady = false;
const JZ = { ready: false }, jzImg = new Image(), AR = { ready: false }, arImg = new Image();
const AR_FRAMES = {"a_idle":[[0,0,24,60,12.6],[26,0,25,61,12.5],[53,0,24,59,12.2]],"a_act":[[79,0,25,60,14.0],[106,0,38,60,14.5],[146,0,47,59,15.0],[195,0,102,56,47.4]],"a_lance":[[299,0,84,54,43.7],[385,0,79,55,25.6],[466,0,64,77,37.4],[532,0,46,74,16.9],[580,0,99,54,61.6]],"a_dash":[[681,0,49,48,38.9],[732,0,104,48,63.9],[838,0,76,48,52.5]],"a_death":[[916,0,43,45,34.4],[961,0,59,44,6.5],[0,79,70,19,61.3],[72,79,71,18,61.6]],"a_ult0":[[145,79,65,73,31.4],[212,79,58,73,28.4],[272,79,65,73,32.5]],"a_shield":[[339,79,55,62,30.9],[396,79,51,61,23.5],[449,79,91,61,51.5]],"a_dive":[[542,79,103,106,38.2],[647,79,97,94,19.8]],"a_loop":[[746,79,77,56,42.1],[825,79,83,53,61.7],[910,79,57,56,29.6],[0,187,89,54,36.0],[91,187,80,55,42.3],[173,187,75,55,42.1]],"a_deploy":[[250,187,49,38,24.5],[301,187,49,55,24.5],[352,187,99,58,55.0],[453,187,89,55,52.0],[544,187,88,61,47.0],[634,187,61,67,31.8],[697,187,59,66,27.2],[758,187,60,69,29.1]],"a_orb":[[820,187,95,99,47.5]],"a_impact":[[0,288,153,113,76.5]],"a_crater":[[155,288,133,105,66.5]]};
const JZ_FRAMES = {"j_idle":[[0,0,23,58,9.9],[25,0,28,59,15.8],[55,0,29,59,15.8]],"j_act":[[86,0,80,58,36.7],[168,0,64,56,26.4],[234,0,49,55,29.1]],"j_slam":[[285,0,57,59,25.3],[344,0,72,78,30.2],[418,0,68,62,23.8],[488,0,51,59,31.1],[541,0,72,81,37.6]],"j_dash":[[615,0,63,51,31.9],[680,0,89,64,58.5]],"j_death":[[771,0,54,60,14.0],[827,0,61,42,15.9],[890,0,69,24,51.1],[0,83,71,19,47.7]],"j_ult0":[[73,83,63,70,28.2]],"j_ult":[[138,83,65,79,28.2]],"j_fin":[[205,83,195,138,97.5]],"j_crater":[[0,223,175,138,87.5]]};
const TINT = {};
/* Атласы новых персонажей: буква — префикс кадров (b_idle…) и ключ в TINT */
const CSHEETS = {
  b: { src: 'assets/ayato.png', F: {"b_face":[[0,0,69,94,34.5]],"b_idle":[[71,0,23,59,13.3],[96,0,25,60,11.9],[123,0,24,59,13.4]],"b_kag":[[149,0,32,59,19.7],[183,0,52,72,20.5],[237,0,56,71,18.3]],"b_dash":[[295,0,83,50,62.4]],"b_ult":[[380,0,40,47,32.3],[422,0,47,52,28.4],[0,96,61,64,39.3]],"b_orb":[[63,96,72,74,36.0]],"b_beam":[[137,96,92,87,46.0]],"b_crater":[[231,96,112,92,56.0]]} },
  q: { src: 'assets/haise.png', F: {"q_idle":[[0,0,25,57,13.4]],"q_act":[[27,0,28,58,13.6],[57,0,41,66,17.2],[100,0,49,68,19.7]],"q_strike":[[151,0,47,68,4.1],[200,0,57,63,30.7],[259,0,94,52,37.0]],"q_ult":[[355,0,38,51,27.9],[395,0,80,56,21.4],[0,70,48,78,26.3],[50,70,51,61,23.8],[103,70,52,62,30.7],[157,70,79,76,36.6]],"q_impact":[[238,70,102,86,51.0]]} },
  n: { src: 'assets/nishiki.png', F: {"n_idle":[[0,0,25,60,13.6],[27,0,26,61,15.4],[55,0,30,61,15.5]],"n_kick":[[87,0,34,54,21.7],[123,0,53,60,23.8],[178,0,67,61,39.9],[247,0,74,53,38.2]],"n_ult":[[323,0,37,49,32.7],[362,0,40,43,36.6],[404,0,71,52,17.0],[0,63,67,52,29.5],[69,63,75,52,34.7]],"n_ring":[[146,63,87,80,43.5]]} },
  d: { src: 'assets/mado.png', F: {"d_idle":[[0,0,22,57,11.1],[24,0,20,57,8.8]],"d_amatsu":[[46,0,40,47,20.0],[88,0,27,47,13.5],[117,0,47,43,23.5],[166,0,42,42,21.0]],"d_strike":[[210,0,40,63,18.7],[252,0,46,56,21.1],[300,0,46,52,22.9]],"d_ult":[[348,0,77,51,23.1],[0,65,87,58,47.2],[89,65,69,59,25.6]]} },
  p: { src: 'assets/shinohara.png', F: {"p_idle":[[0,0,23,51,12.1]],"p_act":[[25,0,37,54,16.0],[64,0,68,56,25.6]],"p_proto":[[134,0,91,58,19.0],[227,0,85,58,50.4],[314,0,65,59,18.4],[381,0,63,58,40.4],[446,0,66,64,37.1]],"p_arata":[[0,66,77,87,45.9]],"p_crater":[[79,66,137,93,68.5]]} }
};
for (const k in CSHEETS) {
  const sh = CSHEETS[k]; sh.img = new Image();
  sh.img.onload = () => {
    Object.assign(ATLAS, sh.F);
    if (k === 'q') ATLAS.q_idle = [sh.F.q_idle[0], sh.F.q_act[0]];
    if (k === 'p') ATLAS.p_idle = [sh.F.p_idle[0], sh.F.p_act[0]];
    TINT[k] = sh.img; delete CLEAN[k]; sh.ready = true;
    try { if (atlasReady) renderChars(); } catch (e) {}
  };
  setTimeout(() => { sh.img.src = sh.src; }, 0);
}   // перекрашенные копии атласа для боссов без своих спрайтов: TINT.a — Арима, TINT.j — Джузо
atlasImg.onload = () => {
  for (const k of ['walk', 'ready', 'knock', 'run']) { if (!AR.ready) ATLAS['a_' + k] = ATLAS['c_' + k]; if (!JZ.ready) ATLAS['j_' + k] = ATLAS['c_' + k]; }
  for (const k of ['walk', 'run', 'ready', 'knock']) ATLAS['y_' + k] = ATLAS['m_' + k];
  for (const k of ['sway', 'kagune', 'twirl', 'super', 'idle']) ATLAS['e_' + k] = ATLAS['r_' + k];
  atlasReady = true; try { buildTints(); } catch (e) {} renderChars();
};
function buildTints() {
  const w = atlasImg.width, h = atlasImg.height;
  const src = document.createElement('canvas'); src.width = w; src.height = h;
  const sg = src.getContext('2d'); sg.drawImage(atlasImg, 0, 0);
  const base = sg.getImageData(0, 0, w, h), px = base.data;
  for (const mode of ['a', 'j'].filter(m => !(m === 'a' ? AR.ready : JZ.ready))) {
    const out = new Uint8ClampedArray(px);
    for (const an of ['c_walk', 'c_ready', 'c_knock', 'c_run']) {
      for (const f of ATLAS[an] || []) {
        const [x0, y0, fw, fh] = f, knock = an === 'c_knock';
        for (let y = y0; y < y0 + fh; y++) for (let x = x0; x < x0 + fw; x++) {
          const i = (y * w + x) * 4, a = px[i + 3];
          if (a < 40) continue;
          let edge = false;
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const xx = clamp(x + dx, 0, w - 1), yy = clamp(y + dy, 0, h - 1); if (px[(yy * w + xx) * 4 + 3] < 40) edge = true; }
          const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
          const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
          const sat = mx === mn ? 0 : l > 0.5 ? (mx - mn) / (2 - mx - mn) : (mx - mn) / (mx + mn);
          const fy = (y - y0) / fh, head = knock ? (x - x0) / fw < 0.35 : fy < 0.3, legs = !knock && fy > 0.55;
          let c = null;
          if (mode === 'a') {   // Арима: белые волосы, белый плащ, тёмные брюки
            if (legs) { if (l < 0.8) { const v = l * 0.42; c = [v, v, v * 1.12]; } }
            else if (head) { if (l < 0.35 && !edge) { const v = 0.72 + l * 0.6; c = [v * 0.95, v * 0.97, v]; } }
            else if (sat < 0.18 && l > 0.35) { const v = Math.min(1, l * 1.1 + 0.12); c = [v, v, v * 0.98]; }
          } else {              // Джузо: тёмная одежда, бледная кожа
            if (head) { if (sat > 0.2 && l > 0.4) { const v = Math.min(1, l * 1.05); c = [v, v * 0.95, v * 0.95]; } }
            else if (sat < 0.18 && l > 0.3) { const v = 0.08 + l * 0.22; c = [v, v, v * 1.15]; }
            else if (legs && l < 0.6) { const v = l * 0.5; c = [v * 0.9, v * 0.9, v]; }
          }
          if (c) { out[i] = c[0] * 255; out[i + 1] = c[1] * 255; out[i + 2] = c[2] * 255; }
        }
      }
    }
    const cv2 = document.createElement('canvas'); cv2.width = w; cv2.height = h;
    cv2.getContext('2d').putImageData(new ImageData(out, w, h), 0, 0);
    TINT[mode] = cv2;
  }
  // Ямори (из спрайта гуля): светлые волосы, тёмная одежда. Это (из спрайта Ризе): зелёные волосы, бинты.
  const hue = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; if (!d) return 0; let hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return (hh * 60 + 360) % 360; };
  for (const [mode, anims] of [['y', ['m_walk', 'm_run', 'm_ready', 'm_knock']], ['e', ['r_sway', 'r_kagune', 'r_twirl', 'r_super', 'r_idle']]]) {
    const out = new Uint8ClampedArray(px);
    for (const an of anims) for (const f of ATLAS[an] || []) {
      const [x0, y0, fw, fh] = f, lying = an === 'm_knock';
      for (let y = y0; y < y0 + fh; y++) for (let x = x0; x < x0 + fw; x++) {
        const i = (y * w + x) * 4; if (px[i + 3] < 40) continue;
        const r = px[i] / 255, g = px[i + 1] / 255, b = px[i + 2] / 255;
        const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, sat = mx === mn ? 0 : l > 0.5 ? (mx - mn) / (2 - mx - mn) : (mx - mn) / (mx + mn);
        const fy = (y - y0) / fh, head = lying ? (x - x0) / fw < 0.3 : fy < 0.24;
        let c = null;
        if (mode === 'y') {
          if (head && l < 0.33 && sat < 0.35) { const v = 0.62 + l * 0.9; c = [v, v * 0.9, v * 0.62]; }
          else if (!head && sat < 0.2 && l > 0.32) { const v = 0.1 + l * 0.2; c = [v * 1.05, v, v * 1.2]; }
        } else {
          const hh = hue(r, g, b);
          if (sat > (fy < 0.3 ? 0.12 : 0.05) && hh > 220 && hh < 345) {   // фиолетовое → зелёные волосы / бинты
            if (fy < 0.3) c = [l * 0.55, l * 1.15, l * 0.6];
            else { const v = Math.min(1, 0.55 + l * 0.7); c = [v, v * 0.95, v * 0.82]; }
          }
        }
        if (c) { out[i] = Math.min(1, c[0]) * 255; out[i + 1] = Math.min(1, c[1]) * 255; out[i + 2] = Math.min(1, c[2]) * 255; }
      }
    }
    const cv2 = document.createElement('canvas'); cv2.width = w; cv2.height = h;
    cv2.getContext('2d').putImageData(new ImageData(out, w, h), 0, 0);
    TINT[mode] = cv2;
  }
}
atlasImg.src = 'assets/sprites.png';
/* Джузо — свои спрайты (assets/juuzou.png): кадры подменяют j_* и TINT.j */
jzImg.onload = () => {
  Object.assign(ATLAS, JZ_FRAMES);
  const F = JZ_FRAMES;
  ATLAS.j_ready = [F.j_idle[0], F.j_slam[0]]; ATLAS.j_run = F.j_idle; ATLAS.j_walk = F.j_idle;
  ATLAS.j_knock = [F.j_death[0], F.j_death[2], F.j_death[3]];
  TINT.j = jzImg; delete CLEAN.j; JZ.ready = true;
  CHARS.juuzou.scale = 1.5; BOSSES.juuzou.scale = 1.7;
  try { if (atlasReady) renderChars(); } catch (e) {}
};
jzImg.src = 'assets/juuzou.png';
/* Арима — свои спрайты (assets/arima.png): кадры подменяют a_* и TINT.a */
arImg.onload = () => {
  Object.assign(ATLAS, AR_FRAMES);
  const F = AR_FRAMES;
  ATLAS.a_ready = [F.a_idle[0], F.a_lance[0]]; ATLAS.a_run = F.a_idle; ATLAS.a_walk = F.a_idle;
  ATLAS.a_knock = [F.a_death[0], F.a_death[2], F.a_death[3]];
  TINT.a = arImg; delete CLEAN.a; AR.ready = true;
  CHARS.arima.scale = 1.65; BOSSES.arima.scale = 1.9;
  try { if (atlasReady) renderChars(); } catch (e) {}
};
arImg.src = 'assets/arima.png';

/* ================= world ================= */
const W = 2400, H = 1600;
let blocks = [];
const bg = document.createElement('canvas'); bg.width = W; bg.height = H;
const bctx = bg.getContext('2d');

function buildWorld() {
  blocks = [];
  const bw = 360, bh = 280, gx = 192, gy = 190;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) {
    if (r === 1 && (c === 1 || c === 2)) continue; // central plaza
    blocks.push({ x: gx + c * (bw + gx), y: gy + r * (bh + gy), w: bw, h: bh });
  }
  const vx = [], hy = [];
  for (let c = 0; c <= 4; c++) vx.push(gx / 2 + c * (bw + gx));
  for (let r = 0; r <= 3; r++) hy.push(gy / 2 + r * (bh + gy));
  const plaza = { x: gx + (bw + gx), y: gy + (bh + gy), w: bw * 2 + gx, h: bh };
  const b = bctx;
  b.globalCompositeOperation = 'source-over';
  b.fillStyle = '#10121b'; b.fillRect(0, 0, W, H);
  for (let i = 0; i < 9000; i++) {
    b.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.025)' : 'rgba(0,0,0,0.18)';
    b.fillRect(Math.random() * W, Math.random() * H, 2, 2);
  }
  b.strokeStyle = 'rgba(233,220,190,0.12)'; b.lineWidth = 3; b.setLineDash([26, 22]);
  b.beginPath();
  for (const y of hy) { b.moveTo(0, y); b.lineTo(W, y); }
  for (const x of vx) { b.moveTo(x, 0); b.lineTo(x, H); }
  b.stroke(); b.setLineDash([]);
  b.fillStyle = '#1a1c26'; b.fillRect(plaza.x - 16, plaza.y - 16, plaza.w + 32, plaza.h + 32);
  b.strokeStyle = 'rgba(255,255,255,0.035)'; b.lineWidth = 1; b.beginPath();
  for (let x = plaza.x - 16; x <= plaza.x + plaza.w + 16; x += 38) { b.moveTo(x, plaza.y - 16); b.lineTo(x, plaza.y + plaza.h + 16); }
  for (let y = plaza.y - 16; y <= plaza.y + plaza.h + 16; y += 38) { b.moveTo(plaza.x - 16, y); b.lineTo(plaza.x + plaza.w + 16, y); }
  b.stroke();
  const pcx = plaza.x + plaza.w / 2, pcy = plaza.y + plaza.h / 2;
  b.fillStyle = '#13151e'; b.beginPath(); b.arc(pcx, pcy, 96, 0, TAU); b.fill();
  b.strokeStyle = 'rgba(233,166,64,0.18)'; b.lineWidth = 3; b.beginPath(); b.arc(pcx, pcy, 96, 0, TAU); b.stroke();
  b.strokeStyle = 'rgba(255,255,255,0.05)'; b.beginPath(); b.arc(pcx, pcy, 70, 0, TAU); b.stroke();
  for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; b.fillStyle = 'rgba(255,255,255,0.08)'; b.fillRect(pcx + Math.cos(a) * 83 - 2, pcy + Math.sin(a) * 83 - 2, 4, 4); }
  const roofs = [];
  for (const bl of blocks) {
    b.fillStyle = '#1c1f2a'; b.fillRect(bl.x - 16, bl.y - 16, bl.w + 32, bl.h + 32);
    b.strokeStyle = 'rgba(255,255,255,0.07)'; b.lineWidth = 2; b.strokeRect(bl.x - 16, bl.y - 16, bl.w + 32, bl.h + 32);
    const n = Math.random() < 0.5 ? 2 : 3;
    const cuts = [0];
    for (let i = 1; i < n; i++) cuts.push(bl.w * (i / n) + rand(-30, 30));
    cuts.push(bl.w);
    for (let i = 0; i < n; i++) roofs.push({ x: bl.x + cuts[i] + 2, y: bl.y, w: cuts[i + 1] - cuts[i] - 4, h: bl.h });
  }
  b.fillStyle = 'rgba(0,0,0,0.5)';
  for (const r of roofs) b.fillRect(r.x + 10, r.y + 12, r.w, r.h);
  for (const r of roofs) {
    b.fillStyle = pick(['#1f2230', '#232736', '#1b1e2a', '#262a3a', '#20232f']); b.fillRect(r.x, r.y, r.w, r.h);
    b.strokeStyle = 'rgba(255,255,255,0.06)'; b.lineWidth = 2; b.strokeRect(r.x + 6, r.y + 6, r.w - 12, r.h - 12);
    b.fillStyle = 'rgba(255,255,255,0.05)'; b.fillRect(r.x, r.y, r.w, 3); b.fillRect(r.x, r.y, 3, r.h);
    const k = 2 + ((Math.random() * 3) | 0);
    for (let i = 0; i < k; i++) {
      const uw = rand(16, 34), uh = rand(14, 28);
      const ux = rand(r.x + 14, r.x + r.w - uw - 14), uy = rand(r.y + 14, r.y + r.h - uh - 14);
      b.fillStyle = 'rgba(0,0,0,0.35)'; b.fillRect(ux + 3, uy + 4, uw, uh);
      b.fillStyle = '#2e3244'; b.fillRect(ux, uy, uw, uh);
    }
    if (Math.random() < 0.5) { b.fillStyle = 'rgba(233,166,64,0.22)'; b.fillRect(rand(r.x + 16, r.x + r.w - 42), rand(r.y + 16, r.y + r.h - 32), 24, 14); }
    if (Math.random() < 0.3) { b.fillStyle = 'rgba(214,31,51,0.4)'; b.fillRect(r.x + 8, r.y + r.h - 9, r.w * 0.45, 3); }
  }
  b.globalCompositeOperation = 'lighter';
  for (const x of vx) for (const y of hy) {
    const g = b.createRadialGradient(x, y, 0, x, y, 180);
    g.addColorStop(0, 'rgba(233,166,64,0.17)'); g.addColorStop(1, 'rgba(233,166,64,0)');
    b.fillStyle = g; b.fillRect(x - 180, y - 180, 360, 360);
  }
  b.globalCompositeOperation = 'source-over';
  for (const x of vx) for (const y of hy) {
    b.fillStyle = '#3a3326'; b.beginPath(); b.arc(x + 30, y - 30, 5, 0, TAU); b.fill();
    b.fillStyle = '#f3c77a'; b.beginPath(); b.arc(x + 30, y - 30, 2, 0, TAU); b.fill();
  }
  b.strokeStyle = '#05060a'; b.lineWidth = 14; b.strokeRect(0, 0, W, H);
}
function stain(x, y, s) {
  emit('st', Math.round(x), Math.round(y), s);
  if (window.__gl3 && !window.__gl3.gdirty) window.__gl3.gdirty = performance.now();
  bctx.fillStyle = 'rgba(105,8,20,0.45)';
  for (let i = 0; i < 4; i++) { bctx.beginPath(); bctx.arc(x + rand(-12, 12) * s, y + rand(-6, 6) * s, rand(3, 10) * s, 0, TAU); bctx.fill(); }
}
function freeAt(x, y, r) {
  if (x < r || y < r || x > W - r || y > H - r) return false;
  for (const b of blocks) {
    const cx = clamp(x, b.x, b.x + b.w), cy = clamp(y, b.y, b.y + b.h);
    const dx = x - cx, dy = y - cy;
    if (dx * dx + dy * dy < r * r) return false;
  }
  return true;
}
function collideCircle(o) {
  let hit = false;
  for (const b of blocks) {
    const cx = clamp(o.x, b.x, b.x + b.w), cy = clamp(o.y, b.y, b.y + b.h);
    const dx = o.x - cx, dy = o.y - cy, d2 = dx * dx + dy * dy;
    if (d2 < o.r * o.r) {
      hit = true;
      if (d2 > 1e-4) { const d = Math.sqrt(d2); o.x = cx + dx / d * o.r; o.y = cy + dy / d * o.r; }
      else {
        const l = o.x - b.x, rr = b.x + b.w - o.x, tp = o.y - b.y, bt = b.y + b.h - o.y, m = Math.min(l, rr, tp, bt);
        if (m === l) o.x = b.x - o.r; else if (m === rr) o.x = b.x + b.w + o.r; else if (m === tp) o.y = b.y - o.r; else o.y = b.y + b.h + o.r;
      }
    }
  }
  if (o.x < o.r) { o.x = o.r; hit = true; } if (o.x > W - o.r) { o.x = W - o.r; hit = true; }
  if (o.y < o.r) { o.y = o.r; hit = true; } if (o.y > H - o.r) { o.y = H - o.r; hit = true; }
  return hit;
}
const OFFS = [0, 0.5, -0.5, 1, -1, 1.5, -1.5, 2.1, -2.1, 2.7, -2.7];
function steer(o, base, probe) {
  for (const off of OFFS) { const a = base + off; if (freeAt(o.x + Math.cos(a) * probe, o.y + Math.sin(a) * probe, o.r * 0.8)) return a; }
  return base;
}


/* ================= audio (папка audio/) ================= */
const SND = {
  screams: [1, 2, 3, 4, 5].map(n => 'audio/scream' + n + '.ogg'),
  boss: 'audio/Boss.mp3',
  muted: store.get('ng_muted') === '1',
  screamChance: 0.2,   // шанс, что заметивший человек закричит (0..1)
  screamGap: 5,        // минимум секунд между криками
  lastScream: 0
};
const bossMusic = new Audio(SND.boss);
const MUSV = () => 0.7 * SET.music;
bossMusic.loop = true; bossMusic.volume = MUSV(); bossMusic.preload = 'auto';
let musicFade = 0;
function playScream(x, y, force) {
  if (SND.muted && NET.role !== 'host') return;
  const now = performance.now();
  if (!force && now - SND.lastScream < SND.screamGap * 1000) return;   // пауза между криками
  if (!force && Math.random() > SND.screamChance) return;               // кричит не каждый
  emit('scr', Math.round(x), Math.round(y));
  if (SND.muted) return;
  const d = Math.hypot(x - ME.x, y - ME.y);
  if (d > 600) return;
  SND.lastScream = now;
  try {
    const a = new Audio(pick(SND.screams));
    a.volume = clamp((0.75 - d / 1200) * SET.sfx * 1.25, 0, 1);
    a.playbackRate = rand(0.92, 1.08);
    const pr = a.play(); if (pr && pr.catch) pr.catch(() => {});
  } catch (e) {}
}
function startBossMusic() {
  emit('mus', 1);
  musicFade = 0;
  bossMusic.volume = MUSV();
  try { bossMusic.currentTime = 0; } catch (e) {}
  if (SND.muted) return;
  try { const pr = bossMusic.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {}
}
function stopBossMusic(fade) {
  emit('mus', fade ? 2 : 0);
  if (fade) { musicFade = 1; return; }
  musicFade = 0;
  try { bossMusic.pause(); } catch (e) {}
}
function updateMusic(dt) {
  if (musicFade > 0) {
    musicFade = Math.max(0, musicFade - dt / 2);
    bossMusic.volume = MUSV() * musicFade;
    if (musicFade === 0) { try { bossMusic.pause(); } catch (e) {} bossMusic.volume = MUSV(); }
  }
}
const bossMusicOn = () => boss && !bossMusic.paused;
function setMuted(m) {
  SND.muted = m; store.set('ng_muted', m ? '1' : '0');
  if (m) { try { bossMusic.pause(); } catch (e) {} }
  else if (boss && S.phase === 'boss' && S.mode === 'play') { try { const pr = bossMusic.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} }
  const b = $('muteBtn'); if (b) b.textContent = t(m ? 'soundOff' : 'soundOn');
  const c = $('set_muted'); if (c) c.checked = !m;
}

/* ================= state ================= */
const S = { mode: 'menu', phase: 'hunt', score: 0, time: 0, shake: 0, flash: 0, endT: 0, spawnT: 0, burstDone: false,
  kills: 0, wave: 0, waveT: 0, enemyT: 0, buffT: 0, unlockedNow: null };
let P = null, boss = null, humans = [], corpses = [], particles = [], texts = [], rings = [], spikes = [],
  enemies = [], pshots = [], pickups = [], zones = [];
let C = CHARS.kaneki;
let players = [], ME = null;   // все игроки и «я» на этом устройстве; P — тот, за кого сейчас считаем действие
let uid = 1;
const cam = { x: W / 2, y: H / 2 };
const keys = {};
const mouse = { x: 0, y: 0, active: false };
const stick = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
let atkHeld = false;

function makePlayer(x, y, charId, id, opts) {
  const cid = CHARS[charId] && !CHARS[charId].soon ? charId : (CHARS[selected] ? selected : 'kaneki');
  const o = opts || {}, lv = clamp(o.lv | 0 || 1, 1, PROG_MAX);
  const CC = o.skin && KAG_SKINS[o.skin] ? Object.assign({}, CHARS[cid], { kc: KAG_SKINS[o.skin] }) : CHARS[cid];
  const HP = Math.round((CC.hp || 100) * (1 + LV_HP * (lv - 1)));
  return { x, y, r: 15, char: cid, C: CC, id: id || 'h', name: nick, remote: false, input: null, down: false, rev: 0, lastDs: 0, lastUs: 0, lastAs: 0,
    lv, dmgK: 1 + LV_DMG * (lv - 1), perks: perksAt(cid, lv), secondUsed: false,
    face: 0, look: 0, hp: HP, max: HP, ult: 0, atkCd: 0, atkAnim: 0, atkDir: 0, dashT: 0, dashCd: 0, dashA: 0,
    inv: 0, eatT: 0, kx: 0, ky: 0, ultT: 0, ultHit: false, visible: true, shrink: 1, kag: 0, calm: 9, moving: false,
    pow: 0, skCd: 0, skT: { shot: 0, leap: 0, spin: 0 }, spinR: 135, spinDmg: 1.15, dashSp: 780, lunge: null, lashT: 0, lashA: 0, lashR: 0, stormT: 0, stormTick: 0, rapierN: 0, rapierWait: 0, vortex: null, jumpT: 0, jx0: 0, jy0: 0, jx1: 0, jy1: 0, spinT: 0, spinTick: 0, lastQs: 0, lastRs: 0, lastFs: 0, noPowT: 0,
    buffs: { kagune: 0, speed: 0, shield: 0 } };
}
const myOpts = (id, pvp) => ({ lv: pvp ? 1 : charLv(id), skin: PROG.skin });
/* Выполнить fn «от лица» игрока pl: на время вызова P и C указывают на него. */
function withPlayer(pl, fn) { const pP = P, pC = C; P = pl; C = pl.C; try { return fn(); } finally { P = pP; C = pC; } }
const alivePlayers = () => players.filter(p => !p.down && p.visible);
function nearestPlayer(x, y) {
  let best = null, bd = Infinity;
  for (const p of players) { if (p.down || !p.visible) continue; const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p; } }
  return best || ME;
}
const isCoop = () => players.length > 1 && !S.pvp;
/* PvP-арена: прямоугольник вокруг центральной площади */
const ARENA = { x0: 560, y0: 430, x1: 1840, y1: 1170 };
const inArena = (x, y, m) => x > ARENA.x0 + m && x < ARENA.x1 - m && y > ARENA.y0 + m && y < ARENA.y1 - m;
function clampArena(o) {
  if (!S.pvp) return;
  o.x = clamp(o.x, ARENA.x0 + o.r, ARENA.x1 - o.r); o.y = clamp(o.y, ARENA.y0 + o.r, ARENA.y1 - o.r);
}
const opponentOf = pl => players.find(p => p !== pl);
const preyKind = () => S.fac === 'ccg' ? 'g' : Math.random() < 0.5 ? 'w' : 'm';   // g — гуль-добыча для CCG
function makeHuman(x, y) {
  return { id: uid++, x, y, r: 12, a: rand(0, TAU), speed: rand(170, 215), state: 'wander', t: rand(0.5, 2), walk: rand(0, 9), alert: 0, op: 0,
    kind: preyKind(), frightT: 0, leaving: false, dieT: -1 };
}
function freeSpotAround(x, y, dMin, dMax, r) {
  for (let i = 0; i < 40; i++) {
    const a = rand(0, TAU), d = rand(dMin, dMax);
    const px = x + Math.cos(a) * d, py = y + Math.sin(a) * d;
    if (freeAt(px, py, r)) return { x: px, y: py };
  }
  return null;
}
function spawnHuman() {
  for (let i = 0; i < 40; i++) {
    const x = rand(40, W - 40), y = rand(40, H - 40);
    if (!freeAt(x, y, 16)) continue;
    if (S.pvp ? !inArena(x, y, 30) || players.some(p => Math.hypot(x - p.x, y - p.y) < 200) : players.some(p => Math.hypot(x - p.x, y - p.y) < 430)) continue;
    humans.push(makeHuman(x, y)); return;
  }
}
const waveMul = () => { const d = DF(), m = S.lvl
  ? { hp: S.lvl.mul * (1 + 0.08 * (S.wave - 1)), dmg: (0.9 + 0.1 * S.lvl.id) * (1 + 0.05 * (S.wave - 1)), spd: Math.min(1.35, 1 + 0.02 * (S.wave - 1) + 0.05 * (S.lvl.id - 1)) }
  : { hp: 1 + 0.18 * (S.wave - 1), dmg: 1 + 0.1 * (S.wave - 1), spd: Math.min(1.45, 1 + 0.035 * (S.wave - 1)) };
  m.hp *= d.hp * endlessK().hp; m.spd *= d.spd; return m; };
const waveSize = k => Math.max(2, Math.round((3 + k * 1.2) * S.lvl.mul * DF().cnt * (isCoop() ? CFG.coopEnemies : 1)));
function spawnEnemy() {
  const anchor = pick(alivePlayers()) || ME;
  const spot = freeSpotAround(anchor.x, anchor.y, 520, 820, 18);
  if (!spot || players.some(p => Math.hypot(spot.x - p.x, spot.y - p.y) < 420)) return;
  const ccgChance = S.lvl ? Math.min(0.5, 0.15 + S.wave * 0.03 + S.lvl.id * 0.05) : Math.min(0.55, 0.25 + S.wave * 0.04);
  const type = Math.random() < ccgChance ? (S.fac === 'ccg' ? 'rghoul' : 'ccg') : 'ghoul';
  const d = ENEMIES[type], m = waveMul();
  const en = { id: uid++, type, x: spot.x, y: spot.y, r: d.r, hp: d.hp * m.hp, max: d.hp * m.hp, spd: d.speed * m.spd * rand(0.9, 1.1), dmg: d.dmg * m.dmg,
    state: 'move', t: 0, a: 0, walk: rand(0, 9), hurt: 0, op: 0, kx: 0, ky: 0, cd: rand(0.8, 1.8), strafe: Math.random() < 0.5 ? 1 : -1 };
  if (S.eliteLeft > 0) { S.eliteLeft--; Object.assign(en, { elite: true, hp: en.hp * 5, max: en.hp * 5, dmg: en.dmg * 1.5, r: 19, spd: en.spd * 0.9 }); }
  else if (S.ev === 'swarm') { en.hp *= 0.55; en.max = en.hp; en.spd *= 1.25; }
  applyMut(en);
  enemies.push(en);
}
/* ---- события волн: чтобы каждая волна не была одинаковой ---- */
const WAVE_EVENTS = ['elite', 'swarm', 'blackout', 'courier'];
function startWaveEvent() {
  const ev = pick(WAVE_EVENTS.filter(x => x !== S.lastEv)); S.ev = ev; S.lastEv = ev;
  if (ev === 'elite') S.eliteLeft = S.wave >= 9 ? 2 : 1;
  if (ev === 'swarm' && S.phase === 'waves') S.waveSpawn = Math.round(S.waveSpawn * 1.6);
  if (ev === 'courier') spawnCourier();
  setTimeout(() => { if (S.mode === 'play' && S.ev === ev) banner(t('ev_' + ev), t('evSub_' + ev), 2.6); }, 1900);
}
function spawnCourier() {
  const n = humans.length; spawnHuman();
  const h = humans[humans.length - 1];
  if (humans.length > n && h) { h.courier = true; h.speed = 300; h.courT = 22; }
}
function spawnPickupAt(x, y) { const pool = Object.keys(BUFFS).filter(k => !(BUFFS[k].needHp && S.phase === 'hunt')); pickups.push({ x, y, type: pick(pool), life: 14, t: 0 }); }
function spawnPickup(force) {
  const pool = force ? [force] : [];
  if (!force) for (const k in BUFFS) { if ((BUFFS[k].needHp && S.phase === 'hunt') || (k === 'heal' && S.noHeal)) continue; for (let i = 0; i < BUFFS[k].w; i++) pool.push(k); }
  const anchor = pick(alivePlayers()) || ME;
  let spot = freeSpotAround(anchor.x, anchor.y, 180, 560, 24);
  if (spot && S.pvp && !inArena(spot.x, spot.y, 30)) { spot.x = clamp(spot.x, ARENA.x0 + 40, ARENA.x1 - 40); spot.y = clamp(spot.y, ARENA.y0 + 40, ARENA.y1 - 40); if (!freeAt(spot.x, spot.y, 20)) spot = null; }
  if (spot) pickups.push({ x: spot.x, y: spot.y, type: pick(pool), life: force ? 14 : 20, t: 0 });
}

/* ================= fx ================= */
function burst(x, y, n, colors, spd, rMin, rMax, lMin, lMax) {
  emit('b', Math.round(x), Math.round(y), n, colors, spd, rMin, rMax, lMin, lMax);
  for (let i = 0; i < n; i++) {
    const a = rand(0, TAU), s = rand(0.25, 1) * spd, L = rand(lMin, lMax);
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: L, max: L, r: rand(rMin, rMax), c: pick(colors) });
  }
  if (particles.length > 600) particles.splice(0, particles.length - 600);
}
const BLOOD = ['#d61f33', '#9e1022', '#ff4d5e'];
const VIOLET = ['#a77bff', '#6d3bd1', '#e6dccb', '#d61f33'];
const bloodBurst = (x, y, n) => burst(x, y, n, BLOOD, 240, 1.5, 4.5, 0.35, 0.85);
function floatText(txt, x, y, color, size) { if (!SET.dmgNums && /^-\d/.test(String(txt))) return; emit('tx', txt, Math.round(x), Math.round(y), color, size); texts.push({ txt, x, y, color, size, life: 1, max: 1 }); if (texts.length > 60) texts.shift(); }
function addRing(x, y, max, rgb, life) { emit('rg', Math.round(x), Math.round(y), max, rgb, life); rings.push({ x, y, t: 0, life, max, rgb }); }
function addCorpse(x, y, kind, flip) {
  emit('co', Math.round(x), Math.round(y), kind, flip ? 1 : 0);
  corpses.push({ x, y, kind, t: 0, flip });
  if (corpses.length > 40) corpses.shift();
}

let bannerTimer = 0;
function banner(a, b, dur, localOnly) {
  if (!localOnly) emit('bn', a, b || '', dur || 2.4);
  $('b1').textContent = a; $('b2').textContent = b || '';
  $('banner').classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => $('banner').classList.remove('show'), (dur || 2.4) * 1000);
}

/* ================= game actions ================= */
const dmgMul = () => (P.buffs.kagune > 0 ? 1.8 : 1) * (P.dmgK || 1) * (pk('rage') && P.hp < P.max * 0.4 ? 1.3 : 1);
const rangeMul = () => (P.buffs.kagune > 0 ? 1.25 : 1);
function gainPow(n) { if (P) P.pow = Math.min(CFG.powMax, P.pow + n * (pk('powgain') ? 1.5 : 1)); }
function addScore(n, x, y) {
  S.score += n; gainPow(n);
  floatText('+' + n, x, y, n >= 10 ? '#ffd166' : '#ff4d5e', n >= 10 ? 34 : 22);
  if (S.phase === 'hunt' && S.score >= CFG.bossTrigger) startBoss();
}
function gainUlt(v) {
  const was = P.ult;
  P.ult = Math.min(1, P.ult + v * (pk('ultgain') ? 1.25 : 1));
  if (was < 1 && P.ult >= 1) floatText(t('ultPop'), P.x, P.y - 110, '#ffb347', 18);
}
function heal(n) {
  if (S.noHeal) return;
  if (S.phase === 'hunt' || P.hp >= P.max) return;
  P.hp = Math.min(P.max, P.hp + n);
  floatText('+' + n + ' HP', P.x, P.y - 120, '#5ee08a', 16);
}
function eat(h) {
  P.eatT = 0.22;
  if (P === ME) achBump('prey');
  if (h.courier) {
    addScore(15, h.x, h.y - 110); gainUlt(0.5);
    floatText(t('evCaught'), h.x, h.y - 140, '#ffd166', 20); addRing(h.x, h.y - 20, 140, '255,209,102', 0.5);
    if (P === ME) achFlag('courier');
  }
  bloodBurst(h.x, h.y - 30, 20); stain(h.x, h.y, 1);
  addCorpse(h.x, h.y, h.kind, Math.cos(h.a) < 0);
  S.shake = Math.max(S.shake, 4);
  gainUlt(0.1);
  heal(Math.max(1, Math.round(CFG.eatHeal * DF().heal * (pk('gourmet') ? 2 : 1))));
  addScore(1, h.x, h.y - 80);
}
function killHuman(h) { bloodBurst(h.x, h.y - 30, 14); stain(h.x, h.y, 1); addCorpse(h.x, h.y, h.kind, Math.cos(h.a) < 0); }
function aimAngle() {
  if (P.remote) { if (P.input && typeof P.input.aim === 'number') return P.input.aim; }
  else if (P === ME && PAD.aim !== null && view !== 'fp') return PAD.aim;   // правый стик геймпада
  else if (view === 'fp' && P === ME) {
    // от первого лица целимся взглядом, с лёгкой доводкой на цель рядом с прицелом
    const yw = myYaw(); let best = yw, bd = SET.assist ? 0.2 : 0;
    const tg = [].concat(enemies, boss && boss.state !== 'dying' ? [boss] : [], S.pvp ? players.filter(o => o !== P && !o.down) : []);
    if (!tg.length || S.phase === 'hunt') for (const h of humans) if (!h.leaving && h.dieT < 0) tg.push(h);
    for (const o of tg) { const d = Math.hypot(o.x - P.x, o.y - P.y); if (d > 460) continue; const a = Math.atan2(o.y - P.y, o.x - P.x), df = angDiff(a, yw); if (df < bd) { bd = df; best = a; } }
    return best;
  }
  else if (device !== 'phone' && mouse.active) {
    const w = screenToWorld(mouse.x, mouse.y);
    return Math.atan2(w.y - (P.y - 30), w.x - P.x);
  }
  let best = null, bd = 320;
  if (boss && boss.state !== 'dying') { const d = Math.hypot(boss.x - P.x, boss.y - P.y); if (d < bd) { bd = d; best = boss; } }
  for (const e of enemies) { const d = Math.hypot(e.x - P.x, e.y - P.y); if (d < bd) { bd = d; best = e; } }
  if (!best) {
    bd = 170;
    for (const h of humans) {
      if (h.leaving || h.dieT >= 0) continue;
      const d = Math.hypot(h.x - P.x, h.y - P.y);
      if (d < bd) { bd = d; best = h; }
    }
  }
  if (best) return Math.atan2(best.y - P.y, best.x - P.x);
  return P.face;
}
const inArc = (o, a, R) => {
  const dx = o.x - P.x, dy = o.y - P.y, d = Math.hypot(dx, dy);
  return d < R + o.r && (angDiff(Math.atan2(dy, dx), a) < 1.1 || d < o.r + P.r + 22);
};
function attack() {
  if (S.mode !== 'play' || P.atkCd > 0 || P.ultT > 0 || P.jumpT > 0 || P.spinT > 0) return;
  P.atkCd = C.atkCd; P.atkAnim = C.atkTime; P.fpSide = !P.fpSide;
  const a = aimAngle(); P.atkDir = a; P.look = a;
  const R = C.range * rangeMul(), dmg = C.dmg * dmgMul();
  for (let i = humans.length - 1; i >= 0; i--) {
    const h = humans[i];
    if (h.leaving || h.dieT >= 0) continue;
    if (inArc(h, a, R)) { humans.splice(i, 1); eat(h); }
  }
  for (const e of enemies.slice()) if (inArc(e, a, R)) { damageEnemy(e, dmg, a); gainUlt(0.04); }
  if (boss && boss.state !== 'dying' && boss.state !== 'eating' && inArc(boss, a, R)) { damageBoss(dmg); gainUlt(0.09); }
  if (S.pvp) for (const o of players) if (o !== P && !o.down && inArc(o, a, R)) { hurtPlayer(dmg, P.x, P.y, o); gainUlt(0.07); gainPow(1); }
}
function dash() {
  if (S.mode !== 'play' || P.dashCd > 0 || P.ultT > 0 || P.jumpT > 0 || P.lunge || P.rapierN > 0) return;
  const v = inputVec();
  P.dashA = Math.hypot(v.x, v.y) > 0.15 ? Math.atan2(v.y, v.x) : P.look;
  P.dashT = 0.17; P.dashCd = pk('dashcd') ? 0.55 : 0.85;
}
/* ---------- навыки за Силу ---------- */
function useSkill(kind) {
  const SK = SKILLS[kind];
  if (!SK || S.mode !== 'play' || P.down || P.ultT > 0 || P.jumpT > 0 || P.spinT > 0 || P.skCd > 0) return;
  if (S.pvp && S.freeze > 0) return;
  if (P.skT[kind] > 0) {
    if (P.noPowT <= 0) { P.noPowT = 0.8; floatText(t('skWait', Math.ceil(P.skT[kind])), P.x, P.y - 130, '#9aa0b4', 15); }
    return;
  }
  if (P.pow < SK.cost) {
    if (P.noPowT <= 0) { P.noPowT = 0.8; floatText(t('noPow', SK.cost), P.x, P.y - 130, '#9aa0b4', 15); }
    return;
  }
  P.pow -= SK.cost; P.skCd = 0.3; P.skT[kind] = CFG.skillCd * (pk('skillcd') ? 0.7 : 1);
  if (P === ME) achBump('skills');
  const a = aimAngle(); P.look = a;
  doAbility(abilityOf(P.char, kind), a);
}
/* Точка прицела для навыков «в точку»: курсор на ПК, иначе ближайший враг или вперёд. */
function aimPoint(a, def, max) {
  let d = def;
  if (P.remote) { if (P.input && +P.input.ad > 0) d = +P.input.ad; }
  else if (device !== 'phone' && mouse.active && view !== 'fp') { const w = screenToWorld(mouse.x, mouse.y); d = Math.hypot(w.x - P.x, w.y - P.y); }
  else {
    let bd = max;
    for (const o of enemies.concat(boss && boss.state !== 'dying' ? [boss] : [])) { const dd = Math.hypot(o.x - P.x, o.y - P.y); if (dd < bd) { bd = dd; d = dd; } }
  }
  d = clamp(d, 60, max);
  return { x: P.x + Math.cos(a) * d, y: P.y + Math.sin(a) * d, d };
}
function fan(n, spread, a, o) {
  for (let i = 0; i < n; i++) {
    const aa = n === 1 ? a : a - spread + (i / (n - 1)) * spread * 2;
    pshots.push(Object.assign({ x: P.x + Math.cos(aa) * 26, y: P.y + Math.sin(aa) * 26, a: aa, hit: new Set(), own: P, phit: new Set([P.id]), eat: true, bm: 0.8, pm: 0.55, c: C.kc[0] }, o, { a: aa }));
  }
}
/* Рывок с уроном по всем на пути. */
function startLunge(a, dist, sp, dmg, onEnd) {
  P.dashA = a; P.dashSp = sp; P.dashT = dist / sp;
  P.lunge = { hit: new Set(), dmg, onEnd: onEnd || null };
}
function safeSpot(a, dist) {
  for (let d = dist; d >= 0; d -= 20) {
    const x = P.x + Math.cos(a) * d, y = P.y + Math.sin(a) * d;
    if (x > 30 && x < W - 30 && y > 30 && y < H - 30 && freeAt(x, y, P.r) && (!S.pvp || inArena(x, y, P.r))) return { x, y };
  }
  return { x: P.x, y: P.y };
}
function doAbility(id, a) {
  const D = C.dmg * dmgMul();
  switch (id) {
    case 'spikes':   // Канеки: три шипа кагуне
      P.atkAnim = C.atkTime; P.atkDir = a;
      fan(3, 0.13, a, { kind: 'pshot', sp: 860, life: 0.75, dmg: D * 1.6 });
      burst(P.x + Math.cos(a) * 30, P.y - 40 + Math.sin(a) * 30, 10, [C.kc[0], '#ffffff'], 260, 1.5, 3.5, 0.2, 0.45);
      break;
    case 'leap': {   // прыжок с ударом о землю
      const dist = aimPoint(a, 270, 330).d, sp = safeSpot(a, dist);
      Object.assign(P, { jumpT: CFG.leapTime, jx0: P.x, jy0: P.y, jx1: sp.x, jy1: sp.y, dashT: 0 });
      burst(P.x, P.y - 10, 12, ['#6b6f85', '#e6dccb'], 200, 1.5, 4, 0.25, 0.5);
      break;
    }
    case 'whirl': case 'bigwhirl':
      P.spinT = 1.3; P.spinTick = 0; P.spinR = id === 'bigwhirl' ? 180 : 135; P.spinDmg = id === 'bigwhirl' ? 1.3 : 1.15;
      addRing(P.x, P.y - 20, P.spinR + 15, '214,31,51', 0.35);
      break;
    case 'feathers': // Тоука: веер огненных перьев
      P.atkAnim = C.atkTime; P.atkDir = a;
      fan(7, 0.5, a, { kind: 'feather', sp: 780, life: 0.7, dmg: D * 1.25 });
      break;
    case 'blink': {  // Тоука: мгновенный рывок-телепорт и кольцо перьев
      const sp = safeSpot(a, 250);
      burst(P.x, P.y - 40, 16, ['#ff7a2a', '#5a8cff'], 260, 1.5, 4, 0.2, 0.5);
      P.x = sp.x; P.y = sp.y; P.inv = Math.max(P.inv, 0.45);
      for (let i = 0; i < 10; i++) fan(1, 0, i / 10 * TAU, { kind: 'feather', sp: 560, life: 0.5, dmg: D * 1.1 });
      addRing(P.x, P.y - 20, 120, '255,140,40', 0.35);
      break;
    }
    case 'rain': {   // Тоука: дождь осколков в точку
      const pt = aimPoint(a, 200, 420);
      zones.push({ x: pt.x, y: pt.y, r: 150, t: 0.65, T: 0.65, dmg: D * 4, own: P, c: '255,140,40' });
      break;
    }
    case 'lunge':    // Цукияма: выпад рапирой
      startLunge(a, 300, 1500, D * 2.6);
      break;
    case 'guard':    // Цукияма: панцирь кагуне
      P.buffs.shield = Math.max(P.buffs.shield, 4.5);
      addRing(P.x, P.y - 30, 90, '170,140,255', 0.4);
      floatText(t('buff_shield'), P.x, P.y - 120, '#b9a4ff', 16);
      break;
    case 'crescents': // Цукияма: веер полумесяцев
      P.atkAnim = C.atkTime; P.atkDir = a;
      fan(5, 0.45, a, { sp: 680, life: 0.9, dmg: D * 1.9 });
      break;
    case 'lash': case 'grab': {   // Ризе: хлыст кагуне / захват
      const R = id === 'lash' ? 260 : 400, arc = id === 'lash' ? 0.95 : 0.55;
      P.lashT = 0.28; P.lashA = a; P.lashR = R; P.atkAnim = C.atkTime; P.atkDir = a;
      const inCone = o => { const dx = o.x - P.x, dy = o.y - P.y, d = Math.hypot(dx, dy); return d < R + (o.r || 12) && angDiff(Math.atan2(dy, dx), a) < arc; };
      for (let i = humans.length - 1; i >= 0; i--) { const h = humans[i]; if (!h.leaving && h.dieT < 0 && inCone(h)) { humans.splice(i, 1); eat(h); } }
      for (const e of enemies.slice()) if (inCone(e)) {
        if (id === 'grab') { const k = Math.atan2(P.y - e.y, P.x - e.x), d = Math.hypot(e.x - P.x, e.y - P.y); e.kx += Math.cos(k) * d * 4; e.ky += Math.sin(k) * d * 4; }
        damageEnemy(e, D * (id === 'lash' ? 2.2 : 1.6), a); gainUlt(0.02);
      }
      if (boss && boss.state !== 'dying' && boss.state !== 'intro' && boss.state !== 'eating' && inCone(boss)) damageBoss(D * (id === 'lash' ? 2.2 : 1.6));
      if (S.pvp) for (const o of players) if (o !== P && !o.down && inCone(o)) hurtPlayer(D * 1.4, P.x, P.y, o);
      break;
    }
    case 'wave':     // Амон: ударная волна Доудзимы
      P.atkAnim = C.atkTime; P.atkDir = a;
      fan(1, 0, a, { kind: 'wave', sp: 620, life: 0.75, dmg: D * 2.2, hr: 36 });
      S.shake = Math.max(S.shake, 6);
      break;
    case 'rage':     // Амон: ярость — урон и скорость
      P.buffs.kagune = Math.max(P.buffs.kagune, 6); P.buffs.speed = Math.max(P.buffs.speed, 6);
      addRing(P.x, P.y - 30, 110, '230,220,203', 0.4);
      floatText(t('ab_rage'), P.x, P.y - 120, '#e6dccb', 16);
      break;
    case 'knives':   // Джузо: веер ножей
      P.atkAnim = C.atkTime; P.atkDir = a;
      fan(5, 0.3, a, { kind: 'knife', sp: 860, life: 0.7, dmg: D * 1.5 });
      break;
    case 'rabbitdash': {   // Аято: «рывок кролика» — длинный рывок насквозь, в конце веер перьев
      const v = inputVec(), ra = Math.hypot(v.x, v.y) > 0.15 ? Math.atan2(v.y, v.x) : a;
      startLunge(ra, 380, 1250, D * 1.3, () => fan(5, 0.5, ra, { kind: 'feather', sp: 820, life: 0.55, dmg: D * 1.1 }));
      break;
    }
    case 'snakekick': {   // Нишики: удар ногой с кагуне — короткий выпад и плевок кагуне
      P.atkAnim = C.atkTime; P.atkDir = a;
      startLunge(a, 170, 900, D * 2.2, () => fan(1, 0, a, { kind: 'shard', sp: 780, life: 0.6, dmg: D * 1.8, c: '#7dff5a' }));
      break;
    }
    case 'yukimura': {   // Хайсе: Юкимура — выпад квинке и три синих осколка
      P.atkAnim = C.atkTime; P.atkDir = a;
      startLunge(a, 150, 950, D * 1.8, () => fan(3, 0.2, a, { kind: 'bolt', sp: 900, life: 0.5, dmg: D * 1.3, c: '#9fd4ff' }));
      break;
    }
    case 'amatsu':   // Мадо: Амацу — четыре клинка веером
      P.atkAnim = C.atkTime; P.atkDir = a;
      fan(4, 0.28, a, { kind: 'knife', sp: 900, life: 0.7, dmg: D * 1.4 });
      break;
    case 'dualstrike': {   // Мадо: двойной удар — два выпада подряд
      startLunge(a, 160, 1000, D * 2, () => { const b2 = aimAngle(); startLunge(b2, 160, 1000, D * 2); });
      break;
    }
    case 'proto':    // Шинохара: Прото — мощный удар квинке, ударная волна вперёд
      P.atkAnim = C.atkTime; P.atkDir = a;
      fan(1, 0, a, { kind: 'wave', sp: 700, life: 0.8, dmg: D * 3, hr: 26 });
      S.shake = Math.max(S.shake, 6);
      break;
    case 'roll': {   // Джузо: кувырок — далеко и неуязвимо, в конце кольцо ножей
      const v = inputVec(), ra = Math.hypot(v.x, v.y) > 0.15 ? Math.atan2(v.y, v.x) : a;
      startLunge(ra, 330, 1100, D * 1.2, () => { for (let i = 0; i < 12; i++) fan(1, 0, i / 12 * TAU, { kind: 'knife', sp: 600, life: 0.55, dmg: D * 1.2 }); });
      break;
    }
    case 'bolt':     // Арима: одна мощная молния насквозь
      P.atkAnim = C.atkTime; P.atkDir = a;
      fan(1, 0, a, { kind: 'bolt', sp: 1400, life: 0.6, dmg: D * 4, hr: 22, bm: 1 });
      addRing(P.x, P.y - 40, 70, '120,200,255', 0.25);
      break;
    case 'thrust':   // Арима: выпад IXA
      P.atkAnim = C.atkTime; P.atkDir = a;
      startLunge(a, 340, 1600, D * 3);
      break;
    case 'kspikes':  // Это: колья кагуне из-под земли веером перед собой
      for (let i = 0; i < 5; i++) { const aa = a + (i - 2) * 0.35, d = 150 + (i % 2) * 70; zones.push({ x: P.x + Math.cos(aa) * d, y: P.y + Math.sin(aa) * d, r: 85, t: 0.3 + Math.abs(i - 2) * 0.1, T: 0.3 + Math.abs(i - 2) * 0.1, dmg: D * 3.2, own: P, c: '214,31,51' }); }
      break;
    case 'ixawall':  // Арима: стена кольев IXA перед собой
      for (let i = 0; i < 3; i++) zones.push({ x: P.x + Math.cos(a) * (110 + i * 110), y: P.y + Math.sin(a) * (110 + i * 110), r: 95, t: 0.3 + i * 0.15, T: 0.3 + i * 0.15, dmg: D * 3.4, own: P, c: '111,211,255' });
      break;
  }
}
/* Удар по кругу радиуса R вокруг игрока: люди съедаются (дают очки), враги и босс получают урон. */
function areaHit(R, dmg, pvpMul, ultGain, cx, cy) {
  if (cx === undefined) { cx = P.x; cy = P.y; }
  for (let i = humans.length - 1; i >= 0; i--) {
    const h = humans[i];
    if (h.leaving || h.dieT >= 0) continue;
    if (Math.hypot(h.x - cx, h.y - cy) < R + h.r) { humans.splice(i, 1); eat(h); }
  }
  for (const e of enemies.slice()) if (Math.hypot(e.x - cx, e.y - cy) < R + e.r) { damageEnemy(e, dmg, Math.atan2(e.y - cy, e.x - cx)); gainUlt(ultGain); }
  if (boss && boss.state !== 'dying' && boss.state !== 'eating' && boss.state !== 'intro' && Math.hypot(boss.x - cx, boss.y - cy) < R + boss.r) { damageBoss(dmg); gainUlt(ultGain); }
  if (S.pvp) for (const o of players) if (o !== P && !o.down && Math.hypot(o.x - cx, o.y - cy) < R + o.r) hurtPlayer(dmg * pvpMul, cx, cy, o);
}
function leapLand() {
  S.shake = Math.max(S.shake, 14);
  addRing(P.x, P.y, 200, '214,31,51', 0.45);
  burst(P.x, P.y - 10, 34, ['#6b6f85', '#3a3d4f', '#e6dccb', C.kc[0]], 380, 2, 5, 0.3, 0.8);
  stain(P.x, P.y, 1.4);
  areaHit(150, C.dmg * 3.2 * dmgMul(), 0.6, 0.05);
  for (const e of enemies) { const a = Math.atan2(e.y - P.y, e.x - P.x), d = Math.hypot(e.x - P.x, e.y - P.y); if (d < 200) { e.kx += Math.cos(a) * 420; e.ky += Math.sin(a) * 420; } }
}
function useUlt() {
  if (S.mode !== 'play' || P.ult < 1 || P.ultT > 0 || P.jumpT > 0) return;
  if (P.stormT > 0 || P.rapierN > 0 || P.lunge) return;
  P.spinT = 0;
  P.ult = 0; P.atkAnim = 0;
  addScore(10, P.x, P.y - 120);
  if (P === ME) { achBump('ults'); padRumble(300, 0.9); } else if (P.local) padRumble(300, 0.9, LOC.idx);
  if (C.ult === 'storm') {
    // Тоука: «Буря» — взлетает на крыльях, неуязвима и сама засыпает всех перьями
    P.stormT = 2.6; P.stormTick = 0; S.shake = Math.max(S.shake, 8);
    addRing(P.x, P.y - 30, 160, '255,140,40', 0.45);
    return;
  }
  if (C.ult === 'frenzy') {
    // Ямори: какуджа — 6 секунд берсерка: урон, скорость, панцирь и лечение
    P.buffs.kagune = Math.max(P.buffs.kagune, 6); P.buffs.speed = Math.max(P.buffs.speed, 6); P.buffs.shield = Math.max(P.buffs.shield, 3);
    if (S.phase !== 'hunt') P.hp = Math.min(P.max, P.hp + 30);
    addRing(P.x, P.y - 20, 220, '214,31,51', 0.5); burst(P.x, P.y - 40, 50, BLOOD, 420, 2, 5, 0.4, 0.9); S.shake = Math.max(S.shake, 12);
    floatText(t('ult_frenzy'), P.x, P.y - 140, '#ff4d5e', 20);
    withPlayer(P, () => areaHit(170, CFG.ultDamage * 0.8 * dmgMul(), 0.6, 0));
    return;
  }
  if (C.ult === 'owl') {
    // Это: какуджа совы — кольцами из-под земли бьют колья кагуне
    for (let ring = 0; ring < 3; ring++) { const n = 6 + ring * 4, R = 110 + ring * 110; for (let i = 0; i < n; i++) { const aa = i / n * TAU + ring * 0.3; zones.push({ x: P.x + Math.cos(aa) * R, y: P.y + Math.sin(aa) * R, r: 80, t: 0.35 + ring * 0.25, T: 0.35 + ring * 0.25, dmg: CFG.ultDamage * 0.7 * dmgMul(), own: P, c: '214,31,51' }); } }
    addRing(P.x, P.y - 20, CFG.ultRadius, '120,220,110', 0.6); S.shake = Math.max(S.shake, 10);
    return;
  }
  if (C.ult === 'rapier') {
    // Цукияма: три молниеносных выпада рапирой по ближайшим целям
    P.rapierN = 3; P.rapierWait = 0;
    addRing(P.x, P.y - 30, 140, '170,140,255', 0.4);
    return;
  }
  P.ultT = CFG.ultTime; P.ultHit = false;
}
/* Ближайшая цель для авто-атак ульты. */
function nearestTarget(R) {
  let best = null, bd = R;
  const consider = o => { const d = Math.hypot(o.x - P.x, o.y - P.y); if (d < bd) { bd = d; best = o; } };
  if (boss && boss.state !== 'dying' && boss.state !== 'intro') consider(boss);
  for (const e of enemies) consider(e);
  if (S.pvp) for (const o of players) if (o !== P && !o.down) consider(o);
  if (!best) for (const h of humans) if (!h.leaving && h.dieT < 0) consider(h);
  return best;
}
function updateUltStates(dt) {
  if (P.stormT > 0) {
    P.stormT -= dt; P.stormTick -= dt;
    if (P.stormTick <= 0) {
      P.stormTick = 0.085;
      const tg = nearestTarget(520), a = tg ? Math.atan2(tg.y - P.y, tg.x - P.x) + rand(-0.12, 0.12) : rand(0, TAU);
      fan(1, 0, a, { kind: 'feather', sp: 900, life: 0.6, dmg: CFG.ultDamage * 0.24 * dmgMul(), bm: 0.18, pm: 0.3 });
    }
    if (Math.random() < 0.6) particles.push({ x: P.x + rand(-26, 26), y: P.y - rand(30, 90), vx: rand(-40, 40), vy: rand(-60, -10), life: 0.4, max: 0.4, r: rand(2, 4), c: Math.random() < 0.7 ? '#ff7a2a' : '#5a8cff' });
  }
  if (P.rapierN > 0 && !P.lunge) {
    P.rapierWait -= dt;
    if (P.rapierWait <= 0) {
      P.rapierN--; P.rapierWait = 0.1;
      const tg = nearestTarget(520), a = tg ? Math.atan2(tg.y - P.y, tg.x - P.x) : P.look;
      const dist = tg ? clamp(Math.hypot(tg.x - P.x, tg.y - P.y) + 60, 160, 420) : 300;
      P.inv = Math.max(P.inv, 0.25);
      startLunge(a, dist, 1900, CFG.ultDamage * 0.55 * dmgMul(), () => {
        addRing(P.x, P.y - 30, 110, '170,140,255', 0.3);
        burst(P.x, P.y - 40, 18, ['#ffe3e6', '#8f6bff', '#d61f33'], 320, 1.5, 4, 0.25, 0.6);
        S.shake = Math.max(S.shake, 8);
      });
    }
  }
  if (P.vortex) {
    // Ризе: водоворот кагуне — тянет всех к центру и перемалывает
    const V = P.vortex;
    V.t -= dt; V.tick -= dt;
    for (const e of enemies) { const d = Math.hypot(V.x - e.x, V.y - e.y); if (d < 460 && d > 20) { e.x += (V.x - e.x) / d * 230 * dt; e.y += (V.y - e.y) / d * 230 * dt; } }
    for (let i = humans.length - 1; i >= 0; i--) { const h = humans[i]; if (h.leaving || h.dieT >= 0) continue; const d = Math.hypot(V.x - h.x, V.y - h.y); if (d < 460) { h.x += (V.x - h.x) / Math.max(d, 1) * 260 * dt; h.y += (V.y - h.y) / Math.max(d, 1) * 260 * dt; if (d < 70) { humans.splice(i, 1); eat(h); } } }
    if (V.tick <= 0) { V.tick = 0.3; areaHit(170, C.dmg * 1.1 * dmgMul(), 0.4, 0.01, V.x, V.y); if (Math.random() < 0.5) addRing(V.x, V.y - 10, 180, '140,20,40', 0.3); }
    if (V.t <= 0) P.vortex = null;
  }
}
function ultImpact() {
  P.ultHit = true; S.shake = 18;
  const dmg = CFG.ultDamage * dmgMul();
  if (C.ult === 'crescents') {
    // Цукияма: взрыв вокруг + веер полумесяцев, которые летят дальше и добивают всех на пути
    const n = 24, phit = new Set([P.id]);   // по сопернику полумесяцы попадают один раз
    for (let i = 0; i < n; i++) { const a = i / n * TAU; pshots.push({ x: P.x + Math.cos(a) * 40, y: P.y + Math.sin(a) * 40, a, sp: 620, life: 1.25, dmg, hit: new Set(['boss']), own: P, phit }); }
    addRing(P.x, P.y - 20, CFG.ultRadius, '255,90,110', 0.5);
    burst(P.x, P.y - 40, 40, ['#ffe3e6', '#d61f33'], 420, 2, 5, 0.4, 0.9);
  } else if (C.ult === 'knives') {
    // Джузо: кольцо ножей Скорпион + удар косой вокруг; «сшитая казнь» — взрыв и воронка
    if (JZ.ready) { jzFx.push({ x: P.x, y: P.y, t: 0 }); emit('jz', Math.round(P.x), Math.round(P.y)); }
    const n = 22, phit = new Set([P.id]);
    for (let i = 0; i < n; i++) { const a = i / n * TAU; pshots.push({ kind: 'knife', x: P.x + Math.cos(a) * 30, y: P.y + Math.sin(a) * 30, a, sp: 640, life: 1.1, dmg, hit: new Set(['boss']), own: P, phit }); }
    addRing(P.x, P.y - 20, CFG.ultRadius, '200,16,46', 0.5);
    burst(P.x, P.y - 40, 40, ['#d9dde8', '#c8102e'], 420, 2, 5, 0.4, 0.9);
  } else if (C.ult === 'narukami') {
    // Арима: Наруками — молнии бьют всех вокруг; IXA: удар копьём с неба — шар молний и воронка
    if (AR.ready) { jzFx.push({ x: P.x, y: P.y, t: 0, k: 'a' }); emit('jz', Math.round(P.x), Math.round(P.y), 'a'); }
    addRing(P.x, P.y - 20, CFG.ultRadius, '120,200,255', 0.55);
    burst(P.x, P.y - 40, 50, ['#f2fbff', '#6fd3ff', '#2a5f99'], 520, 2, 5, 0.4, 1);
    const tg = enemies.filter(e => Math.hypot(e.x - P.x, e.y - P.y) < CFG.ultRadius + e.r);
    if (boss && boss.state !== 'dying') tg.push(boss);
    for (const o of tg) { addRing(o.x, o.y - 40, 50, '200,235,255', 0.3); burst(o.x, o.y - 60, 10, ['#ffffff', '#6fd3ff'], 300, 1.5, 3, 0.2, 0.5); }
  } else if (C.ult === 'quake') {
    // Амон: удар Доудзимой о землю
    addRing(P.x, P.y, CFG.ultRadius, '230,220,203', 0.55);
    burst(P.x, P.y - 10, 60, ['#6b6f85', '#3a3d4f', '#e6dccb', '#9aa0b4'], 520, 2, 6, 0.5, 1.1);
    for (const e of enemies) { const a = Math.atan2(e.y - P.y, e.x - P.x); e.kx += Math.cos(a) * 600; e.ky += Math.sin(a) * 600; }
  } else if (C.ult === 'vortex') {
    // Ризе: водоворот кагуне — затягивает всех к центру
    addRing(P.x, P.y - 20, CFG.ultRadius, '140,20,40', 0.6);
    burst(P.x, P.y - 40, 70, ['#8c1428', '#d61f33', '#c9b3e6', '#3a0d18'], 480, 2, 6, 0.5, 1.2);
    for (const e of enemies) { const a = Math.atan2(P.y - e.y, P.x - e.x); e.kx += Math.cos(a) * 500; e.ky += Math.sin(a) * 500; }
    P.vortex = { x: P.x, y: P.y, t: 3.4, tick: 0.3 };
  } else if (C.ult === 'talon') {
    // Аято: «Сокрушающий коготь» — шар молний, луч и воронка + кольцо перьев
    fxPush('b');
    const n = 18, phit = new Set([P.id]);
    for (let i = 0; i < n; i++) { const a = i / n * TAU; pshots.push({ kind: 'feather', x: P.x + Math.cos(a) * 30, y: P.y + Math.sin(a) * 30, a, sp: 700, life: 1, dmg: dmg * 0.6, hit: new Set(['boss']), own: P, phit }); }
    addRing(P.x, P.y - 20, CFG.ultRadius, '120,190,255', 0.55);
    burst(P.x, P.y - 40, 50, ['#e8f6ff', '#6fd3ff', '#ff6a2a'], 520, 2, 6, 0.4, 1);
  } else if (C.ult === 'sasaki') {
    // Хайсе: «Ярость Сасаки» — ринкаку и Юкимура: удар вокруг и волна синих осколков
    fxPush('q');
    const n = 14, phit = new Set([P.id]);
    for (let i = 0; i < n; i++) { const a = i / n * TAU; pshots.push({ kind: 'bolt', x: P.x + Math.cos(a) * 30, y: P.y + Math.sin(a) * 30, a, sp: 760, life: 0.9, dmg: dmg * 0.6, hit: new Set(['boss']), own: P, phit }); }
    addRing(P.x, P.y - 20, CFG.ultRadius, '170,90,255', 0.55);
    burst(P.x, P.y - 40, 50, ['#e9d7ff', '#a85cff', '#9fd4ff'], 500, 2, 6, 0.4, 1);
  } else if (C.ult === 'snake') {
    // Нишики: «Укус змеи» — бикаку затягивает всех к центру и жалит
    fxPush('n');
    addRing(P.x, P.y - 20, CFG.ultRadius, '214,31,51', 0.55);
    burst(P.x, P.y - 40, 50, ['#ff4d5e', '#8c1428', '#7dff5a'], 480, 2, 6, 0.4, 1);
    for (const e of enemies) { const a = Math.atan2(P.y - e.y, P.x - e.x); e.kx += Math.cos(a) * 520; e.ky += Math.sin(a) * 520; }
    P.vortex = { x: P.x, y: P.y, t: 2.2, tick: 0.3 };
  } else if (C.ult === 'maelstrom') {
    // Мадо: «Вихрь Амацу» — кольцо клинков и синий взрыв
    const n = 20, phit = new Set([P.id]);
    for (let i = 0; i < n; i++) { const a = i / n * TAU; pshots.push({ kind: 'knife', x: P.x + Math.cos(a) * 30, y: P.y + Math.sin(a) * 30, a, sp: 720, life: 1, dmg: dmg * 0.55, hit: new Set(['boss']), own: P, phit }); }
    addRing(P.x, P.y - 20, CFG.ultRadius, '150,200,255', 0.55);
    burst(P.x, P.y - 40, 50, ['#ffffff', '#cfe3ff', '#6fd3ff'], 520, 2, 6, 0.4, 1);
  } else if (C.ult === 'arata') {
    // Шинохара: «Перегрузка Арата» — броня: щит и сила на 5 секунд, удар о землю
    fxPush('p');
    P.buffs.shield = Math.max(P.buffs.shield, 5); P.buffs.kagune = Math.max(P.buffs.kagune, 5);
    addRing(P.x, P.y, CFG.ultRadius, '111,211,255', 0.55);
    burst(P.x, P.y - 10, 60, ['#6b6f85', '#cfe3ff', '#6fd3ff'], 520, 2, 6, 0.5, 1.1);
    for (const e of enemies) { const a = Math.atan2(e.y - P.y, e.x - P.x); e.kx += Math.cos(a) * 600; e.ky += Math.sin(a) * 600; }
  } else if (C.ult === 'phoenix') {
    addRing(P.x, P.y - 20, CFG.ultRadius, '255,140,40', 0.55);
    burst(P.x, P.y - 30, 70, ['#ffb347', '#ff5a1f', '#ffe08a', '#5a8cff'], 560, 2, 6, 0.5, 1.2);
  } else {
    addRing(P.x, P.y - 20, CFG.ultRadius, '214,31,51', 0.55);
    burst(P.x, P.y - 30, 60, BLOOD, 520, 2, 6, 0.5, 1.1);
  }
  for (const h of humans) {
    if (h.leaving || h.dieT >= 0) continue;
    const d = Math.hypot(h.x - P.x, h.y - P.y);
    if (d < CFG.ultRadius) h.dieT = d / 900;
  }
  for (const e of enemies.slice()) if (Math.hypot(e.x - P.x, e.y - P.y) < CFG.ultRadius + e.r) damageEnemy(e, dmg, Math.atan2(e.y - P.y, e.x - P.x));
  if (boss && boss.state !== 'dying' && boss.state !== 'intro') {
    if (Math.hypot(boss.x - P.x, boss.y - P.y) < CFG.ultRadius + boss.r) damageBoss(dmg);
  }
  if (S.pvp) for (const o of players) if (o !== P && !o.down && Math.hypot(o.x - P.x, o.y - P.y) < CFG.pvpUltRadius + o.r) hurtPlayer(dmg * CFG.pvpUltMul, P.x, P.y, o);
}
function startBoss(forceId) {
  S.bossHit = false; S.ev = null; S.eliteLeft = 0;
  if (S.lvl && !S.pvp && CKPT_DIFFS.includes(S.diff) && NET.role !== 'guest') {
    const fresh = !checkpoint || checkpoint.lv !== S.lvl.id;
    checkpoint = { lv: S.lvl.id, diff: S.diff, score: S.score, kills: S.kills, time: S.time, b2: !!S.boss2Done };
    if (fresh) setTimeout(() => { if (S.mode === 'play' && S.phase === 'boss') floatText(t('ckptSaved'), ME.x, ME.y - 150, '#5ee08a', 16); }, 3200);
  }
  S.phase = 'boss';
  for (const h of humans) { h.leaving = true; h.state = 'flee'; }
  const order = C.bosses || ['tsukiyama'];
  let id = forceId || order.find(x => !beaten.includes(x)) || pick(order);
  if (forceId && forceId === P.char) id = forceId === 'kaneki' ? 'tsukiyama' : 'kaneki';   // не драться с самим собой
  const spot = freeSpotAround(P.x, P.y, 380, 520, 44) || { x: W / 2, y: H / 2 };
  const bossHp = Math.round((S.lvl ? (S.boss2Done && S.lvl.bossHp2 || S.lvl.bossHp) : CFG.bossHp) * DF().boss * (isCoop() ? CFG.coopBossHp : 1) * endlessK().hp);
  for (const pl of players) if (pl.perks && pl.perks.includes('shield')) pl.buffs.shield = Math.max(pl.buffs.shield, 6);
  boss = { id, D: BOSSES[id], x: spot.x, y: spot.y, r: 24, hp: bossHp, max: bossHp, state: 'intro', t: 1.8, T: 1.8, a: Math.atan2(P.y - spot.y, P.x - spot.x),
    cd: 1, lockA: 0, anim: 0, hurt: 0, enraged: false, swipeFx: 0, dashHit: false, visible: true, lastAtk: '' };
  addRing(spot.x, spot.y, 200, '167,123,255', 0.7);
  burst(spot.x, spot.y - 40, 40, ['#e6dccb', '#a77bff', '#d61f33'], 300, 2, 5, 0.4, 1);
  for (const p of players) { p.hp = p.max; p.down = false; p.rev = 0; }
  S.lastBossId = id;
  emit('boss', id);
  $('bossName').textContent = t('boss_' + id);
  $('hpWrap').hidden = false; $('bossWrap').hidden = false;
  banner(t('bossBanner_' + id), t('bossSub_' + id), 3);
  startBossMusic();
}

/* ================= задания глав =================
   У главы может быть obj — своё задание вместо обычных волн:
   defend — защити союзника (волны идут, враги лезут к нему); rescue — освободи пленников;
   stealth — проберись мимо патрулей; chase — догони беглеца до конца таймера;
   escape — убеги от неуязвимого преследователя. Потом — босс.
   mods: dark — темно всю главу, noheal — не лечишься. ally — с тобой дерётся союзник (ИИ). */
const OBJ_ANIM = { touka: ['t_ready', 0], hinami: ['w_idle', 0], eto: ['e_sway', 0] };
const pickFar = (x, y, minD) => {
  let best = null, bd = -1;
  for (let i = 0; i < 60; i++) {
    const px = rand(120, W - 120), py = rand(120, H - 120);
    if (!freeAt(px, py, 26)) continue;
    const d = Math.hypot(px - x, py - y);
    if (d > bd && d > minD * 0.6) { bd = d; best = { x: px, y: py }; }
  }
  return best || { x: W - x, y: H - y };
};
function objStart(L) {
  const o = L.obj; if (!o) { S.obj = null; return; }
  S.obj = { type: o.type, t: 0, done: false };
  const O = S.obj, hpK = DF().hp;
  if (o.type === 'defend') {
    const sp = freeSpotAround(ME.x, ME.y, 60, 140, 18) || { x: ME.x + 80, y: ME.y };
    O.npc = { npc: true, x: sp.x, y: sp.y, r: 16, hp: Math.round(320 / Math.max(0.6, hpK * 0.8)), max: 0, who: o.npc || 'touka', down: false, visible: true, hurt: 0, a: 0 };
    O.npc.max = O.npc.hp;
    return;   // волны идут как обычно
  }
  S.phase = 'obj'; S.wave = 0; S.waveSpawn = 0; S.enemyT = 2;
  if (o.type === 'rescue') {
    O.cages = []; O.need = o.n || 4;
    for (let k = 0; k < 60 && O.cages.length < O.need; k++) {
      const sp = freeSpotAround(ME.x, ME.y, 380, 1100, 30);
      if (sp && O.cages.every(c => Math.hypot(c.x - sp.x, c.y - sp.y) > 320)) O.cages.push({ x: sp.x, y: sp.y, prog: 0, freed: false });
    }
    O.need = O.cages.length;
  } else if (o.type === 'stealth') {
    O.goal = pickFar(ME.x, ME.y, 1300); O.guards = []; O.alarm = false;
    const n = o.n || 9, dx = O.goal.x - ME.x, dy = O.goal.y - ME.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    for (let i = 0; i < n; i++) {
      const k = 0.2 + 0.75 * (i + 0.5) / n, off = (i % 2 ? 1 : -1) * rand(40, 200);
      let gx = ME.x + dx * k + nx * off, gy = ME.y + dy * k + ny * off;
      const sp = freeSpotAround(gx, gy, 0, 120, 16); if (sp) { gx = sp.x; gy = sp.y; }
      const pa = Math.random() < 0.5 ? Math.atan2(ny, nx) : Math.atan2(dy, dx), pl = rand(110, 200);
      O.guards.push({ x: gx, y: gy, x0: gx, y0: gy, pa, pl, ph: rand(0, TAU), a: pa, sus: 0, walk: rand(0, 9), id: uid++ });
    }
  } else if (o.type === 'chase') {
    O.T = o.time || 75;
    const sp = freeSpotAround(ME.x, ME.y, 300, 420, 18) || { x: ME.x + 350, y: ME.y };
    const hp = Math.round((o.hp || 320) * hpK);
    O.runner = { id: uid++, type: 'ghoul', runner: true, who: o.who || 'touka', x: sp.x, y: sp.y, r: 14, hp, max: hp, spd: o.spd || 255, dmg: 8, state: 'move', t: 0, a: 0, walk: 0, hurt: 0, op: 1, kx: 0, ky: 0, cd: 2, strafe: 1 };
    enemies.push(O.runner);
  } else if (o.type === 'escape') {
    O.goal = pickFar(ME.x, ME.y, 1400);
    const sp = freeSpotAround(ME.x, ME.y, 420, 520, 20) || { x: ME.x - 450, y: ME.y };
    O.pursuer = { id: uid++, type: 'ghoul', pursuer: true, who: o.who || 'eto', x: sp.x, y: sp.y, r: 18, hp: 1, max: 1, spd: (o.spd || 0.8) * C.speed, dmg: 30, state: 'move', t: 0, a: 0, walk: 0, hurt: 0, op: 0.2, kx: 0, ky: 0, cd: 1.5, strafe: 1 };
    enemies.push(O.pursuer);
  }
  setTimeout(() => { if (S.mode === 'play' && S.obj && !S.obj.done) banner(t('obj_' + o.type), t('objSub_' + o.type, O.need || ''), 3.2); }, 2900);
}
function objDone() {
  const O = S.obj; if (!O || O.done) return;
  O.done = true;
  if (O.pursuer) { burst(O.pursuer.x, O.pursuer.y - 40, 40, ['#3f7a36', '#c4ff9e', '#0f2a0c'], 380, 2, 5, 0.4, 0.9); const i = enemies.indexOf(O.pursuer); if (i >= 0) enemies.splice(i, 1); }
  if (O.guards) O.guards.length = 0;
  for (const e of enemies.slice()) if (!e.runner) { bloodBurst(e.x, e.y - 30, 10); }
  enemies.length = 0; spikes.length = 0;
  S.objBonus = (S.objBonus || 0) + 1;
  banner(t('objDone'), t('objDoneSub'), 2.4);
  S.objBossT = 2.4;
}
function objFail(key) {
  if (!S.obj || S.obj.done || S.mode !== 'play') return;
  S.objFail = key; S.obj.done = true;
  banner(t(key), '', 2.4);
  lose();
}
function npcHurt(n, dmg, sx, sy) {
  if (S.mode !== 'play' || n.down || n.inv > 0) return;
  dmg = Math.max(1, Math.round(dmg * DF().dmg));
  n.hp = Math.max(0, n.hp - dmg); n.hurt = 0.15; n.inv = 0.25;
  floatText('-' + dmg, n.x, n.y - 95, '#ff6b7a', 16); bloodBurst(n.x, n.y - 35, 6);
  if (n.hp <= 0) { n.down = true; objFail('objFailDefend'); }
}
const objNpc = () => S.obj && S.obj.npc && !S.obj.npc.down ? S.obj.npc : null;
function updateObj(dt) {
  const O = S.obj; if (!O) return;
  if (O.npc) { const n = O.npc; n.hurt = Math.max(0, n.hurt - dt); n.inv = (n.inv || 0) - dt; if (!n.down && !enemies.some(e => Math.hypot(e.x - n.x, e.y - n.y) < 220)) n.hp = Math.min(n.max, n.hp + dt * 3); const e = enemies[0]; if (e) n.a = Math.atan2(e.y - n.y, e.x - n.x); }
  if (S.objBossT > 0) { S.objBossT -= dt; if (S.objBossT <= 0) { S.objBossT = 0; startBoss(lvlBoss(S.lvl)); } return; }
  if (O.done || S.phase !== 'obj') return;
  O.t += dt;
  const pls = alivePlayers();
  const spawnSome = (every, cap) => { S.enemyT -= dt; if (S.enemyT <= 0 && enemies.filter(e => !e.runner && !e.pursuer).length < Math.round(cap * DF().cnt * (isCoop() ? CFG.coopEnemies : 1))) { spawnEnemy(); S.enemyT = every; } };
  if (O.type === 'rescue') {
    let freed = 0;
    for (const c of O.cages) {
      if (c.freed) { freed++; continue; }
      const near = pls.some(p => Math.hypot(p.x - c.x, p.y - c.y) < 75);
      c.prog = near ? c.prog + dt / 1.6 : Math.max(0, c.prog - dt * 0.4);
      if (c.prog >= 1) { c.freed = true; freed++; burst(c.x, c.y - 40, 24, ['#e6dccb', '#5ee08a', '#ffffff'], 300, 2, 4, 0.3, 0.7); floatText(t('objFreed', freed + '/' + O.need), c.x, c.y - 110, '#5ee08a', 18); addScore(5, c.x, c.y - 80); }
    }
    spawnSome(Math.max(0.8, 2.2 - freed * 0.35), 5 + freed * 2);
    if (freed >= O.need) objDone();
  } else if (O.type === 'stealth') {
    for (let i = O.guards.length - 1; i >= 0; i--) {
      const g = O.guards[i];
      g.ph += dt * 0.55; const k = Math.sin(g.ph);
      const nx = g.x0 + Math.cos(g.pa) * g.pl * k, ny = g.y0 + Math.sin(g.pa) * g.pl * k;
      const mvx = nx - g.x, mvy = ny - g.y;
      if (Math.hypot(mvx, mvy) > 0.5) { g.a = lerpAng(g.a, Math.atan2(mvy, mvx), dt * 5); g.walk += dt * 7; }
      if (freeAt(nx, ny, 14)) { g.x = nx; g.y = ny; }
      let seen = false;
      for (const p of pls) {
        const d = Math.hypot(p.x - g.x, p.y - g.y), pa = Math.atan2(p.y - g.y, p.x - g.x);
        if (d < 270 && angDiff(pa, g.a) < 0.62 && lineClear(g.x, g.y - 20, p.x, p.y - 20)) seen = true;
        if (d < 62 && !seen && g.sus < 0.6 && (p.atkAnim > 0 || p.lunge || p.dashT > 0)) {   // тихо снял охранника со спины
          O.guards.splice(i, 1); bloodBurst(g.x, g.y - 30, 18); addCorpse(g.x, g.y, 'c', Math.cos(g.a) < 0);
          floatText(t('objSilent'), g.x, g.y - 110, '#5ee08a', 16); withPlayer(p, () => addScore(3, g.x, g.y - 80));
          seen = null; break;
        }
      }
      if (seen === null) continue;
      g.sus = seen ? g.sus + dt / 0.65 : Math.max(0, g.sus - dt * 0.5);
      if (g.sus >= 1 && !O.alarm) {
        O.alarm = true; banner(t('objAlarm'), t('objAlarmSub'), 2.4); S.shake = 10;
        for (const q of O.guards) { const typ = S.fac === 'ccg' ? 'rghoul' : 'ccg', d0 = ENEMIES[typ], m0 = waveMul(); enemies.push({ id: uid++, type: typ, x: q.x, y: q.y, r: d0.r, hp: d0.hp * m0.hp, max: d0.hp * m0.hp, spd: d0.speed * m0.spd, dmg: d0.dmg * m0.dmg, state: 'move', t: 0, a: q.a, walk: 0, hurt: 0, op: 1, kx: 0, ky: 0, cd: rand(0.4, 1), strafe: 1 }); }
        O.guards.length = 0;
        for (let k = 0; k < 4; k++) spawnEnemy();
        break;
      }
    }
    if (O.alarm) spawnSome(1.6, 8);
    if (pls.some(p => Math.hypot(p.x - O.goal.x, p.y - O.goal.y) < 85)) { if (!O.alarm) floatText(t('objGhost'), ME.x, ME.y - 150, '#ffd166', 20), S.objBonus = (S.objBonus || 0) + 1; objDone(); }
  } else if (O.type === 'chase') {
    O.T -= dt;
    spawnSome(3.2, 4);
    if (O.T <= 0) objFail('objFailChase');
  } else if (O.type === 'escape') {
    spawnSome(2.4, 5);
    if (pls.some(p => Math.hypot(p.x - O.goal.x, p.y - O.goal.y) < 90)) objDone();
  }
}
/* поведение беглеца и преследователя (они — враги с особым флагом) */
function updateSpecialEnemy(e, dt, T, d, ang) {
  if (e.runner) {
    const far = d > 880, close = d < 230;
    let a = ang + Math.PI + Math.sin(S.time * 0.9 + e.id) * 0.7;
    const mv = steer(e, a, 50), sp = e.spd * (far ? 0.45 : close ? 1.18 : 1);
    e.x += Math.cos(mv) * sp * dt; e.y += Math.sin(mv) * sp * dt; e.moving = true; e.a = mv;
    e.cd -= dt;
    if (e.cd <= 0 && d < 520) { e.cd = rand(2, 3); for (let i = -1; i <= 1; i++) spikes.push({ kind: 'feather', x: e.x, y: e.y, a: ang + i * 0.2, sp: 520, life: 1.3, dmg: e.dmg }); }
    return true;
  }
  if (e.pursuer) {
    e.wait = (e.wait === undefined ? 3 : e.wait) - dt;
    if (e.wait > 0) { e.op = 0.25 + 0.25 * Math.sin(S.time * 6); e.moving = false; return true; }
    e.op = Math.min(1, e.op + dt);
    const mv = steer(e, ang, 60);
    e.x += Math.cos(mv) * e.spd * dt; e.y += Math.sin(mv) * e.spd * dt; e.moving = true; e.a = ang;
    e.cd -= dt;
    if (d < 58 && e.cd <= 0) { e.cd = 1.2; hurtPlayer(e.dmg, e.x, e.y, T); addRing(e.x, e.y - 30, 90, '120,220,110', 0.3); }
    if (Math.random() < dt * 2) particles.push({ x: e.x + rand(-10, 10), y: e.y - rand(20, 70), vx: 0, vy: -20, life: 0.5, max: 0.5, r: rand(3, 6), c: 'rgba(120,220,110,0.5)' });
    return true;
  }
  return false;
}
function drawSpecialEnemy(e) {
  const flip = Math.cos(e.a) < 0;
  if (e.runner) {
    shadow(e.x, e.y, 15);
    drawSprite(e.moving ? 't_run' : 't_ready', e.moving ? Math.floor(S.time * 12) % 5 : 0, e.x, e.y, 1.5, flip, 1, e.hurt > 0 ? 0.7 : 0);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(e.x - 26, e.y - 118, 52, 5);
    ctx.fillStyle = '#ffd166'; ctx.fillRect(e.x - 26, e.y - 118, 52 * Math.max(0, e.hp / e.max), 5);
    return true;
  }
  if (e.pursuer) {
    const g = ctx.createRadialGradient(e.x, e.y - 50, 8, e.x, e.y - 50, 90);
    g.addColorStop(0, 'rgba(120,220,110,0.3)'); g.addColorStop(1, 'rgba(120,220,110,0)');
    ctx.fillStyle = g; ctx.fillRect(e.x - 90, e.y - 140, 180, 180);
    shadow(e.x, e.y, 20);
    drawSprite('e_sway', Math.floor(S.time * 6) % 4, e.x, e.y, 1.45, flip, e.op, 0);
    return true;
  }
  return false;
}
/* мир: клетки, патрули с конусами, цель, союзник-NPC */
function drawObjGround() {
  const O = S.obj; if (!O || S.mode === 'menu') return;
  if (O.goal && !O.done) {
    const pl = 0.5 + 0.5 * Math.sin(S.time * 4);
    ctx.strokeStyle = 'rgba(255,209,102,' + (0.5 + pl * 0.4) + ')'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(O.goal.x, O.goal.y, 85, 40, 0, 0, TAU); ctx.stroke();
    ctx.fillStyle = 'rgba(255,209,102,0.12)'; ctx.fill();
  }
  if (O.guards) for (const g of O.guards) {
    ctx.fillStyle = g.sus > 0.05 ? 'rgba(255,70,70,' + (0.12 + g.sus * 0.25) + ')' : 'rgba(255,230,120,0.10)';
    ctx.beginPath(); ctx.moveTo(g.x, g.y); ctx.arc(g.x, g.y, 270, g.a - 0.62, g.a + 0.62); ctx.closePath(); ctx.fill();
  }
  if (O.cages) for (const c of O.cages) {
    ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(c.x, c.y, 34, 12, 0, 0, TAU); ctx.fill();
    if (c.prog > 0 && !c.freed) { ctx.strokeStyle = '#5ee08a'; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(c.x, c.y, 44, 18, 0, -Math.PI / 2, -Math.PI / 2 + TAU * c.prog); ctx.stroke(); }
  }
}
function drawObjActors(list) {
  const O = S.obj; if (!O) return;
  if (O.guards) for (const g of O.guards) list.push({ y: g.y, fn: () => {
    shadow(g.x, g.y, 14);
    drawSprite('c_walk', Math.floor(g.walk) % 4, g.x, g.y, 1.05, Math.cos(g.a) < 0, 1, 0);
    if (g.sus > 0.05) { ctx.fillStyle = g.sus > 0.7 ? '#ff4d5e' : '#ffd166'; ctx.font = '900 22px Unbounded, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(g.sus > 0.7 ? '!' : '?', g.x, g.y - 108); }
  } });
  if (O.cages) for (const c of O.cages) list.push({ y: c.y, fn: () => {
    if (!c.freed) drawSprite('w_idle', 0, c.x, c.y, 0.95, false, 1, 0);
    ctx.strokeStyle = c.freed ? 'rgba(160,165,180,0.35)' : '#9aa0b4'; ctx.lineWidth = 3;
    ctx.strokeRect(c.x - 30, c.y - 100, 60, 100);
    if (!c.freed) for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(c.x + k * 12, c.y - 100); ctx.lineTo(c.x + k * 12, c.y); ctx.stroke(); }
  } });
  const n = O.npc;
  if (n && !n.down) list.push({ y: n.y, fn: () => {
    shadow(n.x, n.y, 15);
    const A = OBJ_ANIM[n.who] || OBJ_ANIM.touka;
    drawSprite(A[0], A[1], n.x, n.y, 1.45, Math.cos(n.a) < 0, 1, n.hurt > 0 ? 0.7 : 0);
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(n.x - 30, n.y - 125, 60, 6);
    ctx.fillStyle = n.hp < n.max * 0.35 ? '#ff6b7a' : '#5ee08a'; ctx.fillRect(n.x - 30, n.y - 125, 60 * n.hp / n.max, 6);
    ctx.font = '700 11px Unbounded, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    const nm = t('char_' + n.who) || n.who; ctx.strokeText(nm, n.x, n.y - 132); ctx.fillStyle = '#6fd3ff'; ctx.fillText(nm, n.x, n.y - 132);
  } });
}
/* стрелка к цели задания у края экрана */
function drawObjPointer(c) {
  const O = S.obj; if (!O || O.done || S.mode !== 'play') return;
  const tg = O.goal ? [O.goal] : O.cages ? O.cages.filter(k => !k.freed) : O.runner ? [O.runner] : [];
  for (const g of tg) {
    const sx = (g.x - c.x) * ZOOM + VW / 2, sy = (g.y - 50 - c.y) * ZOOM + VH / 2, m = 46;
    if (sx > m && sx < VW - m && sy > 110 && sy < VH - m) continue;
    const a = Math.atan2(sy - VH / 2, sx - VW / 2);
    ctx.save(); ctx.translate(clamp(sx, m, VW - m), clamp(sy, 110, VH - m)); ctx.rotate(a);
    ctx.fillStyle = O.cages ? 'rgba(94,224,138,0.95)' : 'rgba(255,209,102,0.95)'; ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-8, -12); ctx.lineTo(-3, 0); ctx.lineTo(-8, 12); ctx.closePath(); ctx.fill(); ctx.restore();
  }
}
function objLabel() {
  const O = S.obj; if (!O) return '';
  if (O.npc && S.phase === 'waves') return t('objLbl_defend', t('char_' + O.npc.who) + ' ' + Math.ceil(O.npc.hp / O.npc.max * 100) + '%');
  if (S.phase !== 'obj' || O.done) return '';
  if (O.type === 'rescue') return t('objLbl_rescue', O.cages.filter(c => c.freed).length + '/' + O.need);
  if (O.type === 'stealth') return t(O.alarm ? 'objLbl_alarm' : 'objLbl_stealth');
  if (O.type === 'chase') return t('objLbl_chase', Math.max(0, Math.ceil(O.T)) + 's');
  if (O.type === 'escape') return t('objLbl_escape');
  return '';
}
/* союзник под управлением игры */
function addAlly(id) {
  const G = makePlayer(ME.x - 70, ME.y + 20, id, 'ai', { lv: Math.max(1, Math.round(charLv(ME.char) * 0.8)) });
  G.remote = true; G.ai = true; G.name = t('char_' + id); G.input = { mx: 0, my: 0, ds: 0, us: 0, as: 0, qs: 0, rs: 0, fs: 0, atk: false };
  collideCircle(G); players.push(G);
  return G;
}
function updateAI(pl, dt) {
  const I = pl.input; pl.aiT = (pl.aiT || 0) - dt;
  let tg = null, bd = 760;
  for (const e of enemies) { if (e.pursuer) continue; const d = Math.hypot(e.x - pl.x, e.y - pl.y); if (d < bd) { bd = d; tg = e; } }
  if (boss && boss.state !== 'dying' && boss.state !== 'intro') { const d = Math.hypot(boss.x - pl.x, boss.y - pl.y); if (d < bd + 200) { bd = d; tg = boss; } }
  const me = ME;
  let gx, gy, want;
  if (me && me.down) { gx = me.x; gy = me.y; want = 30; tg = null; }
  else if (tg) { gx = tg.x; gy = tg.y; want = pl.C.range * 0.75; }
  else { gx = me.x; gy = me.y; want = 120; }
  const dx = gx - pl.x, dy = gy - pl.y, d = Math.hypot(dx, dy);
  if (d > want) { I.mx = dx / d; I.my = dy / d; } else if (tg) { const s = Math.sin(S.time * 1.3 + pl.x * 0.01) > 0 ? 1 : -1; I.mx = -dy / d * 0.4 * s; I.my = dx / d * 0.4 * s; } else { I.mx = 0; I.my = 0; }
  I.aim = tg ? Math.atan2(tg.y - pl.y, tg.x - pl.x) : undefined;
  I.atk = !!tg && d < pl.C.range * 1.1;
  if (tg && pl.aiT <= 0) {
    pl.aiT = rand(1.6, 3.2);
    if (pl.ult >= 1 && d < 300) I.us++;
    else if (pl.pow >= SKILLS.spin.cost && d < 220) I.fs++;
    else if (pl.pow >= SKILLS.shot.cost) I.qs++;
  }
}

/* Глава в два боя: после первого босса — сценка, и приходит второй (Это) */
const boss2For = (L, host) => (L.boss2 === host ? (host === 'eto' ? 'arima' : 'eto') : L.boss2);
function startBoss2() {
  const L = S.lvl; S.boss2Done = true;
  unlockFromBoss(S.lastBoss);
  setMode('story2');   // пока идёт сценка — игра на паузе
  const go = () => {
    closeCut(); showScreen(null); setMode('play'); last = performance.now();
    if (storyQte !== null) {
      if (storyQte) for (const p of players) { p.ult = Math.max(p.ult, 0.5); p.pow = Math.max(p.pow, 8); }
      floatText(t(storyQte ? 'qteBonus' : 'qtePenalty'), ME.x, ME.y - 150, storyQte ? '#ffd166' : '#ff6b7a', 18);
      if (!storyQte) for (const p of players) p.hp = Math.round(p.max * 0.75);
      storyQte = null;
    }
    startBoss(boss2For(L, players[0] ? players[0].char : selected));
  };
  const s = !NET.inGame && storyChapter(L.id, S.fac || 'ghoul');
  if (s && s.ch.mid) {
    const planned = L.boss2, real = boss2For(L, players[0] ? players[0].char : selected);
    playCut({ lines: s.ch.mid, scene: s.ch.scene, fac: S.fac || 'ghoul', lv: L.id, part: 'mid', me: ME ? ME.char : selected, partner: (players.find(p => p !== ME) || {}).char || null, planned, real }, go);
  } else { banner(t('boss_' + boss2For(L, selected)), t('boss2Sub'), 2.4); go(); }
}
function levelComplete() {
  checkpoint = null;
  achChapter(S.lvl, S.fac || 'ghoul', S.time, isCoop() && !players.some(p => p.ai));
  stopBossMusic(true);
  const L = S.lvl;
  unlockFromBoss(S.lastBoss);
  const u = L.unlock;
  if (u && !unlocked.includes(u)) { unlocked.push(u); store.set('ng_unlocked', JSON.stringify(unlocked)); S.unlockedNow = u; }
  markChDone(L.id);
  if (!L.only && L.id > levelsDone) { levelsDone = L.id; store.set('ng_levels', String(levelsDone)); }
  const d = { id: L.id, sc: S.score, k: S.kills, tm: r1(S.time) };
  if (NET.role === 'host' && NET.conn && NET.inGame) { hostSend(1); netSend(Object.assign({ t: 'lvdone' }, d)); }
  NET.inGame = false;
  setMode('lvdone');
  playOutro(L.id, S.fac || 'ghoul', () => { closeCut(); showLevelDone(d); });
}
function showLevelDone(d) {
  const last = d.id === STORY_BASE;
  showTrophyRes('lvTr', awardRun('win'));
  $('lvTitle').textContent = t('levelDoneTitle', chNum(d.id, S.fac || 'ghoul'));
  $('lvScore').textContent = d.sc; $('lvKills').textContent = d.k; $('lvTime').textContent = fmtTime(d.tm);
  const notes = [];
  if (S.unlockedNow) notes.push(t('unlockNote', t('char_' + S.unlockedNow)));
  if (last) notes.push(t('endlessOpen'));
  $('lvUnlock').hidden = !notes.length; $('lvUnlock').textContent = notes.join(' ');
  $('lvStory').hidden = true;
  const guest = NET.role === 'guest';
  $('lvNextBtn').textContent = t(d.id >= lastLevelFor(S.fac || 'ghoul') ? 'playEndless' : 'levelNext');
  $('lvNextBtn').hidden = guest;
  $('lvWait').hidden = !guest;
  setMode('lvdone'); showScreen('scrLevel');
}
function startSurvival() {
  S.phase = 'survival'; S.wave = 1; S.waveT = CFG.waveLength; S.enemyT = 1.5;
  rollWaveMuts(); if (S.muts.length) setTimeout(() => { if (S.mode === 'play' && S.phase === 'survival') banner(t('mutTitle'), mutLine(), 2.6); }, 3000);
  boss = null; $('bossWrap').hidden = true;
  for (const p of players) { p.hp = p.max; p.shrink = 1; p.down = false; p.rev = 0; }
  emit('boss', '');
  setMode('play');
  unlockFromBoss(S.lastBoss);
  raidBanner();
  emit('raid');
}
function unlockFromBoss(id) {
  setTimeout(achCheck, 0);
  if (id && !beaten.includes(id)) { beaten.push(id); store.set('ng_beaten', JSON.stringify(beaten)); }
  const u = UNLOCKS[id];
  if (u && !unlocked.includes(u)) { unlocked.push(u); store.set('ng_unlocked', JSON.stringify(unlocked)); S.unlockedNow = u; return true; }
  return false;
}
function raidBanner() {
  if (S.unlockedNow && !S.unlockShown) { S.unlockShown = true; banner(t('unlockBanner', t('char_' + S.unlockedNow)), t('raidSub'), 3.2, true); }
  else banner(t('raidBanner'), t(S.fac === 'ccg' ? 'raidSub_ccg' : 'raidSub'), 2.8, true);
}
function hurtPlayer(dmg, sx, sy, pl) {
  if (pl && pl.npc) { npcHurt(pl, dmg, sx, sy); return; }
  if (pl && pl !== P) return withPlayer(pl, () => hurtPlayer(dmg, sx, sy));
  if (S.mode !== 'play' || P.down || P.inv > 0 || P.dashT > 0 || P.ultT > 0 || P.jumpT > 0 || P.stormT > 0 || P.god || (S.pvp && (S.freeze > 0 || S.roundEndT > 0))) return;
  dmg = Math.max(1, Math.round(dmg * (S.pvp ? 1 : DF().dmg * endlessK().dmg) * (pk('tough') ? 0.85 : 1)));
  if (P.buffs.shield > 0) {
    P.inv = 0.3; floatText('×', P.x, P.y - 100, '#6fd3ff', 22);
    addRing(P.x, P.y - 35, 50, '111,211,255', 0.25);
    return;
  }
  P.hp = Math.max(0, P.hp - dmg);
  if (P.hp <= 0 && pk('second') && !P.secondUsed && !S.pvp) {   // перк «второе дыхание»: раз за забег не умираешь
    P.secondUsed = true; P.hp = Math.round(P.max * 0.3); P.inv = 1.6;
    floatText(t('pk_second') + '!', P.x, P.y - 130, '#ffd166', 20); addRing(P.x, P.y - 30, 120, '255,209,102', 0.6);
  }
  if (P === ME && S.phase === 'boss') S.bossHit = true;
  if (P === ME) padRumble(140, Math.min(1, 0.3 + dmg / 40)); else if (P.local) padRumble(140, Math.min(1, 0.3 + dmg / 40), LOC.idx);
  P.inv = S.pvp ? 0.35 : 0.75; S.shake = Math.max(S.shake, 10);
  if (P === ME) S.flash = 1; else emit('hit', P.id);
  const dx = P.x - sx, dy = P.y - sy, d = Math.hypot(dx, dy) || 1;
  P.kx = dx / d * 430; P.ky = dy / d * 430;
  bloodBurst(P.x, P.y - 35, 12);
  floatText('-' + dmg, P.x, P.y - 95, '#ff6b7a', 20);
  if (P.hp <= 0) playerDown();
}
/* Игрок P упал. Один — проигрыш, в коопе — лежит, пока напарник не поднимет. */
function playerDown() {
  if (S.pvp) { P.down = true; P.hp = 0; P.ultT = 0; P.dashT = 0; P.atkAnim = 0; bloodBurst(P.x, P.y - 30, 30); pvpRoundEnd(P); return; }
  if (!isCoop()) { lose(); return; }
  P.down = true; P.rev = 0; P.ultT = 0; P.dashT = 0; P.atkAnim = 0; P.hp = 0;
  floatText(t('downText'), P.x, P.y - 110, '#ff6b7a', 20);
  bloodBurst(P.x, P.y - 30, 20);
  if (P === ME) banner(t('youDown'), t('youDownSub'), 2.5, true);
  if (!alivePlayers().length) lose();
}
/* ---------- PvP: раунды ---------- */
const pvpLine = () => players[0].name + '  ' + S.pvpH + ' : ' + S.pvpG + '  ' + (players[1] ? players[1].name : '');
function startPvpRound() {
  const cx = W / 2, cy = H / 2 + 40, [a, b] = players;
  a.x = cx - 320; a.y = cy; a.look = 0; a.face = 0; a.yaw = 0;
  if (b) { b.x = cx + 320; b.y = cy; b.look = Math.PI; b.face = Math.PI; b.yaw = Math.PI; }
  for (const p of players) {
    Object.assign(p, { hp: p.max, down: false, inv: 0, ultT: 0, dashT: 0, atkAnim: 0, kx: 0, ky: 0, shrink: 1, eatT: 0 });
    p.buffs.kagune = p.buffs.speed = p.buffs.shield = 0;
    p.ult = Math.max(p.ult, 0.25); p.pow = Math.max(p.pow, 5); p.jumpT = 0; p.spinT = 0; p.stormT = 0; p.rapierN = 0; p.lunge = null; p.vortex = null; p.skT.shot = p.skT.leap = p.skT.spin = 0;
  }
  spikes.length = 0; pshots.length = 0; pickups.length = 0; zones.length = 0;
  S.freeze = CFG.pvpFreeze; S.roundEndT = 0; S.buffT = 3;
  banner(t('pvpRound', S.round), pvpLine(), CFG.pvpFreeze);
}
function pvpRoundEnd(loser) {
  if (S.roundEndT > 0) return;
  const winner = opponentOf(loser);
  if (!winner) return;
  if (winner.id === 'h') S.pvpH++; else S.pvpG++;
  S.roundEndT = 2.6; S.shake = 18;
  addRing(loser.x, loser.y - 30, 160, '214,31,51', 0.6);
  banner(t('pvpRoundWin', winner.name), pvpLine(), 2.4);
}
function pvpFinish() {
  stopBossMusic(true);
  const d = { t: 'pvpend', h: S.pvpH, g: S.pvpG, hn: players[0].name, gn: players[1] ? players[1].name : '' };
  if (NET.role === 'host' && NET.conn) { hostSend(1); netSend(d); }
  NET.inGame = false;
  showPvpEnd(d);
}
function showPvpEnd(d) {
  const mine = ME.id === 'h' ? d.h : d.g, theirs = ME.id === 'h' ? d.g : d.h;
  const win = mine > theirs;
  if (win) achFlag('pvp');
  showTrophyRes('pvpTr', awardRun(win ? 'pvpWin' : 'pvpLose'));
  $('pvpTitle').textContent = t(win ? 'pvpWin' : 'pvpLose');
  $('pvpScore').textContent = mine + ' : ' + theirs;
  $('pvpSub').textContent = d.hn + '  ' + d.h + ' : ' + d.g + '  ' + d.gn;
  $('rematchBtn').hidden = NET.role !== 'host' || !NET.conn;
  $('pvpWait').hidden = NET.role !== 'guest';
  setMode('pvpend'); showScreen('scrPvp');
}
function updateDowned(pl, dt) {
  const helper = players.find(p => p !== pl && !p.down && p.visible && Math.hypot(p.x - pl.x, p.y - pl.y) < 80);
  if (helper) {
    pl.rev += dt;
    if (pl.rev >= CFG.reviveTime) {
      pl.down = false; pl.hp = Math.round(pl.max * 0.4); pl.inv = 1.5; pl.rev = 0;
      floatText(t('revived'), pl.x, pl.y - 110, '#5ee08a', 18);
      addRing(pl.x, pl.y - 30, 90, '94,224,138', 0.5);
    }
  } else pl.rev = Math.max(0, pl.rev - dt * 0.5);
}
function damageEnemy(e, n, a) {
  if (e.pursuer) { if (Math.random() < 0.15) floatText(t('objImmune'), e.x, e.y - 120, '#9aa0b4', 14); return; }
  e.hp -= n; e.hurt = 0.12;
  const kb = hasMut(e, 'armored') ? 80 : 260;
  e.kx += Math.cos(a) * kb; e.ky += Math.sin(a) * kb;
  if (pk('vamp') && P.hp > 0 && !P.down && S.phase !== 'hunt') P.hp = Math.min(P.max, P.hp + 1);
  floatText('-' + Math.round(n), e.x + rand(-10, 10), e.y - 90, '#ffd0d6', 15);
  bloodBurst(e.x, e.y - 40, 6);
  if (e.hp <= 0) {
    const i = enemies.indexOf(e); if (i >= 0) enemies.splice(i, 1);
    bloodBurst(e.x, e.y - 30, 18); stain(e.x, e.y, 1.2);
    addCorpse(e.x, e.y, e.type === 'ccg' ? 'c' : 'h', Math.cos(e.a) < 0);
    S.kills++; gainUlt(0.06);
    if (pk('killpow')) gainPow(2);
    mutOnDeath(e);
    if (e.runner) { floatText(t('objCaught'), e.x, e.y - 130, '#ffd166', 20); objDone(); }
    if (P === ME) achBump('kills');
    if (e.elite) { addScore(12, e.x, e.y - 130); spawnPickupAt(e.x, e.y); if (P === ME) achBump('elites'); }
    addScore(ENEMIES[e.type].points, e.x, e.y - 100);
  }
}
function damageBoss(n) {
  const b = boss;
  if (!b || b.state === 'dying' || b.state === 'eating') return;
  if (b.airH > 40) return;   // в воздухе не достать
  if (b.D.armor && b.state !== 'stun') { n = Math.max(1, n * 0.15); if (!b.armT || S.time - b.armT > 1.2) { b.armT = S.time; floatText(t('armorHit'), b.x, b.y - 150, '#9fd4ff', 15); } }
  n = Math.round(n);
  b.hp = Math.max(0, b.hp - n); b.hurt = 0.12;
  if (pk('vamp') && P.hp > 0 && !P.down) P.hp = Math.min(P.max, P.hp + 1);
  if (S.lvl && !S.pvp && b.hp > 0 && NET.role !== 'guest') {
    if (!b.q60 && b.hp < b.max * 0.6) { b.q60 = true; setTimeout(() => bossQTE(b), 0); }
    else if (!b.q25 && b.hp < b.max * 0.25) { b.q25 = true; setTimeout(() => bossQTE(b), 0); }
  }
  floatText('-' + n, b.x + rand(-16, 16), b.y - 130, '#e3d4ff', n >= 50 ? 30 : 18);
  burst(b.x, b.y - 45, n >= 50 ? 26 : 8, VIOLET, 220, 1.5, 4, 0.3, 0.7);
  if (b.hp <= 0) {
    b.state = 'dying'; b.t = 2.2; S.lastBoss = b.id; S.kills++;
    achBoss(b.id); padRumble(500, 1);
    if (!S.bossHit) achFlag('nohit');
    if (view === 'fp') achFlag('fp');
    if (QTE) qteEnd(null);
    emit('bossdown', b.id);
    setMode('dying'); S.endT = 2.4; S.burstDone = false;
    spikes.length = 0; zones.length = 0; S.shake = 20; atkHeld = false;
    const two = S.lvl && S.lvl.boss2 && !S.boss2Done;
    banner(t('bossDown'), two ? t('boss2Sub') : S.lvl ? '' : t('bossDownSub'), 2.4);
    stopBossMusic(true);
  }
}
function lose() {
  setMode('eaten'); S.endT = 2.2;
  if (boss) boss.state = 'eating';
  spikes.length = 0; zones.length = 0; atkHeld = false;
}
function finishRun(partner) {
  stopBossMusic(true);
  const lp = LOC.game && localP2();
  const coopWith = partner || (NET.role === 'host' && isCoop() ? NET.peerNick : '') || (lp ? t('p2Name') : '');
  const entry = { name: nick || '???', score: S.score, wave: S.phase === 'survival' ? S.wave : 0, char: selected, at: Date.now() };
  if (S.diff && S.diff !== 'normal') entry.df = S.diff;
  if (coopWith) entry.with = String(coopWith).slice(0, 16);
  if (NET.role === 'host' && NET.conn && NET.inGame) {
    hostSend(1);
    netSend({ t: 'end', sc: S.score, k: S.kills, w: S.wave, ph: S.phase, tm: r1(S.time), ch: S.cheated ? 1 : 0, nick, lv: S.lvl ? S.lvl.id : 0 });
  }
  NET.inGame = false;
  updateOnlineUI();
  $('boardPanel').hidden = !!S.lvl;
  if (S.lvl) {
    lastEntry = null;
  } else if (S.cheated && !CFG.cheatsToBoard) {
    lastEntry = null;
    renderBoard(null, board, 'boardCheat');
    if (ONLINE_URL) syncOnline(null);
  } else {
    board.push(entry);
    board.sort((a, b) => b.score - a.score || a.at - b.at);
    board = board.slice(0, 50);
    store.set('ng_board', JSON.stringify(board));
    lastEntry = entry;
    renderBoard(entry, board, ONLINE_URL ? 'boardLoading' : 'boardLocal');
    if (ONLINE_URL) syncOnline(entry);
  }
  if (S.score >= 500) achFlag('score500');
  if (S.phase === 'survival' && S.wave >= 10) achFlag('wave10');
  if (QTE) qteEnd(null);
  const isBest = (!S.cheated || CFG.cheatsToBoard) && S.score > best;
  if (isBest) { best = S.score; store.set('ng_best', String(best)); }
  showTrophyRes('loseTr', awardRun('lose'));
  $('loseScore').textContent = S.score;
  $('loseBest').textContent = best;
  $('newRecord').hidden = !isBest || S.score === 0;
  $('loseKills').textContent = S.kills;
  $('loseWave').textContent = S.phase === 'survival' || S.phase === 'waves' ? S.wave : '—';
  $('loseTime').textContent = fmtTime(S.time);
  $('loseSub').textContent = S.objFail ? t(S.objFail) : S.lvl ? t('loseSub_level', chNum(S.lvl, S.fac)) + ' ' + (S.phase === 'boss' ? t('boss_' + (S.lastBossId || lvlBoss(S.lvl))) : t('wave', S.wave + ' / ' + S.lvl.waves)) + '.' : S.phase === 'survival' ? t('loseSub_survival', S.wave) : t('loseSub_boss');
  const note = $('unlockNote');
  note.hidden = !S.unlockedNow;
  if (S.unlockedNow) note.textContent = t('unlockNote', t('char_' + S.unlockedNow));
  const ckOk = !!(checkpoint && S.lvl && checkpoint.lv === S.lvl.id && S.phase === 'boss' && NET.role !== 'guest');
  $('ckptBtn').hidden = !ckOk;
  $('retryBtn').classList.toggle('ghost', ckOk);
  $('retryBtn').textContent = t(ckOk ? 'retryChapter' : 'retry');
  setMode('lose'); showScreen('scrLose');
}

/* ================= update ================= */
function inputVec() {
  if (P && P.remote) {
    const i = P.input || {}; let x = +i.mx || 0, y = +i.my || 0;
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }
  let x = 0, y = 0;
  const fp = view === 'fp' && ME && P === ME;
  const side = (a, turn) => SET.keys[a].some(c => c && keys[c] && !(fp && SET.keys[turn].includes(c)));   // от первого лица клавиши поворота не двигают вбок
  if (kHeld('up')) y -= 1;
  if (kHeld('down')) y += 1;
  if (side('left', 'turnL')) x -= 1;
  if (side('right', 'turnR')) x += 1;
  if (stick.active && Math.hypot(stick.x, stick.y) > 0.15) { x += stick.x; y += stick.y; }
  if (PAD.on && Math.hypot(PAD.lx, PAD.ly) > 0) { x += PAD.lx; y += PAD.ly; }
  const l = Math.hypot(x, y);
  if (l > 1) { x /= l; y /= l; }
  if (fp) {   // от первого лица: вверх — вперёд по взгляду, вбок — шаг в сторону
    const yw = myYaw(), fw = -y, st = x;
    return { x: Math.cos(yw) * fw - Math.sin(yw) * st, y: Math.sin(yw) * fw + Math.cos(yw) * st };
  }
  return { x, y };
}
function updatePlayer(dt) {
  if (P.remote && P.input) {
    if (P.input.ds !== P.lastDs) { P.lastDs = P.input.ds; dash(); }
    if (P.input.us !== P.lastUs) { P.lastUs = P.input.us; useUlt(); }
    if (P.input.as !== P.lastAs) { P.lastAs = P.input.as; attack(); }
    if (P.input.qs !== undefined && P.input.qs !== P.lastQs) { P.lastQs = P.input.qs; useSkill('shot'); }
    if (P.input.rs !== undefined && P.input.rs !== P.lastRs) { P.lastRs = P.input.rs; useSkill('leap'); }
    if (P.input.fs !== undefined && P.input.fs !== P.lastFs) { P.lastFs = P.input.fs; useSkill('spin'); }
  }
  P.skCd -= dt; P.noPowT -= dt; P.lashT = Math.max(0, P.lashT - dt);
  updateUltStates(dt);
  for (const k in P.skT) if (P.skT[k] > 0) P.skT[k] = Math.max(0, P.skT[k] - dt);
  if (P.spinT > 0) {
    P.spinT -= dt; P.spinTick -= dt;
    if (P.spinTick <= 0) { P.spinTick = 0.2; areaHit(P.spinR || 135, C.dmg * (P.spinDmg || 1.15) * dmgMul(), 0.5, 0.015); }
  }
  if (P.jumpT > 0) {
    P.jumpT -= dt;
    const k = clamp(1 - P.jumpT / CFG.leapTime, 0, 1), e = k * k * (3 - 2 * k);
    P.x = P.jx0 + (P.jx1 - P.jx0) * e; P.y = P.jy0 + (P.jy1 - P.jy0) * e;
    P.moving = true; P.look = Math.atan2(P.jy1 - P.jy0, P.jx1 - P.jx0) || P.look;
    for (const kk in P.buffs) P.buffs[kk] = Math.max(0, P.buffs[kk] - dt);
    P.inv -= dt;
    if (P.jumpT <= 0) { P.jumpT = 0; P.x = P.jx1; P.y = P.jy1; collideCircle(P); leapLand(); }
    return;
  }
  const v = inputVec();
  P.atkCd -= dt; P.atkAnim -= dt; P.dashCd -= dt; P.inv -= dt; P.eatT -= dt;
  for (const k in P.buffs) P.buffs[k] = Math.max(0, P.buffs[k] - dt);
  if (P.ultT > 0) {
    P.ultT -= dt;
    if (!P.ultHit && P.ultT < CFG.ultTime * 0.55) ultImpact();
  }
  if (Math.hypot(v.x, v.y) > 0.15) P.face = Math.atan2(v.y, v.x);
  let vx = 0, vy = 0;
  const spdMul = P.buffs.speed > 0 ? 1.4 : 1;
  if (P.ultT > 0) { /* rooted while using the ultimate */ }
  else if (P.dashT > 0) {
    P.dashT -= dt;
    const dsp = P.lunge ? P.dashSp : 780;
    vx = Math.cos(P.dashA) * dsp; vy = Math.sin(P.dashA) * dsp;
    particles.push({ x: P.x + rand(-8, 8), y: P.y - rand(10, 60), vx: 0, vy: 0, life: 0.25, max: 0.25, r: rand(4, 8), c: P.lunge ? C.kc[1].replace(/[\d.]+\)$/, '0.7)') : 'rgba(214,31,51,0.6)' });
    if (P.lunge) {
      const L = P.lunge, near = (o, r) => Math.hypot(o.x - P.x, o.y - P.y) < r + 50;
      for (let i = humans.length - 1; i >= 0; i--) { const h = humans[i]; if (!h.leaving && h.dieT < 0 && near(h, h.r)) { humans.splice(i, 1); eat(h); } }
      for (const e of enemies.slice()) if (!L.hit.has(e.id) && near(e, e.r)) { L.hit.add(e.id); damageEnemy(e, L.dmg, P.dashA); gainUlt(0.02); }
      if (boss && !L.hit.has('boss') && boss.state !== 'dying' && boss.state !== 'intro' && boss.state !== 'eating' && near(boss, boss.r)) { L.hit.add('boss'); damageBoss(L.dmg); }
      if (S.pvp) for (const o of players) if (o !== P && !o.down && !L.hit.has(o.id) && near(o, o.r)) { L.hit.add(o.id); hurtPlayer(L.dmg * 0.6, P.x, P.y, o); }
      if (P.dashT <= 0) { const f = L.onEnd; P.lunge = null; if (f) f(); }
    }
  } else {
    const sp = C.speed * spdMul * (P.eatT > 0 ? 0.4 : 1) * (P.spinT > 0 ? 0.75 : 1) * (P.stormT > 0 ? 1.45 : 1) * (pk('swift') ? 1.1 : 1);
    vx = v.x * sp; vy = v.y * sp;
  }
  P.moving = Math.hypot(vx, vy) > 20;
  if (P.moving && P.buffs.speed > 0 && Math.random() < 0.5) particles.push({ x: P.x + rand(-6, 6), y: P.y - rand(0, 20), vx: 0, vy: 0, life: 0.3, max: 0.3, r: 3, c: 'rgba(255,179,71,0.7)' });
  P.calm = P.moving || P.atkAnim > 0 || S.phase !== 'hunt' ? 0 : P.calm + dt;
  P.kag = P.calm > 1.4 ? Math.max(0, P.kag - dt * 3) : Math.min(1, P.kag + dt * 4);
  P.x += (vx + P.kx) * dt; P.y += (vy + P.ky) * dt;
  const k = Math.min(1, dt * 9); P.kx -= P.kx * k; P.ky -= P.ky * k;
  collideCircle(P); clampArena(P);
  P.look = lerpAng(P.look, aimAngle(), dt * 16);
  // куда смотрит персонаж: при ходьбе — по стрелкам/стику (влево-вправо), при ударе — в сторону удара
  if (P.atkAnim > 0) P.flip = Math.cos(P.atkDir) < 0;
  else if (Math.abs(v.x) > 0.15) P.flip = v.x < 0;
  else if (P.flip === undefined) P.flip = Math.cos(P.look) < 0;
  if (P.remote ? (P.input && P.input.atk) : (atkHeld || kHeld('atk') || PAD.atk)) attack();
  for (let i = pickups.length - 1; i >= 0; i--) {
    const u = pickups[i];
    if (Math.hypot(u.x - P.x, u.y - P.y) < P.r + 24) { pickups.splice(i, 1); applyBuff(u.type, u.x, u.y); }
  }
}
function applyBuff(type, x, y) {
  const B = BUFFS[type];
  if (type === 'heal') { P.hp = Math.min(P.max, P.hp + Math.round(35 * (S.pvp ? 1 : DF().heal))); }
  else if (type === 'ult') gainUlt(0.4);
  else P.buffs[type] = B.dur;
  floatText(t('buff_' + type), x, y - 50, B.color, 18);
  burst(x, y - 20, 20, [B.color, '#ffffff'], 220, 1.5, 4, 0.3, 0.7);
}
function updateHumans(dt) {
  for (let i = humans.length - 1; i >= 0; i--) {
    const h = humans[i];
    if (h.courier && !h.leaving && S.mode === 'play') {
      h.courT -= dt;
      if (Math.random() < 0.4) particles.push({ x: h.x + rand(-6, 6), y: h.y - rand(10, 70), vx: 0, vy: -20, life: 0.4, max: 0.4, r: 2.5, c: '#ffd166' });
      if (h.courT <= 0) { h.leaving = true; h.courier = false; floatText(t('evEscaped'), h.x, h.y - 110, '#9aa0b4', 16); }
    }
    if (h.dieT >= 0) {
      h.dieT -= dt;
      if (h.dieT < 0) { killHuman(h); humans.splice(i, 1); continue; }
    }
    if (h.leaving) { h.op -= dt * 0.9; if (h.op <= 0) { humans.splice(i, 1); continue; } }
    else h.op = Math.min(1, h.op + dt * 2);
    const tp = nearestPlayer(h.x, h.y);
    const dx = h.x - tp.x, dy = h.y - tp.y, d = Math.hypot(dx, dy);
    const threat = (S.mode === 'play' && S.phase !== 'boss' && d < 250) || h.leaving;
    if (threat) {
      if (h.state !== 'flee' && h.kind === 'w' && !h.leaving) h.frightT = 0.35;
      if (h.state !== 'flee' && !h.leaving && S.mode === 'play' && S.phase !== 'boss' && h.kind !== 'g') playScream(h.x, h.y);
      h.state = 'flee'; h.alert = Math.min(1, h.alert + dt * 4);
    } else if (h.state === 'flee' && d > 430) { h.state = 'wander'; h.t = 0; }
    if (h.state !== 'flee') h.alert = Math.max(0, h.alert - dt * 2);
    let spd;
    if (h.frightT > 0) { h.frightT -= dt; spd = 0; h.a = Math.atan2(-dy, -dx); }
    else if (h.state === 'flee') {
      const base = Math.atan2(dy, dx);
      let target = base;
      for (const o of OFFS) { const a = base + o; if (freeAt(h.x + Math.cos(a) * 38, h.y + Math.sin(a) * 38, h.r)) { target = a; break; } }
      h.a = lerpAng(h.a, target, dt * 9);
      spd = h.speed;
    } else {
      h.t -= dt;
      if (h.t <= 0) { h.a = rand(0, TAU); h.t = rand(1.2, 3.2); }
      if (!freeAt(h.x + Math.cos(h.a) * 30, h.y + Math.sin(h.a) * 30, h.r)) h.a += Math.PI * rand(0.5, 1.2);
      spd = 50;
    }
    h.x += Math.cos(h.a) * spd * dt; h.y += Math.sin(h.a) * spd * dt;
    collideCircle(h); clampArena(h);
    h.walk += dt * (spd > 100 ? 10 : 6);
    if (S.mode === 'play' && !h.leaving && h.dieT < 0) {
      const eater = players.find(pl => !pl.down && pl.visible && Math.hypot(h.x - pl.x, h.y - pl.y) < pl.r + h.r + 4);
      if (eater) { humans.splice(i, 1); withPlayer(eater, () => eat(h)); }
    }
  }
  for (let i = corpses.length - 1; i >= 0; i--) { corpses[i].t += dt; if (corpses[i].t > 4.5) corpses.splice(i, 1); }
}
function lineClear(x0, y0, x1, y1) {
  const d = Math.hypot(x1 - x0, y1 - y0), n = Math.ceil(d / 30);
  for (let i = 1; i < n; i++) { const k = i / n; if (!freeAt(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k, 2)) return false; }
  return true;
}
function updateEnemies(dt) {
  if (bombs.length) updateBombs(dt);
  for (const e of enemies) {
    e.op = Math.min(1, e.op + dt * 2.5); e.hurt = Math.max(0, e.hurt - dt);
    let T = nearestPlayer(e.x, e.y);
    const npc = S.phase === 'waves' && objNpc();
    if (npc && !e.runner && !e.pursuer && Math.hypot(npc.x - e.x, npc.y - e.y) * 0.8 < Math.hypot(T.x - e.x, T.y - e.y)) T = npc;
    const dx = T.x - e.x, dy = T.y - e.y, d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    if (e.mut && S.mode === 'play') updateMuts(e, dt, T, d);
    if ((e.runner || e.pursuer) && S.mode === 'play' && updateSpecialEnemy(e, dt, T, d, ang)) { e.x += e.kx * dt; e.y += e.ky * dt; const kk = Math.min(1, dt * 8); e.kx -= e.kx * kk; e.ky -= e.ky * kk; collideCircle(e); e.walk += dt * 10; continue; }
    e.a = ang;
    let mv = null, sp = 0;
    if (S.mode === 'eaten') { if (d > 40) { mv = steer(e, ang, 40); sp = e.spd; } }
    else if (e.type === 'ghoul') {
      if (e.state === 'move') {
        if (d > 48) { mv = steer(e, ang, 40); sp = e.spd; }
        if (d < 58) { e.state = 'windup'; e.t = 0.35; }
      } else if (e.state === 'windup') {
        e.t -= dt;
        if (e.t <= 0) { if (d < 72) hurtPlayer(e.dmg, e.x, e.y, T); e.state = 'cool'; e.t = 0.55; burst(e.x + Math.cos(ang) * 30, e.y - 40, 5, BLOOD, 120, 1.5, 3, 0.2, 0.4); }
      } else { e.t -= dt; if (e.t <= 0) e.state = 'move'; if (d > 60) { mv = ang; sp = e.spd * 0.4; } }
    } else {
      e.cd -= dt;
      if (e.state === 'aim') {
        e.t -= dt;
        if (e.t <= 0) {
          spikes.push(e.type === 'rghoul' ? { kind: 'shard', x: e.x + Math.cos(e.aimA) * 20, y: e.y, a: e.aimA, sp: 480, life: 1.7, dmg: e.dmg } : { kind: 'bullet', x: e.x + Math.cos(e.aimA) * 20, y: e.y, a: e.aimA, sp: 540, life: 1.6, dmg: e.dmg });
          e.flash = 0.08; e.state = 'move'; e.cd = rand(1.3, 2.1) / (1 + S.wave * 0.05);
        }
      } else {
        if (d > 340) { mv = steer(e, ang, 40); sp = e.spd; }
        else if (d < 220) { mv = steer(e, ang + Math.PI, 40); sp = e.spd * 0.9; }
        else { mv = steer(e, ang + e.strafe * Math.PI / 2, 40); sp = e.spd * 0.6; if (Math.random() < dt * 0.4) e.strafe *= -1; }
        if (e.cd <= 0 && d < 560 && lineClear(e.x, e.y - 20, T.x, T.y - 20)) { e.state = 'aim'; e.t = 0.5; e.aimA = ang; }
      }
      if (e.state === 'aim') e.aimA = lerpAng(e.aimA, ang, dt * 3);
      e.flash = Math.max(0, (e.flash || 0) - dt);
    }
    if (mv !== null) { e.x += Math.cos(mv) * sp * dt; e.y += Math.sin(mv) * sp * dt; e.moving = true; } else e.moving = false;
    e.x += e.kx * dt; e.y += e.ky * dt;
    const k = Math.min(1, dt * 8); e.kx -= e.kx * k; e.ky -= e.ky * k;
    collideCircle(e);
    e.walk += dt * (sp > 100 ? 10 : 6);
  }
  // keep enemies from stacking
  for (let i = 0; i < enemies.length; i++) for (let j = i + 1; j < enemies.length; j++) {
    const a = enemies[i], b = enemies[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), m = a.r + b.r;
    if (d < m && d > 0.01) { const p = (m - d) / 2; a.x -= dx / d * p; a.y -= dy / d * p; b.x += dx / d * p; b.y += dy / d * p; }
  }
}
function updateBoss(dt) {
  const b = boss;
  b.anim += dt; b.hurt = Math.max(0, b.hurt - dt); b.swipeFx = Math.max(0, b.swipeFx - dt);
  const T = nearestPlayer(b.x, b.y);
  const dx = T.x - b.x, dy = T.y - b.y, d = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
  const enr = b.hp < b.max * 0.5 || !!DF().rage;
  if (enr && !b.enraged && b.state !== 'dying') { b.enraged = true; banner(t('enraged'), t('enragedSub'), 2); S.shake = 12; }
  const m = (enr ? 0.72 : 1) * DF().tempo;
  switch (b.state) {
    case 'intro':
      b.t -= dt; b.a = ang;
      if (b.t <= 0) { b.state = 'chase'; b.cd = 0.6; }
      break;
    case 'chase': {
      b.a = lerpAng(b.a, ang, dt * 6);
      if (b.D.zoneRain) {   // Хайсе: ринкаку бьёт из-под земли вокруг игроков
        b.zr = (b.zr === undefined ? 2.5 : b.zr) - dt;
        if (b.zr <= 0) { b.zr = enr ? 2.2 : 3.2; for (const pl of alivePlayers()) for (let k = 0; k < (enr ? 4 : 3); k++) { const a = rand(0, TAU), dd = k ? rand(60, 170) : 0; zones.push({ x: pl.x + Math.cos(a) * dd, y: pl.y + Math.sin(a) * dd, r: 78, t: 0.95, T: 0.95, dmg: 17, c: '168,92,255' }); } }
      }
      if (d > b.r + T.r - 4) {
        const spd = b.D.speed || [150, 190];
        const mv = steer(b, ang, 60), sp = enr ? spd[1] : spd[0];
        b.x += Math.cos(mv) * sp * dt; b.y += Math.sin(mv) * sp * dt;
        collideCircle(b);
      }
      b.cd -= dt;
      if (b.cd <= 0) {
        if (d < (b.D.swipeR || 175) - 10 && !(Math.random() < (b.D.closeVolley || 0))) { b.state = 'swipeW'; b.t = b.T = 0.55 * m; b.lockA = ang; }
        else if (Math.random() < (b.D.dashP === undefined ? 0.5 : b.D.dashP) && d < 700) { b.state = 'dashW'; b.t = b.T = 0.75 * m; b.lockA = ang; }
        else { b.state = 'volleyW'; b.t = b.T = 0.6 * m; }
      }
      break;
    }
    case 'swipeW':
      b.t -= dt; b.a = lerpAng(b.a, ang, dt * 2.5); b.lockA = b.a;
      if (b.t <= 0) {
        const sR = b.D.swipeR || 175, sA = b.D.swipeArc || 1.3;
        for (const pl of alivePlayers()) { const pa = Math.atan2(pl.y - b.y, pl.x - b.x); if (Math.hypot(pl.x - b.x, pl.y - b.y) < sR + pl.r && angDiff(pa, b.lockA) < sA + 0.01) hurtPlayer(b.D.swipeDmg || 20, b.x, b.y, pl); }
        b.swipeFx = 0.22; b.state = 'recover'; b.lastAtk = 'swipe'; b.t = 0.5 * m; S.shake = Math.max(S.shake, 6);
      }
      break;
    case 'dashW':
      b.t -= dt;
      if (b.t > b.T * 0.45) b.lockA = lerpAng(b.lockA, ang, dt * 3);
      b.a = b.lockA;
      if (b.t <= 0) { b.state = 'dash'; b.t = 0.55; b.dashHit = false; if (b.chain === undefined || b.chain < 0) b.chain = b.D.dashChain || 0; }
      break;
    case 'dash': {
      if (b.D.air) {   // Аято: прыжок по воздуху и удар в точку, где стоял игрок
        if (!b.airOn) { b.airOn = true; b.ax0 = b.x; b.ay0 = b.y; b.ax1 = T.x; b.ay1 = T.y; b.t = b.T = 0.8; }
        b.t -= dt; const k = clamp(1 - b.t / b.T, 0, 1), e2 = k * k * (3 - 2 * k);
        b.x = b.ax0 + (b.ax1 - b.ax0) * e2; b.y = b.ay0 + (b.ay1 - b.ay0) * e2; b.airH = Math.sin(k * Math.PI) * 150;
        if (b.t <= 0) {
          b.airOn = false; b.airH = 0; collideCircle(b);
          for (const pl of alivePlayers()) if (Math.hypot(pl.x - b.x, pl.y - b.y) < 125 + pl.r) hurtPlayer(enr ? 28 : 22, b.x, b.y, pl);
          addRing(b.x, b.y, 150, '255,120,60', 0.45); burst(b.x, b.y - 10, 30, ['#ff6a2a', '#ffd166', '#6b6f85'], 380, 2, 5, 0.3, 0.8); S.shake = Math.max(S.shake, 12);
          b.chain = -1; b.state = 'recover'; b.lastAtk = 'dash'; b.t = 0.55 * m;
        }
        break;
      }
      b.t -= dt;
      const sp = enr ? 980 : 860;
      b.x += Math.cos(b.lockA) * sp * dt; b.y += Math.sin(b.lockA) * sp * dt;
      const hit = collideCircle(b);
      if (Math.random() < 0.7) particles.push({ x: b.x + rand(-10, 10), y: b.y - rand(10, 80), vx: 0, vy: 0, life: 0.3, max: 0.3, r: rand(4, 8), c: 'rgba(230,220,203,0.5)' });
      for (const pl of alivePlayers()) if (!b.dashHit && Math.hypot(pl.x - b.x, pl.y - b.y) < b.r + pl.r + 8) { b.dashHit = true; hurtPlayer(25, b.x, b.y, pl); }
      if (hit) { b.chain = -1; b.state = 'stun'; b.t = 1.0; S.shake = 14; burst(b.x, b.y - 30, 18, ['#3a3d4f', '#6b6f85', '#e6dccb'], 260, 2, 5, 0.3, 0.8); }
      else if (b.t <= 0) {
        if (b.chain > 0) { b.chain--; b.state = 'dashW'; b.t = b.T = 0.32 * m; b.lockA = ang; }
        else { b.chain = -1; b.state = 'recover'; b.lastAtk = 'dash'; b.t = 0.6 * m; }
      }
      break;
    }
    case 'volleyW':
      b.t -= dt; b.a = lerpAng(b.a, ang, dt * 4);
      if (b.t <= 0) {
        b.vol = (b.vol || 0) + 1;
        if (b.D.volley === 'owl' && b.vol % 2 === 0) {
          // Сова: колья кагуне из-под земли под каждым игроком и вокруг
          for (const pl of alivePlayers()) {
            zones.push({ x: pl.x, y: pl.y, r: 100, t: 0.8, T: 0.8, dmg: 24, c: '214,31,51' });
            for (let k = 0; k < (enr ? 4 : 2); k++) { const a = rand(0, TAU), dd = rand(120, 240); zones.push({ x: pl.x + Math.cos(a) * dd, y: pl.y + Math.sin(a) * dd, r: 85, t: 1.05, T: 1.05, dmg: 24, c: '214,31,51' }); }
          }
        } else if (b.D.volley === 'owl') {
          const n = enr ? 18 : 13;
          for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) { const a = ang + (i + k * 0.5) / n * TAU; spikes.push({ kind: 'shard', x: b.x + Math.cos(a) * 30, y: b.y + Math.sin(a) * 30, a, sp: (enr ? 420 : 360) - k * 100, life: 2.6, dmg: 12 }); }
        } else if (b.D.volley === 'bolts' && b.vol % 2 === 0) {
          // Арима: IXA — колья из-под земли под ногами у игроков
          for (const pl of alivePlayers()) {
            zones.push({ x: pl.x, y: pl.y, r: 90, t: 0.85, T: 0.85, dmg: 22 });
            if (enr) for (let k = 0; k < 3; k++) { const a = rand(0, TAU), dd = rand(110, 220); zones.push({ x: pl.x + Math.cos(a) * dd, y: pl.y + Math.sin(a) * dd, r: 80, t: 1.1, T: 1.1, dmg: 22 }); }
          }
        } else if (b.D.volley === 'bolts') {
          // Арима: Наруками — веер молний
          const n = enr ? 7 : 5, spread = enr ? 0.6 : 0.45;
          for (let i = 0; i < n; i++) {
            const a = ang - spread + (i / (n - 1)) * spread * 2;
            spikes.push({ kind: 'bolt', x: b.x + Math.cos(a) * 30, y: b.y + Math.sin(a) * 30, a, sp: enr ? 820 : 720, life: 1.4, dmg: 13 });
          }
          addRing(b.x, b.y - 40, 90, '120,200,255', 0.3);
        } else if (b.D.volley === 'knives') {
          // Джузо: кольцо ножей Скорпион + три прицельных
          const n = enr ? 16 : 11;
          for (let i = 0; i < n; i++) { const a = ang + i / n * TAU; spikes.push({ kind: 'knife', x: b.x + Math.cos(a) * 26, y: b.y + Math.sin(a) * 26, a, sp: enr ? 420 : 360, life: 2.2, dmg: 9 }); }
          for (let i = -1; i <= 1; i++) spikes.push({ kind: 'knife', x: b.x, y: b.y, a: ang + i * 0.12, sp: 600, life: 1.6, dmg: 9 });
        } else if (b.D.volley === 'spiral') {
          const n = enr ? 16 : 12;
          for (let k = 0; k < 2; k++) for (let i = 0; i < n; i++) {
            const a = ang + (i + k * 0.5) / n * TAU;
            spikes.push({ kind: 'shard', x: b.x + Math.cos(a) * (30 - k * 25), y: b.y + Math.sin(a) * (30 - k * 25), a, sp: (enr ? 380 : 320) - k * 90, life: 2.8, dmg: 11 });
          }
        } else if (b.D.volley === 'fan') {
          const n = enr ? 11 : 7, spread = enr ? 1.1 : 0.8;
          for (let i = 0; i < n; i++) {
            const a = ang - spread + (i / (n - 1)) * spread * 2;
            spikes.push({ kind: b.D.shot, x: b.x + Math.cos(a) * 30, y: b.y + Math.sin(a) * 30, a, sp: enr ? 520 : 460, life: 2, dmg: 10 });
          }
        } else {
          const n = enr ? 14 : 9;
          for (let i = 0; i < n; i++) {
            const a = ang + i / n * TAU;
            spikes.push({ kind: b.D.shot, x: b.x + Math.cos(a) * 30, y: b.y + Math.sin(a) * 30, a, sp: enr ? 400 : 340, life: 2.6, dmg: 12 });
          }
        }
        b.state = 'recover'; b.lastAtk = 'volley'; b.t = 0.55 * m;
        if (b.D.armor) {   // Шинохара: после залпа броня перегревается — окно для урона
          b.state = 'stun'; b.t = 2.4; b.vent = true;
          if (!b.ventTip) { b.ventTip = true; banner(t('armorVent'), t('armorVentSub'), 2.2, true); }
        }
      }
      break;
    case 'recover':
      b.t -= dt;
      if (b.t <= 0) { b.state = 'chase'; b.cd = rand(0.5, 1.1) * m; }
      break;
    case 'stun':
      b.t -= dt;
      if (b.t <= 0) { b.state = 'chase'; b.cd = 0.4; }
      break;
    case 'dying':
      b.t -= dt;
      if (Math.random() < 0.7) burst(b.x + rand(-20, 20), b.y - rand(10, 90), 2, VIOLET, 160, 1.5, 4, 0.3, 0.7);
      break;
    case 'eating':
      if (d > 30) { const s = Math.min(d - 30, 320 * dt); b.x += dx / d * s; b.y += dy / d * s; }
      b.a = ang;
      break;
  }
  if (S.mode === 'play' && b.state !== 'intro' && b.state !== 'dash') {
    for (const pl of alivePlayers()) {
      const dd = Math.hypot(pl.x - b.x, pl.y - b.y), min = b.r + pl.r;
      if (dd < min && dd > 0.01) {
        pl.x = b.x + (pl.x - b.x) / dd * min; pl.y = b.y + (pl.y - b.y) / dd * min;
        collideCircle(pl);
        if (b.state === 'chase') hurtPlayer(8, b.x, b.y, pl);
      }
    }
  }
}
function updateShots(dt) {
  for (let i = zones.length - 1; i >= 0; i--) {
    const z = zones[i];
    z.t -= dt;
    if (z.t > 0) continue;
    zones.splice(i, 1);
    addRing(z.x, z.y, z.r * 1.2, z.c || '120,200,255', 0.35);
    burst(z.x, z.y - 20, 22, z.own ? ['#ffffff', 'rgb(' + z.c + ')', '#3a3d4f'] : ['#e6f4ff', '#6fd3ff', '#3a3d4f'], 360, 1.5, 4, 0.25, 0.6);
    S.shake = Math.max(S.shake, 8);
    if (z.own) { if (S.mode === 'play') withPlayer(z.own, () => areaHit(z.r, z.dmg, 0.5, 0.02, z.x, z.y)); continue; }
    if (S.mode === 'play') for (const pl of alivePlayers()) if (Math.hypot(pl.x - z.x, pl.y - z.y) < z.r + pl.r) hurtPlayer(z.dmg, z.x, z.y, pl);
  }
  for (let i = spikes.length - 1; i >= 0; i--) {
    const s = spikes[i];
    s.x += Math.cos(s.a) * s.sp * dt; s.y += Math.sin(s.a) * s.sp * dt; s.life -= dt;
    if (s.life <= 0 || !freeAt(s.x, s.y, 3)) { burst(s.x, s.y - 30, 3, s.kind === 'bullet' ? ['#ffe08a', '#ffffff'] : ['#ffd0d6', '#d61f33'], 120, 1, 2.5, 0.2, 0.4); spikes.splice(i, 1); continue; }
    if (S.mode === 'play') {
      const victim = alivePlayers().find(pl => Math.hypot(s.x - pl.x, s.y - pl.y) < pl.r + 8);
      if (victim) { hurtPlayer(s.dmg, s.x - Math.cos(s.a) * 10, s.y - Math.sin(s.a) * 10, victim); spikes.splice(i, 1); }
      else { const n = objNpc(); if (n && Math.hypot(s.x - n.x, s.y - n.y) < n.r + 8) { npcHurt(n, s.dmg); spikes.splice(i, 1); } }
    }
  }
  for (let i = pshots.length - 1; i >= 0; i--) {
    const s = pshots[i];
    s.x += Math.cos(s.a) * s.sp * dt; s.y += Math.sin(s.a) * s.sp * dt; s.life -= dt;
    if (s.life <= 0 || !freeAt(s.x, s.y, 3)) { pshots.splice(i, 1); continue; }
    for (let j = humans.length - 1; j >= 0; j--) {
      const h = humans[j];
      if (h.leaving || h.dieT >= 0 || Math.hypot(h.x - s.x, h.y - s.y) >= h.r + (s.hr || 14)) continue;
      if (s.eat) { humans.splice(j, 1); withPlayer(s.own || ME, () => eat(h)); } else h.dieT = 0;
    }
    for (const e of enemies.slice()) if (!s.hit.has(e.id) && Math.hypot(e.x - s.x, e.y - s.y) < e.r + (s.hr || 14)) { s.hit.add(e.id); withPlayer(s.own || ME, () => damageEnemy(e, s.dmg, s.a)); }
    if (S.pvp && s.phit) for (const o of players) if (!o.down && !s.phit.has(o.id) && Math.hypot(o.x - s.x, o.y - s.y) < o.r + 14) { s.phit.add(o.id); hurtPlayer(s.dmg * (s.pm || CFG.pvpUltMul * 0.5), s.x, s.y, o); }
    if (boss && !s.hit.has('boss') && boss.state !== 'dying' && boss.state !== 'intro' && Math.hypot(boss.x - s.x, boss.y - s.y) < boss.r + (s.hr || 16)) {
      s.hit.add('boss'); withPlayer(s.own || ME, () => { damageBoss(s.dmg * (s.bm || 1 / 3)); if (s.eat) gainUlt(0.03); });
    }
  }
}
function updateFx(dt) {
  for (let i = jzFx.length - 1; i >= 0; i--) { jzFx[i].t += dt; if (jzFx[i].t > 5) jzFx.splice(i, 1); }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx * dt; p.y += p.vy * dt;
    const k = Math.min(1, dt * 4); p.vx -= p.vx * k; p.vy -= p.vy * k;
    p.life -= dt;
    if (p.life <= 0) particles.splice(i, 1);
  }
  for (let i = texts.length - 1; i >= 0; i--) { const x = texts[i]; x.y -= 40 * dt; x.life -= dt; if (x.life <= 0) texts.splice(i, 1); }
  for (let i = rings.length - 1; i >= 0; i--) { const r = rings[i]; r.t += dt; if (r.t >= r.life) rings.splice(i, 1); }
  for (let i = pickups.length - 1; i >= 0; i--) { const u = pickups[i]; u.t += dt; u.life -= dt; if (u.life <= 0) pickups.splice(i, 1); }
}
function update(dt) {
  S.time += dt;
  S.flash = Math.max(0, S.flash - dt * 2.2);
  S.shake = Math.max(0, S.shake - dt * 30);
  if (S.pvp) {
    if (S.freeze > 0) S.freeze -= dt;
    if (S.roundEndT > 0) {
      S.roundEndT -= dt;
      if (S.roundEndT <= 0) { if (S.pvpH >= CFG.pvpWins || S.pvpG >= CFG.pvpWins) { pvpFinish(); return; } S.round++; startPvpRound(); }
    }
  }
  const frozen = S.pvp && (S.freeze > 0 || S.roundEndT > 0);
  if (S.mode === 'play' && !frozen) for (const pl of players) if (pl.ai && !pl.down) updateAI(pl, dt);
  if (S.mode === 'play' && !frozen) for (const pl of players) { if (pl.down) { if (!S.pvp) updateDowned(pl, dt); } else withPlayer(pl, () => updatePlayer(dt)); }
  updateHumans(dt);
  updateEnemies(dt);
  if (boss) updateBoss(dt);
  updateShots(dt);
  updateFx(dt);
  tetherLocal();
  const ct = camTarget();
  cam.x += (ct.x - cam.x) * Math.min(1, dt * 6);
  cam.y += (ct.y - cam.y) * Math.min(1, dt * 6);
  if (S.mode !== 'play') return;
  let alive = 0; for (const h of humans) if (!h.leaving) alive++;
  const wantHumans = S.pvp ? CFG.pvpHumans : S.phase === 'hunt' ? CFG.humansAlive : (S.phase === 'survival' || S.phase === 'waves') ? CFG.humansSurvival : 0;
  S.spawnT -= dt;
  if (alive < wantHumans && S.spawnT <= 0) { spawnHuman(); S.spawnT = S.phase === 'hunt' ? 0.4 : 1.5; }
  S.buffT -= dt;
  if (S.buffT <= 0) { if (pickups.length < 3) spawnPickup(); S.buffT = S.pvp ? rand(5, 8) : rand(CFG.buffEvery[0], CFG.buffEvery[1]); }
  if (S.phase === 'boss' && boss && boss.state !== 'intro' && !S.noHeal) {
    S.healT -= dt;
    if (S.healT <= 0 && !pickups.some(u => u.type === 'heal')) { spawnPickup('heal'); S.healT = CFG.bossHealEvery / DF().heal; }
  }
  if (S.lvl && S.obj) updateObj(dt);
  if (S.phase === 'waves' && S.lvl) {
    if (S.waveBreak > 0) S.waveBreak -= dt;
    else {
      S.enemyT -= dt;
      const maxC = Math.round((5 + S.wave) * DF().cnt * (isCoop() ? CFG.coopEnemies : 1));
      if (S.waveSpawn > 0 && enemies.length < maxC && S.enemyT <= 0) { spawnEnemy(); S.waveSpawn--; S.enemyT = Math.max(0.35, 1.2 - S.wave * 0.06); }
      if (S.waveSpawn <= 0 && enemies.length === 0) {
        if (S.wave >= S.lvl.waves) startBoss(lvlBoss(S.lvl));
        else { S.wave++; S.waveSpawn = waveSize(S.wave); S.waveBreak = 2.5; S.ev = null; S.eliteLeft = 0; banner(t('waveBanner', S.wave + ' / ' + S.lvl.waves), t('waveSub'), 2); if (S.wave % 3 === 0) startWaveEvent(); }
      }
    }
  }
  if (S.phase === 'survival') {
    S.waveT -= dt;
    if (S.waveT <= 0) { S.wave++; S.waveT = CFG.waveLength; S.ev = null; S.eliteLeft = 0; rollWaveMuts(); banner(t('waveBanner', S.wave), mutLine() || t('waveSub'), 2.4); if (S.wave % 4 === 0) startWaveEvent(); }
    S.enemyT -= dt;
    const cm = (isCoop() ? CFG.coopEnemies : 1) * DF().cnt;
    const maxE = Math.min(Math.round(26 * cm), Math.round((4 + S.wave * 2) * cm));
    if (enemies.length < maxE && S.enemyT <= 0) { spawnEnemy(); S.enemyT = Math.max(0.35, 2.4 - S.wave * 0.17) / cm; }
  }
}
function updateMenu(dt) {
  S.time += dt;
  updateHumans(dt);
  updateFx(dt);
  cam.x = W / 2 + Math.sin(S.time * 0.07) * 600;
  cam.y = H / 2 + Math.cos(S.time * 0.05) * 360;
}
function updateEnd(realDt) {
  S.endT -= realDt;
  if (S.mode === 'eaten') for (const p of players) p.shrink = clamp(S.endT / 2.2, 0, 1);
  if (S.mode === 'dying' && !S.burstDone && S.endT < 0.8) {
    S.burstDone = true; boss.visible = false; S.shake = 22;
    burst(boss.x, boss.y - 50, 120, VIOLET.concat(BLOOD), 520, 2, 6, 0.6, 1.4);
    for (let i = 0; i < 6; i++) stain(boss.x + rand(-40, 40), boss.y + rand(-20, 20), 2);
    addRing(boss.x, boss.y - 30, 300, '167,123,255', 0.7);
  }
  if (S.endT <= 0) {
    // если что-то сломается при показе итогов, всё равно выходим на экран конца, а не зависаем
    if (S.mode === 'eaten') { try { finishRun(); } catch (e) { console.error(e); stopBossMusic(false); NET.inGame = false; setMode('lose'); showScreen('scrLose'); } }
    else if (S.mode === 'dying') { try { if (S.lvl && S.lvl.boss2 && !S.boss2Done) startBoss2(); else if (S.lvl) levelComplete(); else startSurvival(); } catch (e) { console.error(e); setMode('menu'); toMenu(); } }
  }
}
const fmtTime = s => { s = Math.floor(s); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

/* ================= render ================= */
const cv = $('cv'), ctx = cv.getContext('2d');
let VW = 0, VH = 0, DPR = 1, ZOOM = 1;
function resize() {
  DPR = Math.min(2, window.devicePixelRatio || 1);
  VW = window.innerWidth; VH = window.innerHeight;
  cv.width = Math.round(VW * DPR); cv.height = Math.round(VH * DPR);
  cv.style.width = VW + 'px'; cv.style.height = VH + 'px';
  ZOOM = device === 'phone' ? clamp(Math.min(VW, VH) / 560, 0.55, 1.2) : clamp(Math.min(VW, VH) / 680, 0.55, 1.3);
}
function camPos() {
  const hw = VW / 2 / ZOOM, hh = VH / 2 / ZOOM;
  let x = W > hw * 2 ? clamp(cam.x, hw, W - hw) : W / 2;
  let y = H > hh * 2 ? clamp(cam.y, hh, H - hh) : H / 2;
  const shk = shakeAmt(); if (shk > 0) { x += rand(-1, 1) * shk * 0.6; y += rand(-1, 1) * shk * 0.6; }
  return { x, y, hw, hh };
}
function screenToWorld(sx, sy) { const c = camPos(); return { x: (sx - VW / 2) / ZOOM + c.x, y: (sy - VH / 2) / ZOOM + c.y }; }

/* Draws one frame of an animation with its feet at (x, y). Sprites face right; flip mirrors them. */
function drawSprite(anim, idx, x, y, scale, flip, alpha, flash, g) {
  g = g || ctx;
  const fr = ATLAS[anim];
  if (!fr || !atlasReady) {
    g.fillStyle = '#d61f33'; g.beginPath(); g.arc(x, y - 20, 14 * scale, 0, TAU); g.fill();
    return;
  }
  const f = fr[clamp(idx | 0, 0, fr.length - 1)];
  const sx = f[0], sy = f[1], w = f[2], h = f[3], ax = f[4];
  const img = anim[1] === '_' && TINT[anim[0]] || atlasImg;
  g.save();
  g.translate(Math.round(x), Math.round(y));
  if (flip) g.scale(-1, 1);
  g.globalAlpha = alpha === undefined ? 1 : alpha;
  g.drawImage(img, sx, sy, w, h, -ax * scale, -h * scale, w * scale, h * scale);
  if (flash > 0) {
    g.globalCompositeOperation = 'lighter';
    g.globalAlpha = flash;
    g.drawImage(img, sx, sy, w, h, -ax * scale, -h * scale, w * scale, h * scale);
  }
  g.restore();
}
function shadow(x, y, rx) {
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.beginPath(); ctx.ellipse(x, y, rx, rx * 0.34, 0, 0, TAU); ctx.fill();
}
function drawTentacle(x0, y0, ang, len, width, phase, main, glow) {
  const N = 10, px = -Math.sin(ang), py = Math.cos(ang), pts = [];
  for (let k = 0; k <= N; k++) {
    const s = k / N, wob = Math.sin(S.time * 7 + phase + s * 5) * 8 * s;
    pts.push(x0 + Math.cos(ang) * len * s + px * wob, y0 + Math.sin(ang) * len * s + py * wob);
  }
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 2; pass++) {
    ctx.strokeStyle = pass ? main : glow;
    for (let k = 0; k < N; k++) {
      ctx.lineWidth = width * (1 - k / N) + 1.5 + (pass ? 0 : 5);
      ctx.beginPath(); ctx.moveTo(pts[k * 2], pts[k * 2 + 1]); ctx.lineTo(pts[k * 2 + 2], pts[k * 2 + 3]); ctx.stroke();
    }
  }
}
const HUMAN_SCALE = 1.0, ENEMY_SCALE = 1.05;
function drawHuman(h) {
  const op = clamp(h.op, 0, 1), flip = Math.cos(h.a) < 0;
  ctx.globalAlpha = op; shadow(h.x, h.y, 15); ctx.globalAlpha = 1;
  if (h.courier) { const pl = 0.5 + 0.5 * Math.sin(S.time * 8); ctx.strokeStyle = 'rgba(255,209,102,' + (0.5 + pl * 0.5) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(h.x, h.y, 22, 8, 0, 0, TAU); ctx.stroke(); }
  let anim, idx;
  if (h.frightT > 0 && h.kind === 'w') { anim = 'w_fright'; idx = (h.walk * 0.6) % 3; }
  else if (h.state === 'flee') { anim = (h.kind === 'g' ? 'h' : h.kind) + '_run'; idx = h.walk % 3; }
  else { anim = (h.kind === 'g' ? 'h' : h.kind) + '_walk'; idx = h.walk % 4; }
  drawSprite(anim, idx, h.x, h.y, HUMAN_SCALE, flip, op, h.dieT >= 0 ? 0.5 : 0);
  if (h.kind === 'g') { ctx.globalAlpha = op; ctx.fillStyle = 'rgba(255,40,70,0.95)'; ctx.beginPath(); ctx.arc(h.x + (flip ? -5 : 5), h.y - 80, 2.2, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
  if (h.alert > 0.05 && !h.leaving) {
    ctx.globalAlpha = h.alert * op;
    ctx.fillStyle = '#ffb347'; ctx.font = '800 18px Unbounded, system-ui, sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('!', h.x, h.y - 100);
    ctx.globalAlpha = 1;
  }
}
const CORPSE_ANIM = { w: 'w_death', m: 'm_knock', h: 'h_death', c: 'c_knock', g: 'h_death', a: 'a_knock', j: 'j_knock' };
function drawCorpse(c) {
  const a = c.t > 3.5 ? clamp(1 - (c.t - 3.5), 0, 1) : 1;
  drawSprite(CORPSE_ANIM[c.kind], Math.min(2, c.t * 7), c.x, c.y, HUMAN_SCALE, c.flip, a * 0.9, 0);
}
function drawEnemy(e) {
  if (drawSpecialEnemy(e)) return;
  const flip = Math.cos(e.a) < 0, op = clamp(e.op, 0, 1), ENEMY_SCALE = 1.05 * (e.elite ? 1.45 : 1) * (e.mini ? 0.72 : 1);
  ctx.globalAlpha = op; shadow(e.x, e.y, e.elite ? 22 : 15);
  if (e.mut) { drawMutAura(e); ctx.globalAlpha = op; }
  if (e.elite) { const pl = 0.5 + 0.5 * Math.sin(S.time * 6); ctx.strokeStyle = 'rgba(255,209,102,' + (0.45 + pl * 0.45) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(e.x, e.y, 30, 11, 0, 0, TAU); ctx.stroke(); }
  if (e.type === 'rghoul') {
    if (e.state === 'aim') {
      ctx.strokeStyle = 'rgba(255,60,90,' + (0.25 + (1 - e.t / 0.5) * 0.5) + ')'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(e.x, e.y - 50); ctx.lineTo(e.x + Math.cos(e.aimA) * 520, e.y - 50 + Math.sin(e.aimA) * 520); ctx.stroke();
    }
    const aimA = e.state === 'aim' ? e.aimA : e.a;
    for (let i = 0; i < 3; i++) drawTentacle(e.x, e.y - 52, (flip ? 0 : Math.PI) + (i - 1) * 0.6 + (e.state === 'aim' ? 0 : 0.3), 34, 4, i * 2 + e.id, '#7d2bd1', 'rgba(170,90,255,0.18)');
    drawSprite(e.moving ? 'h_run' : 'h_walk', e.moving ? e.walk % 3 : 0, e.x, e.y, ENEMY_SCALE, flip, op, e.hurt > 0 ? 0.7 : 0);
    ctx.fillStyle = 'rgba(255,40,70,0.9)';
    ctx.beginPath(); ctx.arc(e.x + (flip ? -5 : 5), e.y - 80, 2.2, 0, TAU); ctx.fill();
    if (e.flash > 0) { ctx.fillStyle = '#ff6b80'; ctx.beginPath(); ctx.arc(e.x + Math.cos(aimA) * 24, e.y - 50 + Math.sin(aimA) * 24, 7, 0, TAU); ctx.fill(); }
  } else if (e.type === 'ghoul') {
    const back = flip ? 0 : Math.PI;
    const lunge = e.state === 'windup' ? 1 - e.t / 0.35 : 0;
    for (let i = 0; i < 2; i++) {
      const ang = e.state === 'windup' ? e.a + (i - 0.5) * 0.5 : back + (i - 0.5) * 0.9 - 0.4 * (flip ? -1 : 1);
      drawTentacle(e.x, e.y - 48, ang, e.state === 'windup' ? 30 + lunge * 40 : 40, 5, i * 2 + e.id, '#a50f25', 'rgba(255,40,70,0.18)');
    }
    drawSprite(e.moving ? 'h_run' : 'h_walk', e.moving ? e.walk % 3 : 0, e.x, e.y, ENEMY_SCALE, flip, op, e.hurt > 0 ? 0.7 : 0);
    ctx.fillStyle = 'rgba(255,40,70,0.9)';
    ctx.beginPath(); ctx.arc(e.x + (flip ? -5 : 5), e.y - 80, 2.2, 0, TAU); ctx.fill();
  } else {
    if (e.state === 'aim') {
      ctx.strokeStyle = 'rgba(255,60,60,' + (0.25 + (1 - e.t / 0.5) * 0.5) + ')'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(e.x, e.y - 50); ctx.lineTo(e.x + Math.cos(e.aimA) * 600, e.y - 50 + Math.sin(e.aimA) * 600); ctx.stroke();
    }
    const anim = e.state === 'aim' || e.flash > 0 ? 'c_ready' : e.moving ? 'c_walk' : 'c_ready';
    drawSprite(anim, e.state === 'aim' ? 1 : e.walk % 4, e.x, e.y, ENEMY_SCALE, flip, op, e.hurt > 0 ? 0.7 : 0);
    // quinque case
    ctx.fillStyle = '#c9c4b8'; ctx.fillRect(e.x + (flip ? 8 : -16), e.y - 48, 8, 14);
    ctx.fillStyle = '#3a3d4f'; ctx.fillRect(e.x + (flip ? 9 : -15), e.y - 47, 6, 3);
    if (e.flash > 0) { ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(e.x + Math.cos(e.aimA) * 24, e.y - 50 + Math.sin(e.aimA) * 24, 7, 0, TAU); ctx.fill(); }
  }
  ctx.globalAlpha = 1;
  if (e.hp < e.max) {
    ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(e.x - 18, e.y - 104, 36, 4);
    ctx.fillStyle = e.elite ? '#ffd166' : e.type === 'ccg' ? '#e6dccb' : e.type === 'rghoul' ? '#b98aff' : '#ff4d5e'; ctx.fillRect(e.x - 18, e.y - (e.elite ? 140 : 104), 36 * Math.max(0, e.hp / e.max), 4);
  }
  if (e.mut) drawMutGlyphs(e);
}
function playerFrame() {
  const p = P.ultT > 0 ? 1 - P.ultT / CFG.ultTime : 0;
  const atk = P.spinT > 0 ? (S.time * 3.5) % 1 : P.atkAnim > 0 ? 1 - P.atkAnim / C.atkTime : -1;
  if (C.custom && CSHEETS[C.custom] && CSHEETS[C.custom].ready) return customFrame(P.char, p, atk);
  if (P.char === 'arima' && AR.ready) {
    if (P.down) return { anim: 'a_death', idx: 3 };
    if (P.ultT > 0) return p < 0.3 ? { anim: 'a_ult0', idx: p / 0.3 * 2.99 } : p < 0.6 ? { anim: 'a_shield', idx: (p - 0.3) / 0.3 * 2.99 } : { anim: 'a_dive', idx: (p - 0.6) / 0.4 * 1.99 };
    if (P.jumpT > 0) return { anim: 'a_dash', idx: 1 };
    if (P.spinT > 0) return { anim: 'a_loop', idx: Math.floor(S.time * 12) % 6 };
    if (atk >= 0) return { anim: 'a_lance', idx: atk * 4.99 };
    if (P.dashT > 0) return { anim: 'a_dash', idx: 1 };
    if (P.eatT > 0) return { anim: 'a_lance', idx: 4 };
    if (P.skT && Math.max(P.skT.shot, P.skT.leap, P.skT.spin) > CFG.skillCd - 0.25) return { anim: 'a_loop', idx: 3 };
    if (P.moving) return { anim: 'a_idle', idx: Math.floor(S.time * 9) % 3, bob: true };
    return { anim: 'a_idle', idx: Math.floor(S.time * 3) % 3 };
  }
  if (P.char === 'juuzou' && JZ.ready) {
    if (P.down) return { anim: 'j_death', idx: 3 };
    if (P.ultT > 0) return p < 0.25 ? { anim: 'j_ult0', idx: 0 } : p < 0.45 ? { anim: 'j_ult', idx: 0 } : { anim: 'j_slam', idx: Math.min(4.99, (p - 0.45) / 0.55 * 5) };
    if (P.jumpT > 0) return { anim: 'j_dash', idx: 1 };
    if (P.spinT > 0) return { anim: 'j_slam', idx: Math.floor(S.time * 14) % 5 };
    if (atk >= 0) return { anim: 'j_slam', idx: atk * 4.99 };
    if (P.dashT > 0) return { anim: 'j_dash', idx: 1 };
    if (P.eatT > 0) return { anim: 'j_slam', idx: 4 };
    if (P.skT && Math.max(P.skT.shot, P.skT.leap, P.skT.spin) > CFG.skillCd - 0.25) return { anim: 'j_act', idx: 0 };
    if (P.moving) return { anim: 'j_idle', idx: Math.floor(S.time * 10) % 3, bob: true };
    return { anim: 'j_idle', idx: Math.floor(S.time * 3) % 3 };
  }
  if (C.fac === 'ccg') {
    const sp = C.sp;
    if (P.down) return { anim: sp + '_knock', idx: 2 };
    if (P.ultT > 0 || atk >= 0 || P.eatT > 0) return { anim: sp + '_ready', idx: 1 };
    if (P.dashT > 0 || P.jumpT > 0) return { anim: sp + '_run', idx: 1 };
    if (P.moving) return { anim: sp + '_run', idx: Math.floor(S.time * 11) % 3 };
    return { anim: sp + '_ready', idx: 0 };
  }
  if (P.char === 'yamori') {
    if (P.down) return { anim: 'y_knock', idx: 2 };
    if (atk >= 0 || P.eatT > 0 || P.ultT > 0) return { anim: 'y_ready', idx: 1 };
    if (P.dashT > 0 || P.jumpT > 0) return { anim: 'y_run', idx: 1 };
    if (P.moving) return { anim: 'y_run', idx: Math.floor(S.time * 10) % 3 };
    return { anim: 'y_ready', idx: 0 };
  }
  if (P.char === 'eto') {
    if (P.down) return { anim: 'e_sway', idx: 0 };
    if (P.ultT > 0) return { anim: 'e_super', idx: Math.min(6, (1 - P.ultT / CFG.ultTime) * 7) };
    if (atk >= 0) return { anim: 'e_kagune', idx: atk * 4.99 };
    if (P.dashT > 0 || P.jumpT > 0) return { anim: 'e_twirl', idx: 1 };
    if (P.eatT > 0) return { anim: 'e_kagune', idx: 2 };
    if (P.moving) return { anim: 'e_sway', idx: Math.floor(S.time * 8) % 4 };
    return { anim: 'e_sway', idx: Math.floor(S.time * 2.5) % 4 };
  }
  if (P.down) return { anim: P.char === 'kaneki' ? 'k_idle' : P.char === 'tsukiyama' ? 'g_pose' : P.char === 'touka' ? 't_super' : 'r_sway', idx: P.char === 'touka' ? 5 : 0 };
  if (P.char === 'rize') {
    if (P.ultT > 0) { const i = Math.min(6, p * 7); return { anim: 'r_super', idx: i, fx: i >= 4, fxScale: 2.3 }; }
    if (atk >= 0) return { anim: 'r_kagune', idx: atk * 4.99 };
    if (P.dashT > 0 || P.jumpT > 0) return { anim: 'r_twirl', idx: 1 };
    if (P.eatT > 0) return { anim: 'r_kagune', idx: 2 };
    if (P.moving) return { anim: 'r_sway', idx: Math.floor(S.time * 8) % 4 };
    return { anim: 'r_sway', idx: Math.floor(S.time * 2.5) % 4 };
  }
  if (P.char === 'touka') {
    if (P.stormT > 0) return { anim: 't_jump', idx: 1 + Math.floor(S.time * 10) % 3 };
    if (P.ultT > 0) { const i = Math.min(5, p * 6); return { anim: 't_super', idx: i, fx: i >= 3 && i < 5, fxScale: 2.6 }; }
    if (atk >= 0) return { anim: 't_dash', idx: 1 + Math.floor(atk * 1.99) };
    if (P.dashT > 0 || P.jumpT > 0) return { anim: 't_dash', idx: 0 };
    if (P.eatT > 0) return { anim: 't_ready', idx: 1 };
    if (P.moving) return { anim: 't_run', idx: Math.floor(S.time * 12) % 5 };
    return { anim: 't_ready', idx: Math.floor(S.time * 3) % 3 };
  }
  if (P.char === 'tsukiyama') {
    if (P.ultT > 0) { const i = Math.min(6, p * 7); return { anim: 'g_super', idx: i, fx: i >= 4 && i < 6, fxScale: 2.4 }; }
    if (atk >= 0) return { anim: 'g_flourish', idx: atk * 5 };
    if (P.dashT > 0 || P.jumpT > 0) return { anim: 'g_pose', idx: 5 };
    if (P.eatT > 0) return { anim: 'g_flourish', idx: 2 };
    if (P.moving) return { anim: 'g_walk', idx: Math.floor(S.time * 9) % 4 };
    return { anim: 'g_pose', idx: 0 };
  }
  if (P.ultT > 0) return { anim: 'k_super', idx: Math.min(6, p * 7), fx: p * 7 >= 3, fxScale: CFG.ultFxScale };
  if (atk >= 0) return { anim: 'k_attack', idx: atk * 6 };
  if (P.dashT > 0 || P.jumpT > 0) return { anim: 'k_attack', idx: 3 };
  if (P.eatT > 0) return { anim: 'k_attack', idx: 1 };
  if (P.kag <= 0) return { anim: 'k_idle', idx: (S.time * 2.5) % 2 };
  if (P.kag < 1) return { anim: 'k_deploy', idx: P.kag * 5.99 };
  return { anim: 'k_deploy', idx: 4 + Math.floor(S.time * (P.moving ? 8 : 3)) % 2 };
}
function drawPlayer() {
  const fr = playerFrame();
  const flip = P.atkAnim > 0 ? Math.cos(P.atkDir) < 0 : P.flip !== undefined ? P.flip : Math.cos(P.look) < 0;
  const sc = C.scale * P.shrink;
  if (P.ult >= 1 && S.mode === 'play' && P.ultT <= 0) {
    const pulse = 0.5 + 0.5 * Math.sin(S.time * 8);
    ctx.strokeStyle = 'rgba(255,77,94,' + (0.25 + pulse * 0.35) + ')'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(P.x, P.y, 30 + pulse * 4, 11 + pulse * 1.5, 0, 0, TAU); ctx.stroke();
  }
  if (P.buffs.kagune > 0) {
    const g = ctx.createRadialGradient(P.x, P.y - 40, 6, P.x, P.y - 40, 70);
    g.addColorStop(0, 'rgba(255,42,69,' + (0.22 + 0.08 * Math.sin(S.time * 12)) + ')'); g.addColorStop(1, 'rgba(255,42,69,0)');
    ctx.fillStyle = g; ctx.fillRect(P.x - 70, P.y - 110, 140, 140);
  }
  const jk = P.jumpT > 0 ? clamp(1 - P.jumpT / CFG.leapTime, 0, 1) : 0, jh = Math.sin(jk * Math.PI) * 95;
  shadow(P.x, P.y, 16 * P.shrink * (1 - jh / 200));
  if (P.stormT > 0) {
    // крылья укаку
    for (const side of [-1, 1]) for (let k = 0; k < 3; k++) {
      const a = (side < 0 ? Math.PI : 0) + side * (-0.6 + k * 0.35) + Math.sin(S.time * 14 + k) * 0.12;
      drawTentacle(P.x, P.y - 60 - jh, a, 70 - k * 10, 10, k + side, k === 1 ? '#5a8cff' : '#ff7a2a', 'rgba(255,170,60,0.25)');
    }
  }
  if (P.lashT > 0) {
    const k = P.lashT / 0.28;
    for (let i = -1; i <= 1; i++) drawTentacle(P.x, P.y - 40, P.lashA + i * 0.22, P.lashR * (1 - k * 0.5), 10, i * 2, C.kc[0], C.kc[1]);
  }
  if (P.spinT > 0) {
    // вихрь: кагуне крутится вокруг
    if (C.fac === 'ccg') {
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) { const a0 = S.time * 15 + i / 3 * TAU; ctx.strokeStyle = C.kc[1]; ctx.lineWidth = 14; ctx.beginPath(); ctx.ellipse(P.x, P.y - 30, 120, 66, 0, a0, a0 + 1.2); ctx.stroke(); ctx.strokeStyle = C.kc[0]; ctx.lineWidth = 4; ctx.stroke(); }
    } else for (let i = 0; i < 4; i++) drawTentacle(P.x, P.y - 38, S.time * 13 + i / 4 * TAU, (P.spinR || 135) - 23, 9, i * 1.7, C.kc[0], C.kc[1]);
    ctx.strokeStyle = 'rgba(255,90,110,0.25)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(P.x, P.y, P.spinR || 135, (P.spinR || 135) * 0.55, 0, 0, TAU); ctx.stroke();
  }
  if (P.jumpT > 0 && P === ME) {
    ctx.strokeStyle = 'rgba(214,31,51,0.5)'; ctx.lineWidth = 2; ctx.setLineDash([6, 6]);
    ctx.beginPath(); ctx.ellipse(P.jx1, P.jy1, 150, 150 * 0.55, 0, 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  }
  const bob = (P.moving && (fr.anim === 'k_deploy' || fr.bob) ? Math.abs(Math.sin(S.time * 12)) * 3 : 0) + jh;
  const blink = P.inv > 0 && Math.floor(S.time * 18) % 2 === 0;
  if (fr.fx) drawSprite(fr.anim, fr.idx, P.x, P.y + 10, fr.fxScale, flip, 1, 0);
  else drawSprite(fr.anim, fr.idx, P.x, P.y - bob, sc, flip, P.down ? 0.4 : blink ? 0.45 : 1, S.mode === 'eaten' ? 0.4 : (P.buffs.kagune > 0 && Math.floor(S.time * 10) % 4 === 0 ? 0.25 : 0));
  if (C.fac === 'ccg' && !C.custom && !blink && !(P.char === 'juuzou' && JZ.ready) && !(P.char === 'arima' && AR.ready)) drawPlayerWeapon(flip, bob);
  if (C.tent && !P.down && !fr.fx) {
    const back = flip ? 0 : Math.PI, reach = P.atkAnim > 0 ? 1 - P.atkAnim / C.atkTime : 0;
    for (let i = 0; i < C.tent; i++) {
      const ang = reach > 0 ? P.atkDir + (i / (C.tent - 1) - 0.5) * 1.2 : back + (i / (C.tent - 1) - 0.5) * 1.7 - 0.45 * (flip ? -1 : 1);
      drawTentacle(P.x, P.y - 58 * sc / 1.3 - bob, ang, reach > 0 ? 60 + Math.sin(reach * Math.PI) * C.range * 0.6 : 52, 7, i * 1.7, C.kc[0], C.kc[1]);
    }
  }
  if (isCoop()) {
    // ник над напарником и метка «упал»
    ctx.textAlign = 'center'; ctx.font = '700 11px Unbounded, system-ui, sans-serif'; ctx.lineJoin = 'round';
    const label = P.down ? t('downHint') : P === ME ? '' : P.name;
    if (label) {
      const y = P.y - 118;
      ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.lineWidth = 3; ctx.strokeText(label, P.x, y);
      ctx.fillStyle = P.down ? '#ff6b7a' : '#6fd3ff'; ctx.fillText(label, P.x, y);
    }
    if (P.down) {
      ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(P.x, P.y - 50, 26, 0, TAU); ctx.stroke();
      if (P.rev > 0) { ctx.strokeStyle = '#5ee08a'; ctx.beginPath(); ctx.arc(P.x, P.y - 50, 26, -Math.PI / 2, -Math.PI / 2 + TAU * P.rev / CFG.reviveTime); ctx.stroke(); }
    }
  }
  if (P.buffs.shield > 0) {
    const a = P.buffs.shield < 1.5 && Math.floor(S.time * 10) % 2 ? 0.15 : 0.45;
    ctx.strokeStyle = 'rgba(111,211,255,' + a + ')'; ctx.lineWidth = 3;
    ctx.fillStyle = 'rgba(111,211,255,' + a * 0.25 + ')';
    ctx.beginPath(); ctx.ellipse(P.x, P.y - 42, 40, 58, 0, 0, TAU); ctx.fill(); ctx.stroke();
  }
  if (P.atkAnim > 0 && !(P.skCd > 0) && !(P.spinT > 0)) {
    const a = P.atkAnim / C.atkTime, R = C.range * rangeMul() * 0.88;
    ctx.strokeStyle = (C.fac === 'ccg' ? (C.ult === 'narukami' ? 'rgba(140,215,255,' : 'rgba(235,230,220,') : P.buffs.kagune > 0 ? 'rgba(255,40,70,' : 'rgba(255,90,110,') + a * 0.6 + ')'; ctx.lineWidth = 8 * a + 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.ellipse(P.x, P.y - 30, R, R * 0.65, 0, P.atkDir - 0.95, P.atkDir + 0.95); ctx.stroke();
  }
}
/* кадры игрока для персонажей на своих спрайтах */
const CFR = {
  ayato: { idle: ['b_idle', 3], atk: ['b_kag', 3], dash: ['b_dash', 0], spin: ['b_kag', 3], skill: ['b_kag', 2], eat: ['b_kag', 0],
    ult: p => p < 0.55 ? ['b_ult', Math.min(2.99, p / 0.55 * 3)] : ['b_ult', 2] },
  nishiki: { idle: ['n_idle', 3], atk: ['n_kick', 4], dash: ['n_ult', 0], spin: ['n_kick', 4], skill: ['n_kick', 3], eat: ['n_kick', 0],
    ult: p => ['n_ult', Math.min(4.99, p * 5)] },
  haise: { idle: ['q_idle', 2], atk: ['q_strike', 3], dash: ['q_strike', 2], spin: ['q_ult', 6], skill: ['q_act', 2], eat: ['q_strike', 0],
    ult: p => ['q_ult', Math.min(5.99, p * 6)] },
  mado: { idle: ['d_idle', 2], atk: ['d_strike', 3], dash: ['d_strike', 2], spin: ['d_strike', 3], skill: ['d_ult', 0], eat: ['d_strike', 0],
    ult: p => p < 0.4 ? ['d_ult', 0] : ['d_ult', p < 0.7 ? 1 : 2, true] },
  shinohara: { idle: ['p_idle', 2], atk: ['p_proto', 3], dash: ['p_act', 1], spin: ['p_proto', 5], skill: ['p_proto', 1], eat: ['p_act', 0],
    ult: p => p < 0.45 ? ['p_proto', 3 + Math.min(1.99, p / 0.45 * 2)] : ['p_arata', 0] }
};
function customFrame(id, p, atk) {
  const d = CFR[id];
  if (P.down) return { anim: d.idle[0], idx: 0 };
  if (P.ultT > 0) { const u = d.ult(p); return u[2] ? { anim: u[0], idx: u[1], fx: true, fxScale: C.scale } : { anim: u[0], idx: u[1] }; }
  if (P.jumpT > 0 || P.dashT > 0) return { anim: d.dash[0], idx: d.dash[1] };
  if (P.spinT > 0) return { anim: d.spin[0], idx: Math.floor(S.time * 12) % d.spin[1] };
  if (atk >= 0) return { anim: d.atk[0], idx: Math.min(d.atk[1] - 0.01, atk * d.atk[1]) };
  if (P.eatT > 0) return { anim: d.eat[0], idx: d.eat[1] };
  if (P.skT && Math.max(P.skT.shot, P.skT.leap, P.skT.spin) > CFG.skillCd - 0.25) return { anim: d.skill[0], idx: d.skill[1] };
  if (P.moving) return { anim: d.idle[0], idx: Math.floor(S.time * 9) % d.idle[1], bob: true };
  return { anim: d.idle[0], idx: Math.floor(S.time * 3) % d.idle[1] };
}
function bossFrame(b) {
  const p = b.T ? clamp(1 - b.t / b.T, 0, 1) : 0, D = b.D;
  switch (b.state) {
    case 'intro': return D.intro(b, clamp(1 - b.t / 1.8, 0, 1));
    case 'chase': return D.chase(b);
    case 'swipeW': return D.swipeW(b, p);
    case 'dashW': return D.dashW(b);
    case 'dash': return D.dash(b);
    case 'volleyW': return D.volleyW(b, p);
    case 'recover': return b.lastAtk === 'swipe' ? D.swipeRec(b) : b.lastAtk === 'volley' ? D.volleyRec(b) : D.dashRec(b);
    case 'stun': return D.stun(b);
    case 'eating': return D.eat(b);
    case 'dying': return D.die(b);
  }
  return D.chase(b);
}
function drawBoss() {
  const b = boss, fr = bossFrame(b);
  const ang = b.state === 'dash' || b.state === 'dashW' ? b.lockA : b.a;
  const flip = Math.cos(ang) < 0;
  shadow(b.x, b.y, 22);
  if ((b.enraged || b.D.aura) && b.state !== 'dying') {
    const g = ctx.createRadialGradient(b.x, b.y - 50, 10, b.x, b.y - 50, 90);
    g.addColorStop(0, 'rgba(255,40,70,0.25)'); g.addColorStop(1, 'rgba(255,40,70,0)');
    ctx.fillStyle = g; ctx.fillRect(b.x - 90, b.y - 140, 180, 180);
  }
  let x = b.x, y = b.y;
  const shaky = b.state === 'dying' || b.state === 'stun' || b.state === 'swipeW' || b.state === 'dashW';
  if (shaky && !reduceMotion) { const k = b.state === 'dying' ? 3 : 1; x += rand(-1.5, 1.5) * k; y += rand(-1, 1) * k; }
  const alpha = b.state === 'intro' ? clamp((1.8 - b.t) * 2, 0, 1) : b.state === 'dying' ? (Math.floor(b.anim * 16) % 2 ? 0.5 : 1) : 1;
  if (b.D.tentacles && b.state !== 'dying') {
    const [tm, tg, tn] = b.D.tentacles, back = flip ? 0 : Math.PI, reach = b.state === 'swipeW' ? 1 - b.t / b.T : 0;
    for (let i = 0; i < tn; i++) {
      const ang = reach > 0 ? b.lockA + (i / (tn - 1) - 0.5) * 1.4 : back + (i / (tn - 1) - 0.5) * 1.8 - 0.5 * (flip ? -1 : 1);
      drawTentacle(x, y - 62 * b.D.scale / 1.5, ang, (reach > 0 ? 90 + reach * 90 : 70) * b.D.scale / 1.5, 9, i * 1.9 + 3, tm, tg);
    }
  }
  if (b.airOn) { ctx.strokeStyle = 'rgba(255,120,60,' + (0.4 + 0.4 * Math.sin(S.time * 20)) + ')'; ctx.lineWidth = 3; ctx.beginPath(); ctx.ellipse(b.ax1, b.ay1, 125, 60, 0, 0, TAU); ctx.stroke(); }
  if (b.D.armor && b.state === 'stun' && Math.random() < 0.6) particles.push({ x: b.x + rand(-26, 26), y: b.y - rand(40, 110), vx: rand(-20, 20), vy: -60, life: 0.7, max: 0.7, r: rand(4, 8), c: 'rgba(210,225,240,0.5)' });
  drawSprite(fr[0], fr[1], x, y - (b.airH || 0), b.D.scale, flip, alpha, b.hurt > 0 ? 0.7 : (b.D.armor && b.state === 'stun' ? 0.25 + 0.2 * Math.sin(S.time * 14) : 0));
  drawBossWeapon(b, x, y, flip);
  if (b.state === 'stun') {
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 3; i++) {
      const a = b.anim * 5 + i / 3 * TAU;
      ctx.beginPath(); ctx.arc(b.x + Math.cos(a) * 22, b.y - 128 + Math.sin(a) * 6, 3, 0, TAU); ctx.fill();
    }
  }
}
function drawTelegraph() {
  const b = boss;
  if (b.state === 'swipeW') {
    const p = 1 - b.t / b.T;
    ctx.fillStyle = 'rgba(214,31,51,' + (0.1 + p * 0.25) + ')';
    const sR = b.D.swipeR || 175, sA = b.D.swipeArc || 1.3;
    ctx.beginPath();
    if (sA >= Math.PI) ctx.arc(b.x, b.y, sR, 0, TAU);
    else { ctx.moveTo(b.x, b.y); ctx.arc(b.x, b.y, sR, b.lockA - sA, b.lockA + sA); ctx.closePath(); }
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,77,94,0.6)'; ctx.lineWidth = 2; ctx.stroke();
  } else if (b.state === 'dashW') {
    const p = 1 - b.t / b.T;
    ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.lockA);
    ctx.fillStyle = 'rgba(214,31,51,0.12)'; ctx.fillRect(0, -b.r - 8, 560, (b.r + 8) * 2);
    ctx.fillStyle = 'rgba(214,31,51,0.22)'; ctx.fillRect(0, -b.r - 8, 560 * p, (b.r + 8) * 2);
    ctx.strokeStyle = 'rgba(255,77,94,0.55)'; ctx.lineWidth = 2; ctx.strokeRect(0, -b.r - 8, 560, (b.r + 8) * 2);
    ctx.restore();
  } else if (b.state === 'volleyW') {
    const p = 1 - b.t / b.T;
    ctx.strokeStyle = 'rgba(255,208,214,' + (0.25 + p * 0.5) + ')'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(b.x, b.y, 40 + p * 30, (40 + p * 30) * 0.4, 0, 0, TAU); ctx.stroke();
  }
  if (b.swipeFx > 0) {
    const a = b.swipeFx / 0.22;
    ctx.strokeStyle = 'rgba(255,220,225,' + a * 0.8 + ')'; ctx.lineWidth = 12 * a + 2; ctx.lineCap = 'round';
    const sR = (b.D.swipeR || 175) * 0.86, sA = Math.min(Math.PI, (b.D.swipeArc || 1.3) - 0.05);
    ctx.beginPath(); ctx.arc(b.x, b.y - 20, sR, b.lockA - sA, b.lockA + sA); ctx.stroke();
  }
}
/* Зоны IXA: круг на земле, который заполняется, а потом из него бьют колья. */
function drawZones() {
  for (const z of zones) {
    const p = clamp(1 - z.t / z.T, 0, 1), c = z.c || '111,211,255';
    ctx.fillStyle = 'rgba(' + c + ',' + (0.08 + p * 0.18) + ')';
    ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r, z.r * 0.55, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(' + c + ',' + (0.4 + p * 0.5) + ')'; ctx.lineWidth = 2; ctx.setLineDash(z.own ? [8, 6] : []); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(' + c + ',0.25)';
    ctx.beginPath(); ctx.ellipse(z.x, z.y, z.r * p, z.r * 0.55 * p, 0, 0, TAU); ctx.fill();
  }
}
/* ---- Куинке: копьё IXA, коса Джейсон, дубина Доудзима ---- */
function drawIxa(hx, hy, a, len) {
  const ex = hx + Math.cos(a) * len, ey = hy + Math.sin(a) * len * 0.7;
  ctx.strokeStyle = 'rgba(111,211,255,0.35)'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.strokeStyle = '#1b1d26'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(hx - Math.cos(a) * 18, hy - Math.sin(a) * 12); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.strokeStyle = '#cfe9ff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(ex - Math.cos(a) * 22, ey - Math.sin(a) * 15); ctx.lineTo(ex, ey); ctx.stroke();
}
function drawScythe(hx, hy, a, dir) {
  const len = 62, ex = hx + Math.cos(a) * len, ey = hy + Math.sin(a) * len * 0.75;
  ctx.strokeStyle = '#2a2a33'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(hx - Math.cos(a) * 16, hy - Math.sin(a) * 12); ctx.lineTo(ex, ey); ctx.stroke();
  const n = a + Math.PI / 2 * dir;
  ctx.fillStyle = '#c8102e'; ctx.strokeStyle = '#ffd0d6'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(ex, ey);
  ctx.quadraticCurveTo(ex + Math.cos(n) * 34 + Math.cos(a) * 10, ey + Math.sin(n) * 26 + Math.sin(a) * 8, ex + Math.cos(n) * 46 - Math.cos(a) * 18, ey + Math.sin(n) * 34 - Math.sin(a) * 14);
  ctx.quadraticCurveTo(ex + Math.cos(n) * 22, ey + Math.sin(n) * 16, ex - Math.cos(a) * 6, ey - Math.sin(a) * 5);
  ctx.closePath(); ctx.fill(); ctx.stroke();
}
function drawClub(hx, hy, a) {
  const len = 50, ex = hx + Math.cos(a) * len, ey = hy + Math.sin(a) * len * 0.75;
  ctx.strokeStyle = '#3a3d4f'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(ex, ey); ctx.stroke();
  ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
  ctx.fillStyle = '#9aa0b4'; ctx.strokeStyle = '#1b1d26'; ctx.lineWidth = 1.5;
  ctx.fillRect(-6, -9, 22, 18); ctx.strokeRect(-6, -9, 22, 18);
  ctx.fillStyle = '#d61f33'; ctx.fillRect(4, -9, 3, 18);
  ctx.restore();
}
/* Оружие игрока-следователя. */
function drawPlayerWeapon(flip, yOff) {
  const dir = flip ? -1 : 1, hx = P.x + dir * 9, hy = P.y - 50 * C.scale / 1.12 - yOff;
  const p = P.atkAnim > 0 ? 1 - P.atkAnim / C.atkTime : -1, ad = P.atkDir;
  ctx.save(); ctx.lineCap = 'round';
  let a;
  if (P.spinT > 0) a = S.time * 16;
  else if (p >= 0) a = C.weapon === 'jason' ? ad + p * TAU : C.weapon === 'ixa' ? ad : ad - 1.3 + p * 2.6;
  else a = flip ? Math.PI + 0.7 : -0.7;
  if (P.down) { ctx.restore(); return; }
  if (C.weapon === 'ixa') drawIxa(hx, hy, a, p >= 0 ? 74 + Math.sin(p * Math.PI) * 60 : 70);
  else if (C.weapon === 'jason') drawScythe(hx, hy, a, dir);
  else drawClub(hx, hy, a);
  if (P.ultT > 0 && C.ult === 'narukami') {
    ctx.strokeStyle = 'rgba(200,235,255,' + (0.5 + 0.5 * Math.random()) + ')'; ctx.lineWidth = 2;
    ctx.beginPath(); let zx = P.x, zy = P.y - 100; ctx.moveTo(zx, zy);
    for (let i = 0; i < 6; i++) { zx += rand(-16, 16); zy -= rand(5, 12); ctx.lineTo(zx, zy); }
    ctx.stroke();
  }
  ctx.restore();
}
/* Оружие следователей поверх перекрашенного спрайта. */
function drawBossWeapon(b, x, y, flip) {
  const W_ = b.D.weapon; if (!W_ || b.state === 'dying' || b.state === 'stun' || (b.id === 'juuzou' && JZ.ready) || (b.id === 'arima' && AR.ready)) return;
  const dir = flip ? -1 : 1, hx = x + dir * 10, hy = y - 52;
  const p = b.T ? clamp(1 - b.t / b.T, 0, 1) : 0;
  ctx.save(); ctx.lineCap = 'round';
  if (W_ === 'ixa') {
    // IXA — длинное чёрное копьё; при выпаде вытягивается вперёд
    let a = b.state === 'swipeW' || b.state === 'dashW' || b.state === 'dash' ? b.lockA : (flip ? Math.PI + 0.5 : -0.5);
    let len = 74;
    if (b.state === 'swipeW') len = 74 + p * 30;
    if (b.state === 'recover' && b.lastAtk === 'swipe') { a = b.lockA; len = 150; }
    if (b.state === 'dash') len = 120;
    drawIxa(hx, hy, a, len);
    if (b.state === 'volleyW') {   // Наруками заряжается
      ctx.strokeStyle = 'rgba(200,235,255,' + (0.5 + 0.5 * Math.random()) + ')'; ctx.lineWidth = 2;
      ctx.beginPath(); let zx = x, zy = y - 100; ctx.moveTo(zx, zy);
      for (let i = 0; i < 5; i++) { zx += rand(-14, 14); zy -= rand(4, 10); ctx.lineTo(zx, zy); }
      ctx.stroke();
    }
    // очки
    ctx.fillStyle = '#111'; ctx.fillRect(x + dir * 2 - 4, y - 97 * b.D.scale / 1.32, 9, 2);
  } else if (W_ === 'jason') {
    // Джейсон — большая коса; во время удара крутится вокруг
    let a = flip ? Math.PI + 0.9 : -0.9;
    if (b.state === 'swipeW') a = b.anim * -6;
    if (b.state === 'recover' && b.lastAtk === 'swipe') a = b.anim * 18;
    drawScythe(hx, hy, a, dir);
    // красные шпильки и шов
    const top = y - 95 * b.D.scale / 1.12;
    ctx.fillStyle = '#ff2a45'; ctx.fillRect(x - dir * 6, top, 6, 2); ctx.fillRect(x - dir * 4, top + 4, 6, 2);
    ctx.strokeStyle = '#d61f33'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + dir * 4, top + 12); ctx.lineTo(x + dir * 4, top + 20); ctx.stroke();
  }
  ctx.restore();
}
function drawShot(s, mine) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(s.x, s.y, 8, 3, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(s.x, s.y - 34);
  if (s.kind === 'wave') {
    ctx.rotate(s.a);
    ctx.strokeStyle = 'rgba(230,220,203,0.35)'; ctx.lineWidth = 14; ctx.beginPath(); ctx.arc(-10, 0, 30, -1, 1); ctx.stroke();
    ctx.strokeStyle = '#e6dccb'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(-10, 0, 30, -1, 1); ctx.stroke();
  } else if (s.kind === 'pshot') {
    ctx.rotate(s.a);
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(-34, -4, 30, 8);
    ctx.fillStyle = s.c || '#c8102e'; ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-10, -6); ctx.lineTo(-4, 0); ctx.lineTo(-10, 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe3e6'; ctx.fillRect(2, -1, 10, 2);
  } else if (s.kind === 'bolt') {
    ctx.rotate(s.a);
    ctx.strokeStyle = 'rgba(111,211,255,0.45)'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(-18, -5); ctx.lineTo(-8, 4); ctx.lineTo(4, -4); ctx.lineTo(12, 0); ctx.stroke();
    ctx.strokeStyle = '#f2fbff'; ctx.lineWidth = 2.2; ctx.stroke();
  } else if (s.kind === 'knife') {
    ctx.rotate(s.a + S.time * 18);
    ctx.fillStyle = '#d9dde8'; ctx.beginPath(); ctx.moveTo(10, 0); ctx.lineTo(-4, -3); ctx.lineTo(-4, 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c8102e'; ctx.fillRect(-9, -2, 5, 4);
  } else if (s.kind === 'bullet') {
    ctx.rotate(s.a);
    ctx.fillStyle = 'rgba(255,224,138,0.35)'; ctx.fillRect(-18, -2.5, 18, 5);
    ctx.fillStyle = '#fff6d6'; ctx.fillRect(-6, -1.5, 10, 3);
  } else if (s.kind === 'feather') {
    ctx.rotate(s.a);
    ctx.fillStyle = 'rgba(90,140,255,0.45)'; ctx.fillRect(-26, -2, 14, 4);
    ctx.fillStyle = 'rgba(255,90,31,0.6)'; ctx.beginPath(); ctx.ellipse(-4, 0, 14, 5, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.ellipse(2, 0, 7, 2.5, 0, 0, TAU); ctx.fill();
  } else if (s.kind === 'shard') {
    ctx.rotate(s.a);
    ctx.fillStyle = 'rgba(214,31,51,0.4)'; ctx.fillRect(-24, -3, 18, 6);
    ctx.fillStyle = '#c8102e'; ctx.beginPath(); ctx.moveTo(14, 0); ctx.lineTo(-8, -5); ctx.lineTo(-4, 0); ctx.lineTo(-8, 5); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff6b80'; ctx.fillRect(0, -1, 8, 2);
  } else {
    ctx.rotate(s.a + S.time * 14);
    ctx.lineCap = 'round';
    ctx.strokeStyle = mine ? 'rgba(255,40,70,0.6)' : 'rgba(214,31,51,0.55)'; ctx.lineWidth = mine ? 11 : 9;
    ctx.beginPath(); ctx.arc(0, 0, mine ? 14 : 11, -1.3, 1.3); ctx.stroke();
    ctx.strokeStyle = '#ffe3e6'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.arc(0, 0, mine ? 14 : 11, -1.3, 1.3); ctx.stroke();
  }
  ctx.restore();
}
function drawPickup(u) {
  const B = BUFFS[u.type], bob = Math.sin(u.t * 3) * 4, blink = u.life < 4 && Math.floor(u.t * 8) % 2;
  if (blink) return;
  const g = ctx.createRadialGradient(u.x, u.y - 22, 2, u.x, u.y - 22, 46);
  g.addColorStop(0, B.color + 'aa'); g.addColorStop(1, B.color + '00');
  ctx.fillStyle = g; ctx.fillRect(u.x - 46, u.y - 68, 92, 92);
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(u.x, u.y, 12, 4, 0, 0, TAU); ctx.fill();
  ctx.save(); ctx.translate(u.x, u.y - 24 + bob); ctx.rotate(u.t * 1.5);
  ctx.fillStyle = B.color; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(9, 0); ctx.lineTo(0, 12); ctx.lineTo(-9, 0); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#ffffff'; ctx.font = '700 10px Unbounded, system-ui, sans-serif'; ctx.textAlign = 'center';
  ctx.globalAlpha = 0.85; ctx.fillText(t('buff_' + u.type), u.x, u.y - 46 + bob); ctx.globalAlpha = 1;
}
function drawBossPointer(c) {
  const tg = S.pvp ? opponentOf(ME) : boss;
  if (!tg || tg.visible === false) return;
  const sx = (tg.x - c.x) * ZOOM + VW / 2, sy = (tg.y - 50 - c.y) * ZOOM + VH / 2, m = 46;
  if (sx > m && sx < VW - m && sy > 110 && sy < VH - m) return;
  const px = clamp(sx, m, VW - m), py = clamp(sy, 110, VH - m);
  const a = Math.atan2(sy - VH / 2, sx - VW / 2);
  ctx.save(); ctx.translate(px, py); ctx.rotate(a);
  ctx.fillStyle = 'rgba(167,123,255,0.9)';
  ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -11); ctx.lineTo(-3, 0); ctx.lineTo(-8, 11); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function render() {
  if (isFP()) {
    if (gfx === 'hi') { if (GL3.state === 'none') ensureThree(); if (GL3.state === 'ready') { render3D(); renderOverlays(); return; } }
    if (GL3.cv && !GL3.cv.hidden) GL3.cv.hidden = true;
    renderFP(); renderOverlays(); return;
  }
  if (GL3.cv && !GL3.cv.hidden) GL3.cv.hidden = true;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  ctx.fillStyle = '#05060a'; ctx.fillRect(0, 0, VW, VH);
  const c = camPos();
  ctx.save();
  ctx.translate(VW / 2, VH / 2); ctx.scale(ZOOM, ZOOM); ctx.translate(-c.x, -c.y);
  const sx = Math.max(0, Math.floor(c.x - c.hw)), sy = Math.max(0, Math.floor(c.y - c.hh));
  const ex = Math.min(W, Math.ceil(c.x + c.hw)), ey = Math.min(H, Math.ceil(c.y + c.hh));
  ctx.imageSmoothingEnabled = true;
  if (ex > sx && ey > sy) ctx.drawImage(bg, sx, sy, ex - sx, ey - sy, sx, sy, ex - sx, ey - sy);
  ctx.imageSmoothingEnabled = false;
  if (S.pvp) {
    ctx.fillStyle = 'rgba(3,3,8,0.6)';
    ctx.fillRect(0, 0, W, ARENA.y0); ctx.fillRect(0, ARENA.y1, W, H - ARENA.y1);
    ctx.fillRect(0, ARENA.y0, ARENA.x0, ARENA.y1 - ARENA.y0); ctx.fillRect(ARENA.x1, ARENA.y0, W - ARENA.x1, ARENA.y1 - ARENA.y0);
    ctx.strokeStyle = 'rgba(214,31,51,0.7)'; ctx.lineWidth = 4; ctx.setLineDash([18, 12]);
    ctx.strokeRect(ARENA.x0, ARENA.y0, ARENA.x1 - ARENA.x0, ARENA.y1 - ARENA.y0); ctx.setLineDash([]);
  }
  drawZones();
  for (const pl of players) if (pl.vortex) {
    const V = pl.vortex;
    ctx.save(); ctx.translate(V.x, V.y); ctx.scale(1, 0.55);
    for (let i = 0; i < 5; i++) {
      ctx.strokeStyle = i % 2 ? 'rgba(214,31,51,0.55)' : 'rgba(140,20,40,0.6)'; ctx.lineWidth = 8 - i;
      ctx.beginPath(); ctx.arc(0, 0, 40 + i * 32, S.time * (5 - i * 0.6) + i, S.time * (5 - i * 0.6) + i + 3.6); ctx.stroke();
    }
    ctx.restore();
  }
  if (boss) drawTelegraph();
  for (const r of rings) {
    const p = clamp(r.t / r.life, 0, 1), rad = Math.max(0, r.max * (1 - Math.pow(1 - p, 3)));
    ctx.fillStyle = 'rgba(' + r.rgb + ',' + 0.08 * (1 - p) + ')'; ctx.beginPath(); ctx.ellipse(r.x, r.y, rad, rad * 0.55, 0, 0, TAU); ctx.fill();
    ctx.strokeStyle = 'rgba(' + r.rgb + ',' + (1 - p) + ')'; ctx.lineWidth = 16 * (1 - p) + 2; ctx.stroke();
  }
  for (const k of corpses) drawCorpse(k);
  // depth-sort everyone standing on the street by their feet
  const list = [];
  for (const u of pickups) list.push({ y: u.y, u });
  for (const h of humans) list.push({ y: h.y, h });
  for (const e of enemies) list.push({ y: e.y, e });
  if (boss && boss.visible !== false) list.push({ y: boss.y, boss: true });
  for (const pl of players) if (pl.visible) list.push({ y: pl.y + (pl.ultT > 0 && pl.ultHit ? 1000 : 0), pl });
  for (const s of spikes) list.push({ y: s.y, s });
  for (const s of pshots) list.push({ y: s.y, s, mine: true });
  drawObjActors(list);
  list.sort((a, b) => a.y - b.y);
  drawObjGround();
  if (bombs.length) drawBombs();
  if (jzFx.length) drawJzFx(false);
  for (const o of list) {
    if (o.h) drawHuman(o.h); else if (o.e) drawEnemy(o.e); else if (o.u) drawPickup(o.u);
    else if (o.boss) drawBoss(); else if (o.pl) withPlayer(o.pl, drawPlayer); else if (o.fn) o.fn(); else drawShot(o.s, o.mine);
  }
  if (jzFx.length) drawJzFx(true);
  for (const p of particles) {
    const a = Math.max(0, p.life / p.max);
    ctx.globalAlpha = a; ctx.fillStyle = p.c;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r * (0.5 + a * 0.5), 0, TAU); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (const x of texts) {
    ctx.globalAlpha = clamp(x.life / x.max * 1.4, 0, 1);
    ctx.font = '800 ' + x.size + 'px Unbounded, system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 4; ctx.strokeText(x.txt, x.x, x.y);
    ctx.fillStyle = x.color; ctx.fillText(x.txt, x.x, x.y);
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  if (S.mode !== 'menu' && ME.visible) {
    const two = LOC.game && localP2(), vt = two ? camTarget() : { x: ME.x, y: ME.y - 30 };
    const px = (vt.x - c.x) * ZOOM + VW / 2, py = (vt.y - c.y) * ZOOM + VH / 2;
    const g = ctx.createRadialGradient(px, py, (two ? 330 : 210) * ZOOM, px, py, Math.max(VW, VH) * 0.8);
    g.addColorStop(0, 'rgba(4,5,10,0)'); g.addColorStop(1, 'rgba(4,5,10,0.72)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  }
  if (S.mode === 'play') { drawBossPointer(c); drawObjPointer(c); }
  if (S.mode === 'play') for (const h of humans) if (h.courier) {
    const sx = (h.x - c.x) * ZOOM + VW / 2, sy = (h.y - 50 - c.y) * ZOOM + VH / 2, m = 46;
    if (sx > m && sx < VW - m && sy > 110 && sy < VH - m) continue;
    const a = Math.atan2(sy - VH / 2, sx - VW / 2);
    ctx.save(); ctx.translate(clamp(sx, m, VW - m), clamp(sy, 110, VH - m)); ctx.rotate(a);
    ctx.fillStyle = 'rgba(255,209,102,0.95)'; ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(-8, -11); ctx.lineTo(-3, 0); ctx.lineTo(-8, 11); ctx.closePath(); ctx.fill(); ctx.restore();
  }
  renderOverlays();
}
function renderOverlays() {
  if ((S.ev === 'blackout' || S.darkMod) && S.mode === 'play' && ME) {
    // тьма: видно только вокруг себя
    let px = VW / 2, py = VH / 2;
    if (!isFP()) { const c = camPos(); px = (ME.x - c.x) * ZOOM + VW / 2; py = (ME.y - 30 - c.y) * ZOOM + VH / 2; }
    const r0 = Math.min(VW, VH) * (isFP() ? 0.18 : 0.14), g = ctx.createRadialGradient(px, py, r0, px, py, r0 * 2.6);
    g.addColorStop(0, 'rgba(2,2,5,0)'); g.addColorStop(1, 'rgba(2,2,5,0.93)');
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  }
  if (S.mode === 'play' && S.phase !== 'hunt' && ME.hp < 35) {
    const pulse = 0.5 + 0.5 * Math.sin(S.time * 6);
    const g = ctx.createRadialGradient(VW / 2, VH / 2, Math.min(VW, VH) * 0.35, VW / 2, VH / 2, Math.max(VW, VH) * 0.75);
    g.addColorStop(0, 'rgba(214,31,51,0)'); g.addColorStop(1, 'rgba(214,31,51,' + (0.18 + pulse * 0.14) + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
  }
  if (S.flash > 0) { ctx.fillStyle = 'rgba(214,31,51,' + S.flash * 0.28 + ')'; ctx.fillRect(0, 0, VW, VH); }
  if (S.mode === 'eaten' || S.mode === 'lose') {
    const k = S.mode === 'lose' ? 1 : 1 - clamp(S.endT / 2.2, 0, 1);
    ctx.fillStyle = 'rgba(110,5,16,' + k * 0.6 + ')'; ctx.fillRect(0, 0, VW, VH);
  }
}

/* ================= вид от первого лица =================
   Рейкастинг по тем же кварталам (blocks): стены — фасады с окнами, всё живое — спрайты-«билборды».
   Логика игры та же, меняется только картинка и управление (поворот мышью / пальцем). */
let view = (() => { try { return localStorage.getItem('ng_view') === 'fp' ? 'fp' : 'top'; } catch (e) { return 'top'; } })();
const FP = { fov: 1.12, eye: 58, bh: 240, zbuf: new Float32Array(1024), colW: 2, cols: 0, f: 1, cx: 0, cy: 0, yaw: 0, hor: 0, cos: 1, sin: 0 };
const isFP = () => view === 'fp' && ME && ['play', 'pause', 'eaten', 'dying'].includes(S.mode);
function setView(v) {
  if (v === 'fp' && LOC.game && localP2() && ['play', 'pause'].includes(S.mode)) { banner(t('p2NoFp'), '', 2, true); return; }
  view = v; try { localStorage.setItem('ng_view', v); } catch (e) {}
  if (ME && ME.yaw === undefined) ME.yaw = ME.face || 0;
  document.body.dataset.view = v;
  if (v !== 'fp' && document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
  const t1 = t(v === 'fp' ? 'viewFp' : 'viewTop');
  for (const id of ['viewBtn', 'pauseViewBtn']) { const b = $(id); if (b) b.textContent = t('viewLbl') + ': ' + t1; }
}
function myYaw() { if (ME.yaw === undefined) ME.yaw = ME.face || 0; return ME.yaw; }
function rayHit(ox, oy, dx, dy) {
  let best = Infinity, bi = -1, side = 0, u = 0;
  const tx = dx > 0 ? (W - ox) / dx : dx < 0 ? -ox / dx : Infinity, ty = dy > 0 ? (H - oy) / dy : dy < 0 ? -oy / dy : Infinity;
  if (tx < ty) { best = tx; side = 0; u = oy + dy * tx; } else { best = ty; side = 1; u = ox + dx * ty; }
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const t1 = (b.x - ox) / dx, t2 = (b.x + b.w - ox) / dx, t3 = (b.y - oy) / dy, t4 = (b.y + b.h - oy) / dy;
    const ax = Math.min(t1, t2), ay = Math.min(t3, t4);
    const tmin = Math.max(ax, ay), tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4));
    if (tmax >= tmin && tmin > 0 && tmin < best) {
      best = tmin; bi = i;
      if (ax > ay) { side = 0; u = oy + dy * tmin - b.y; } else { side = 1; u = ox + dx * tmin - b.x; }
    }
  }
  return { t: best, bi, side, u };
}
const hash3 = (a, b, c) => { const x = Math.sin(a * 12.9898 + b * 78.233 + c * 37.719) * 43758.5453; return x - Math.floor(x); };
/* мир → экран: depth (вперёд), lat (вправо) */
function fpCam(x, y) {
  const dx = x - FP.cx, dy = y - FP.cy;
  return { d: dx * FP.cos + dy * FP.sin, l: -dx * FP.sin + dy * FP.cos };
}
function fpProj(x, y, z) {
  const c = fpCam(x, y);
  if (c.d < 8) return null;
  const k = FP.f / c.d;
  return { x: VW / 2 + c.l * k, y: FP.hor + (FP.eye - (z || 0)) * k, k, d: c.d };
}
/* Многоугольник на земле (с отсечением всего, что позади камеры). */
function fpPoly(pts, fill, stroke, lw) {
  const cam = pts.map(p => fpCam(p[0], p[1])), near = 10, out = [];
  for (let i = 0; i < cam.length; i++) {
    const a = cam[i], b = cam[(i + 1) % cam.length];
    if (a.d >= near) out.push(a);
    if ((a.d >= near) !== (b.d >= near)) { const k = (near - a.d) / (b.d - a.d); out.push({ d: near, l: a.l + (b.l - a.l) * k }); }
  }
  if (out.length < 3) return;
  ctx.beginPath();
  out.forEach((p, i) => { const k = FP.f / p.d, x = VW / 2 + p.l * k, y = FP.hor + FP.eye * k; if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = lw || 2; ctx.stroke(); }
}
const circlePts = (x, y, r, a0, a1, center) => {
  const pts = [], n = 28; if (center) pts.push([x, y]);
  for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; pts.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); }
  return pts;
};
/* Спрайт стоя на земле в точке (x, y), с отсечением стенами по колонкам. */
function fpBill(anim, idx, x, y, scale, flip, alpha, flash, lift) {
  const p = fpProj(x, y, lift || 0); if (!p) return null;
  const dMin = FP.f / 4.2;   // вплотную не раздуваем спрайт на весь экран
  if (p.d < dMin) { p.k = FP.f / dMin; p.y = FP.hor + (FP.eye - (lift || 0)) * p.k; }
  const fr = ATLAS[anim]; if (!fr) return p;
  const f = fr[clamp(idx | 0, 0, fr.length - 1)], s = scale * p.k;
  const left = flip ? p.x - (f[2] - f[4]) * s : p.x - f[4] * s, right = left + f[2] * s;
  if (right < 0 || left > VW) return p;
  const c0 = Math.max(0, Math.floor(left / FP.colW)), c1 = Math.min(FP.cols - 1, Math.floor(right / FP.colW));
  let run = -1;
  for (let c = c0; c <= c1 + 1; c++) {
    const vis = c <= c1 && FP.zbuf[c] > p.d;
    if (vis && run < 0) run = c;
    if (!vis && run >= 0) {
      ctx.save(); ctx.beginPath(); ctx.rect(run * FP.colW, 0, (c - run) * FP.colW, VH); ctx.clip();
      drawSprite(anim, idx, p.x, p.y, s, flip, alpha, flash);
      ctx.restore(); run = -1;
    }
  }
  return p;
}
const fpVisible = p => { if (!p) return false; const c = clamp(Math.floor(p.x / FP.colW), 0, FP.cols - 1); return FP.zbuf[c] > p.d; };
const fpFlip = a => Math.cos(a - (FP.yaw + Math.PI / 2)) < 0;
function renderFP() {
  const yaw = myYaw();
  FP.yaw = yaw; FP.cos = Math.cos(yaw); FP.sin = Math.sin(yaw);
  FP.cx = ME.x; FP.cy = ME.y;
  FP.f = (VW / 2) / Math.tan(FP.fov / 2);
  FP.colW = VW > 900 ? 3 : 2; FP.cols = Math.ceil(VW / FP.colW);
  if (FP.zbuf.length < FP.cols) FP.zbuf = new Float32Array(FP.cols + 64);
  const shake = shakeAmt() > 0 ? rand(-1, 1) * shakeAmt() * 0.5 : 0;
  FP.hor = VH * 0.5 + shake + (ME.jumpT > 0 ? -Math.sin(clamp(1 - ME.jumpT / CFG.leapTime, 0, 1) * Math.PI) * 40 : 0);
  const red = !!(boss && boss.state !== 'dying') || S.pvp;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  // небо и луна
  const sky = ctx.createLinearGradient(0, 0, 0, FP.hor);
  sky.addColorStop(0, red ? '#12030a' : '#05070f'); sky.addColorStop(1, red ? '#3e0a14' : '#1a1630');
  ctx.fillStyle = sky; ctx.fillRect(0, 0, VW, FP.hor + 2);
  const ma = wrap(-0.9 - yaw);
  if (Math.abs(ma) < FP.fov) {
    const mx = VW / 2 + Math.tan(ma) * FP.f, my = FP.hor * 0.32, mr = VH * (red ? 0.11 : 0.06);
    const gl = ctx.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 3.5);
    gl.addColorStop(0, red ? 'rgba(214,31,51,0.45)' : 'rgba(230,220,203,0.3)'); gl.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gl; ctx.fillRect(mx - mr * 3.5, my - mr * 3.5, mr * 7, mr * 7);
    ctx.fillStyle = red ? '#c8102e' : '#e6dccb'; ctx.beginPath(); ctx.arc(mx, my, mr, 0, TAU); ctx.fill();
  }
  // земля
  const gr = ctx.createLinearGradient(0, FP.hor, 0, VH);
  gr.addColorStop(0, '#07080d'); gr.addColorStop(1, '#1c1f2a');
  ctx.fillStyle = gr; ctx.fillRect(0, FP.hor, VW, VH - FP.hor);
  // зоны, кольца, подсказки атак — на земле
  if (S.pvp) fpPoly([[ARENA.x0, ARENA.y0], [ARENA.x1, ARENA.y0], [ARENA.x1, ARENA.y1], [ARENA.x0, ARENA.y1]], null, 'rgba(214,31,51,0.6)', 3);
  for (const z of zones) { const p = clamp(1 - z.t / z.T, 0, 1), c = z.c || '111,211,255'; fpPoly(circlePts(z.x, z.y, z.r, 0, TAU), 'rgba(' + c + ',' + (0.12 + p * 0.25) + ')', 'rgba(' + c + ',0.8)'); }
  for (const pl of players) if (pl.vortex) for (let i = 0; i < 3; i++) { const a0 = S.time * (5 - i) + i; fpPoly(circlePts(pl.vortex.x, pl.vortex.y, 50 + i * 50, a0, a0 + 3.4), null, 'rgba(214,31,51,0.7)', 4); }
  for (const r of rings) { const p = r.t / r.life, rad = r.max * (1 - Math.pow(1 - p, 3)); fpPoly(circlePts(r.x, r.y + 20, Math.max(4, rad), 0, TAU), null, 'rgba(' + r.rgb + ',' + (1 - p) + ')', 3); }
  if (boss) {
    const b = boss;
    if (b.state === 'swipeW') { const p = 1 - b.t / b.T, sR = b.D.swipeR || 175, sA = b.D.swipeArc || 1.3; fpPoly(sA >= Math.PI ? circlePts(b.x, b.y, sR, 0, TAU) : circlePts(b.x, b.y, sR, b.lockA - sA, b.lockA + sA, true), 'rgba(214,31,51,' + (0.15 + p * 0.3) + ')', 'rgba(255,77,94,0.7)'); }
    else if (b.state === 'dashW') { const c = Math.cos(b.lockA), s2 = Math.sin(b.lockA), w = b.r + 8, L = 560; fpPoly([[b.x - s2 * w, b.y + c * w], [b.x + c * L - s2 * w, b.y + s2 * L + c * w], [b.x + c * L + s2 * w, b.y + s2 * L - c * w], [b.x + s2 * w, b.y - c * w]], 'rgba(214,31,51,0.2)', 'rgba(255,77,94,0.6)'); }
  }
  // стены
  const tanH = Math.tan(FP.fov / 2);
  for (let c = 0; c < FP.cols; c++) {
    const sx = c * FP.colW + FP.colW / 2, ca = (sx - VW / 2) / FP.f;
    const dx = FP.cos - FP.sin * ca, dy = FP.sin + FP.cos * ca, dl = Math.hypot(dx, dy);
    const h = rayHit(FP.cx, FP.cy, dx / dl, dy / dl);
    const perp = Math.max(1, h.t / dl * 1) * 1;
    const depth = h.t * (1 / dl);   // перпендикулярное расстояние = t / |dir| при dir = forward + right*ca
    FP.zbuf[c] = depth;
    const k = FP.f / depth, top = FP.hor - (FP.bh - FP.eye) * k, bot = FP.hor + FP.eye * k;
    const fog = clamp(depth / 1500, 0, 1);
    const base = h.bi < 0 ? 18 : h.side ? 34 : 26;
    const v = Math.round(base * (1 - fog * 0.7));
    ctx.fillStyle = 'rgb(' + v + ',' + (v + 3) + ',' + (v + 12) + ')';
    ctx.fillRect(c * FP.colW, top, FP.colW, bot - top);
    if (h.bi >= 0 && k > 0.05) {
      const wi = Math.floor(h.u / 44), wu = h.u - wi * 44;
      if (wu > 10 && wu < 32) {
        for (let fl = 0; fl < 6; fl++) {
          const z0 = 46 + fl * 32, z1 = z0 + 18;
          const lit = hash3(h.bi * 7 + h.side, wi, fl) < 0.32;
          const y0 = FP.hor - (z1 - FP.eye) * k, y1 = FP.hor - (z0 - FP.eye) * k;
          ctx.fillStyle = lit ? (hash3(wi, fl, h.bi) < 0.6 ? 'rgba(255,206,130,' : 'rgba(160,190,255,') + (0.75 * (1 - fog * 0.8)) + ')' : 'rgba(5,6,12,0.55)';
          ctx.fillRect(c * FP.colW, y0, FP.colW, y1 - y0);
        }
        // витрина на первом этаже
        if (hash3(h.bi, wi, 99) < 0.35) { const y0 = FP.hor - (34 - FP.eye) * k, y1 = FP.hor - (6 - FP.eye) * k; ctx.fillStyle = hash3(h.bi, wi, 7) < 0.5 ? 'rgba(214,31,51,0.5)' : 'rgba(233,166,64,0.45)'; ctx.fillRect(c * FP.colW, y0, FP.colW, y1 - y0); }
      }
    }
    if (fog > 0.05) { ctx.fillStyle = 'rgba(6,7,12,' + fog * 0.75 + ')'; ctx.fillRect(c * FP.colW, top, FP.colW, bot - top); }
    void perp;
  }
  // всё, что стоит на улице, — от дальнего к ближнему
  ctx.imageSmoothingEnabled = false;
  const L = [];
  const add = (x, y, fn) => { const c = fpCam(x, y); if (c.d > 8 && c.d < 1700 && Math.abs(c.l) < c.d * tanH * 1.3 + 120) L.push({ d: c.d, fn }); };
  for (let gx = 0; gx <= 4; gx++) for (let gy = 0; gy <= 3; gy++) {
    const lx = 96 + gx * 552 + 30, ly = 95 + gy * 470 - 30;
    add(lx, ly, () => {
      const p0 = fpProj(lx, ly, 0), p1 = fpProj(lx, ly, 150); if (!p0 || !fpVisible(p0)) return;
      ctx.fillStyle = '#2a2c36'; ctx.fillRect(p0.x - 2 * p0.k, p1.y, 4 * p0.k + 1, p0.y - p1.y);
      const g = ctx.createRadialGradient(p1.x, p1.y, 1, p1.x, p1.y, 70 * p1.k);
      g.addColorStop(0, 'rgba(243,199,122,0.55)'); g.addColorStop(1, 'rgba(243,199,122,0)');
      ctx.fillStyle = g; ctx.fillRect(p1.x - 70 * p1.k, p1.y - 70 * p1.k, 140 * p1.k, 140 * p1.k);
      ctx.fillStyle = '#f3c77a'; ctx.beginPath(); ctx.arc(p1.x, p1.y, Math.max(1.5, 4 * p1.k), 0, TAU); ctx.fill();
    });
  }
  for (const k of corpses) add(k.x, k.y, () => { const a = k.t > 3.5 ? clamp(1 - (k.t - 3.5), 0, 1) : 1; fpBill(CORPSE_ANIM[k.kind], Math.min(2, k.t * 7), k.x, k.y, HUMAN_SCALE, k.flip, a * 0.9, 0); });
  for (const u of pickups) add(u.x, u.y, () => {
    const B = BUFFS[u.type], p = fpProj(u.x, u.y, 26 + Math.sin(u.t * 3) * 4); if (!p || !fpVisible(p)) return;
    const r = Math.max(3, 13 * p.k);
    const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r * 3.5); g.addColorStop(0, B.color + 'aa'); g.addColorStop(1, B.color + '00');
    ctx.fillStyle = g; ctx.fillRect(p.x - r * 3.5, p.y - r * 3.5, r * 7, r * 7);
    ctx.fillStyle = B.color; ctx.beginPath(); ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + r * 0.75, p.y); ctx.lineTo(p.x, p.y + r); ctx.lineTo(p.x - r * 0.75, p.y); ctx.closePath(); ctx.fill();
    if (p.d < 500) { ctx.fillStyle = '#fff'; ctx.font = '700 ' + Math.round(clamp(11 * p.k * 1.6, 9, 16)) + 'px Unbounded, system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillText(t('buff_' + u.type), p.x, p.y - r * 2); }
  });
  for (const h of humans) add(h.x, h.y, () => {
    let anim, idx; const kk = h.kind === 'g' ? 'h' : h.kind;
    if (h.frightT > 0 && h.kind === 'w') { anim = 'w_fright'; idx = (h.walk * 0.6) % 3; }
    else if (h.state === 'flee') { anim = kk + '_run'; idx = h.walk % 3; }
    else { anim = kk + '_walk'; idx = h.walk % 4; }
    fpBill(anim, idx, h.x, h.y, HUMAN_SCALE, fpFlip(h.a), clamp(h.op, 0, 1), h.dieT >= 0 ? 0.5 : 0);
  });
  for (const e of enemies) add(e.x, e.y, () => {
    const anim = e.type === 'ccg' ? (e.state === 'aim' || !e.moving ? 'c_ready' : 'c_walk') : (e.moving ? 'h_run' : 'h_walk');
    const idx = e.type === 'ccg' ? (e.state === 'aim' ? 1 : e.walk % 4) : (e.moving ? e.walk % 3 : 0);
    const p = fpBill(anim, idx, e.x, e.y, ENEMY_SCALE * (e.elite ? 1.45 : 1), fpFlip(e.a), clamp(e.op, 0, 1), e.hurt > 0 ? 0.7 : 0);
    if (p && fpVisible(p) && e.hp < e.max) { const top = fpProj(e.x, e.y, 104); if (top) { const w = 40 * top.k; ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(top.x - w / 2, top.y, w, Math.max(2, 4 * top.k)); ctx.fillStyle = e.type === 'ccg' ? '#e6dccb' : e.type === 'rghoul' ? '#b98aff' : '#ff4d5e'; ctx.fillRect(top.x - w / 2, top.y, w * Math.max(0, e.hp / e.max), Math.max(2, 4 * top.k)); } }
    if (p && e.type !== 'ghoul' && e.state === 'aim' && fpVisible(p)) { const m = fpProj(e.x, e.y, 60); if (m) { ctx.fillStyle = 'rgba(255,60,60,0.8)'; ctx.beginPath(); ctx.arc(m.x, m.y, Math.max(2, 5 * m.k), 0, TAU); ctx.fill(); } }
  });
  if (boss && boss.visible !== false) add(boss.x, boss.y, () => {
    const b = boss, fr = bossFrame(b), ang = b.state === 'dash' || b.state === 'dashW' ? b.lockA : b.a;
    const p = fpProj(b.x, b.y, 0);
    if (p && (b.enraged || b.D.aura) && b.state !== 'dying' && fpVisible(p)) { const g = ctx.createRadialGradient(p.x, p.y - 50 * p.k, 4, p.x, p.y - 50 * p.k, 110 * p.k); g.addColorStop(0, 'rgba(255,40,70,0.3)'); g.addColorStop(1, 'rgba(255,40,70,0)'); ctx.fillStyle = g; ctx.fillRect(p.x - 110 * p.k, p.y - 160 * p.k, 220 * p.k, 220 * p.k); }
    fpBill(fr[0], fr[1], b.x, b.y, b.D.scale, fpFlip(ang), b.state === 'dying' ? (Math.floor(b.anim * 16) % 2 ? 0.5 : 1) : 1, b.hurt > 0 ? 0.7 : 0);
  });
  for (const pl of players) if (pl !== ME && pl.visible) add(pl.x, pl.y, () => withPlayer(pl, () => {
    const fr = playerFrame();
    const p = fpBill(fr.anim, fr.idx, P.x, P.y, C.scale * P.shrink, fpFlip(P.atkAnim > 0 ? P.atkDir : P.look), P.down ? 0.4 : 1, 0, P.jumpT > 0 ? Math.sin(clamp(1 - P.jumpT / CFG.leapTime, 0, 1) * Math.PI) * 95 : 0);
    const top = fpProj(P.x, P.y, 120);
    if (p && top && fpVisible(p)) { ctx.textAlign = 'center'; ctx.font = '700 12px Unbounded, system-ui, sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; const lb = P.down ? t('downHint') : P.name; ctx.strokeText(lb, top.x, top.y); ctx.fillStyle = P.down ? '#ff6b7a' : S.pvp ? '#ff6b7a' : '#6fd3ff'; ctx.fillText(lb, top.x, top.y); }
  }));
  const shot = (s, mine) => add(s.x, s.y, () => {
    const p = fpProj(s.x, s.y, 34); if (!p || !fpVisible(p)) return;
    const col = s.kind === 'bullet' ? '#fff6d6' : s.kind === 'bolt' ? '#cfefff' : s.kind === 'knife' ? '#d9dde8' : s.kind === 'feather' ? '#ff8a3d' : s.kind === 'wave' ? '#e6dccb' : mine ? (s.c || '#ff4d5e') : '#ff3355';
    const r = Math.max(2, (s.kind === 'wave' ? 26 : 8) * p.k);
    const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 2.4); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g; ctx.fillRect(p.x - r * 2.4, p.y - r * 2.4, r * 4.8, r * 4.8);
  });
  for (const s of spikes) shot(s, false);
  for (const s of pshots) shot(s, true);
  L.sort((a, b) => b.d - a.d);
  for (const o of L) o.fn();
  // частицы и всплывающие цифры
  for (const p of particles) {
    const q = fpProj(p.x, p.y + 40, 40); if (!q || q.d > 900 || q.d < 90 || !fpVisible(q)) continue;
    ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.c;
    const r = Math.max(1, p.r * q.k); ctx.fillRect(q.x - r, q.y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (const x of texts) {
    const q = fpProj(x.x, x.y + 90, 100 + (1 - x.life) * 40); if (!q || q.d > 1100) continue;
    ctx.globalAlpha = clamp(x.life / x.max * 1.4, 0, 1);
    ctx.font = '800 ' + Math.round(clamp(x.size * q.k * 1.4, 10, 40)) + 'px Unbounded, system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 4; ctx.strokeText(x.txt, q.x, q.y); ctx.fillStyle = x.color; ctx.fillText(x.txt, q.x, q.y);
  }
  ctx.globalAlpha = 1;
  drawFPWeapon();
  // прицел
  ctx.strokeStyle = 'rgba(236,230,218,0.75)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(VW / 2 - 9, VH / 2); ctx.lineTo(VW / 2 - 3, VH / 2); ctx.moveTo(VW / 2 + 3, VH / 2); ctx.lineTo(VW / 2 + 9, VH / 2);
  ctx.moveTo(VW / 2, VH / 2 - 9); ctx.lineTo(VW / 2, VH / 2 - 3); ctx.moveTo(VW / 2, VH / 2 + 3); ctx.lineTo(VW / 2, VH / 2 + 9); ctx.stroke();
  drawFPPointer();
  drawMinimap();
}
/* Толстое щупальце кагуне на переднем плане. */
function fpTentacle(x0, y0, ang, len, w, phase, main, glow) {
  const N = 16, px = -Math.sin(ang), py = Math.cos(ang), P2 = [];
  for (let k = 0; k <= N; k++) {
    const s = k / N, wob = Math.sin(S.time * 5 + phase + s * 4) * 14 * s;
    P2.push([x0 + Math.cos(ang) * len * s + px * wob, y0 + Math.sin(ang) * len * s + py * wob]);
  }
  ctx.lineCap = 'round';
  for (let pass = 0; pass < 3; pass++) {
    ctx.strokeStyle = pass === 0 ? glow : pass === 1 ? main : 'rgba(255,255,255,0.18)';
    for (let k = 0; k < N; k++) {
      const s = k / N;
      ctx.lineWidth = Math.max(2, w * (1 - s * 0.8) * (pass === 0 ? 1.5 : pass === 1 ? 1 : 0.25));
      ctx.beginPath(); ctx.moveTo(P2[k][0] + (pass === 2 ? -w * 0.15 : 0), P2[k][1]); ctx.lineTo(P2[k + 1][0] + (pass === 2 ? -w * 0.15 : 0), P2[k + 1][1]); ctx.stroke();
    }
  }
}
/* Руки: кагуне у гулей, куинке у следователей. */
function drawFPWeapon() {
  const p = ME.atkAnim > 0 ? 1 - ME.atkAnim / ME.C.atkTime : -1, sway = Math.sin(S.time * (ME.moving ? 9 : 2)) * (ME.moving ? 10 : 4);
  ctx.save();
  if (ME.C.fac === 'ccg') {
    const sc = Math.min(VW, VH) / 150;
    ctx.translate(VW * 0.74, VH + 10 + Math.abs(sway) * 0.5); ctx.scale(sc, sc); ctx.lineCap = 'round';
    let a = -2.0 + sway * 0.004;
    if (ME.spinT > 0) a = S.time * 16;
    else if (p >= 0) a = ME.C.weapon === 'jason' ? -2.0 - p * TAU : ME.C.weapon === 'ixa' ? -1.75 : -2.6 + p * 1.4;
    const len = ME.C.weapon === 'ixa' && p >= 0 ? 70 + Math.sin(p * Math.PI) * 30 : 70;
    if (ME.C.weapon === 'ixa') drawIxa(0, 0, a, len);
    else if (ME.C.weapon === 'jason') drawScythe(0, 0, a, -1);
    else drawClub(0, 0, a);
  } else drawFPKagune(p);
  ctx.restore();
}
/* ---------- кагуне от первого лица ---------- */
const KPAL = {
  kaneki: ['#3a0309', '#8a0a1d', '#d4203a', '#ff3a52'],
  rize: ['#2a0212', '#6e0a26', '#b8183e', '#ff2f6a'],
  tsukiyama: ['#1f1538', '#5b3fae', '#c9b8ff', '#efe8ff'],
  touka: ['#ff5a1f', '#ffb347', '#5a8cff', '#fff1c9'],
  yamori: ['#3a0309', '#8a0a1d', '#d4203a', '#ff3a52'],
  eto: ['#0f2a0c', '#2f6a28', '#6fd36a', '#c4ff9e']
};
const bez = (a, b, c, d, t) => { const u = 1 - t; return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d; };
/* Одно щупальце: толстое, из пластин, с шипами и светящейся прожилкой. */
function kaguneLimb(B, C1, C2, Tp, w0, pal, seed, glowK) {
  const N = 30, M = [], Nn = [];
  for (let i = 0; i <= N; i++) { const t = i / N; M.push([bez(B[0], C1[0], C2[0], Tp[0], t), bez(B[1], C1[1], C2[1], Tp[1], t)]); }
  for (let i = 0; i <= N; i++) {
    const a = M[Math.max(0, i - 1)], b = M[Math.min(N, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const s2 = i / N, w = w0 * (0.08 + 0.92 * Math.pow(1 - s2, 0.7)) * (1 + 0.05 * Math.sin(S.time * 6 + seed + i * 0.7));
    Nn.push([-ty, tx, tx, ty, w]);
  }
  const edge = (f, side) => M.map((q, i) => [q[0] + side * Nn[i][0] * Nn[i][4] * f / 2, q[1] + side * Nn[i][1] * Nn[i][4] * f / 2]);
  const tipD = Nn[N], tip = [M[N][0] + tipD[2] * w0 * 0.7, M[N][1] + tipD[3] * w0 * 0.7];
  const shape = (f) => { const L = edge(f, 1), R = edge(f, -1); ctx.beginPath(); L.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.lineTo(tip[0], tip[1]); for (let i = N; i >= 0; i--) ctx.lineTo(R[i][0], R[i][1]); ctx.closePath(); return [L, R]; };
  // мягкое красное свечение по форме щупальца (сужается вместе с ним)
  shape(1.5); ctx.fillStyle = 'rgba(255,30,60,' + (0.06 + glowK * 0.08) + ')'; ctx.fill();
  shape(1.2); ctx.fillStyle = 'rgba(255,30,60,' + (0.06 + glowK * 0.1) + ')'; ctx.fill();
  // шипы-зазубрины, смотрят назад (рисуем до тела, чтобы основание пряталось)
  const L0 = edge(1, 1), R0 = edge(1, -1);
  for (let i = 3; i < N - 3; i += 3) {
    for (const [E, sd] of [[R0, -1], [L0, 1]]) {
      if (sd > 0 && i % 6) continue;
      const n = Nn[i], w = n[4], bx = E[i][0], by = E[i][1];
      const sx = bx + sd * n[0] * w * 0.7 - n[2] * w * 0.55, sy = by + sd * n[1] * w * 0.7 - n[3] * w * 0.55;
      ctx.fillStyle = pal[0];
      ctx.beginPath(); ctx.moveTo(bx + n[2] * w * 0.35, by + n[3] * w * 0.35); ctx.lineTo(sx, sy); ctx.lineTo(bx - n[2] * w * 0.15, by - n[3] * w * 0.15); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = pal[2]; ctx.globalAlpha = 0.5; ctx.lineWidth = 1.2; ctx.beginPath(); ctx.moveTo(bx + n[2] * w * 0.3, by + n[3] * w * 0.3); ctx.lineTo(sx, sy); ctx.stroke(); ctx.globalAlpha = 1;
    }
  }
  // тело: тёмное к основанию, ярче к кончику
  const [L, R] = shape(1);
  const gr = ctx.createLinearGradient(B[0], B[1], Tp[0], Tp[1]);
  gr.addColorStop(0, '#0d0002'); gr.addColorStop(0.35, pal[0]); gr.addColorStop(0.75, pal[1]); gr.addColorStop(1, pal[2]);
  ctx.fillStyle = gr; ctx.fill();
  // объём: тень по одной стороне, глянец по другой
  ctx.save(); ctx.clip();
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,0.45)'; ctx.lineWidth = w0 * 0.35;
  ctx.beginPath(); R.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])); ctx.stroke();
  // пластины-сегменты: дуги поперёк
  for (let i = 1; i < N - 1; i++) {
    if (i % 2) continue;
    const n = Nn[i], w = n[4];
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = Math.max(1, w * 0.07);
    ctx.beginPath(); ctx.moveTo(L[i][0], L[i][1]); ctx.quadraticCurveTo(M[i][0] + n[2] * w * 0.35, M[i][1] + n[3] * w * 0.35, R[i][0], R[i][1]); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,120,135,0.16)'; ctx.lineWidth = Math.max(1, w * 0.04);
    ctx.beginPath(); ctx.moveTo(L[i][0] - n[2] * w * 0.08, L[i][1] - n[3] * w * 0.08); ctx.quadraticCurveTo(M[i][0] + n[2] * w * 0.27, M[i][1] + n[3] * w * 0.27, R[i][0] - n[2] * w * 0.08, R[i][1] - n[3] * w * 0.08); ctx.stroke();
  }
  // глянец
  ctx.strokeStyle = 'rgba(255,150,165,0.35)'; ctx.lineWidth = Math.max(1.5, w0 * 0.07);
  ctx.beginPath(); for (let i = 2; i < N - 1; i++) { const n = Nn[i], x = M[i][0] + n[0] * n[4] * 0.28, y = M[i][1] + n[1] * n[4] * 0.28; if (i === 2) ctx.moveTo(x, y); else ctx.lineTo(x, y); } ctx.stroke();
  // светящиеся прожилки-трещины
  ctx.strokeStyle = pal[3];
  for (let v = 0; v < 2; v++) {
    ctx.globalAlpha = (0.55 + glowK * 0.35) * (v ? 0.6 : 1); ctx.lineWidth = Math.max(1, w0 * (v ? 0.02 : 0.035));
    ctx.beginPath();
    for (let i = 1; i <= N - 1; i++) { const n = Nn[i], off = (Math.sin(i * 1.3 + seed * (v + 1) + S.time * 1.5) * 0.22 + (v ? -0.18 : 0.05)) * n[4]; const x = M[i][0] + n[0] * off, y = M[i][1] + n[1] * off; if (i === 1) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
  // кромка
  shape(1); ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function fpImpact(x, y, k, pal) {
  if (k <= 0) return;
  const R = Math.min(VW, VH) * 0.22 * k;
  const g = ctx.createRadialGradient(x, y, 0, x, y, R);
  g.addColorStop(0, 'rgba(255,255,255,' + 0.9 * k + ')'); g.addColorStop(0.25, pal[3]); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = Math.min(1, k * 1.2); ctx.fillStyle = g; ctx.fillRect(x - R, y - R, R * 2, R * 2);
  ctx.strokeStyle = pal[3]; ctx.lineWidth = 2;
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU + S.time * 3, r0 = R * 0.3, r1 = R * (0.9 + 0.4 * Math.sin(i * 7.3)); ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); ctx.lineTo(x + Math.cos(a) * r1, y + Math.sin(a) * r1); ctx.stroke(); }
  ctx.globalAlpha = 1;
}
function drawFPKagune(p) {
  const ch = ME.char, pal = KPAL[ch] || KPAL.kaneki, mn = Math.min(VW, VH);
  const cx = VW / 2, cy = VH / 2, sway = Math.sin(S.time * (ME.moving ? 8 : 2)) * mn * (ME.moving ? 0.015 : 0.008);
  const glowK = ME.buffs.kagune > 0 ? 1 : 0.4;
  const atk = p >= 0 ? Math.sin(clamp(p * 1.15, 0, 1) * Math.PI) : 0;
  const lash = ME.lashT > 0 ? Math.sin((1 - ME.lashT / 0.28) * Math.PI) : 0;
  const ult = ME.ultT > 0 ? clamp(1 - ME.ultT / CFG.ultTime, 0, 1) : 0;
  if (ch === 'touka') {
    // укаку: огненные крылья из кристаллов за плечами
    const storm = ME.stormT > 0, flare = Math.max(atk, storm ? 0.6 + 0.4 * Math.sin(S.time * 12) : 0);
    for (const side of [-1, 1]) {
      const bx = side < 0 ? VW * 0.06 : VW * 0.94, by = VH * 0.92;
      for (let i = 0; i < 8; i++) {
        const a = -Math.PI / 2 + side * (0.25 + i * 0.16 + flare * 0.15) + Math.sin(S.time * 4 + i) * 0.04;
        const len = VH * (0.32 + i * 0.025) * (1 + flare * 0.25), w = mn * 0.045;
        const tx = bx + Math.cos(a) * len, ty = by + Math.sin(a) * len;
        const g = ctx.createLinearGradient(bx, by, tx, ty);
        g.addColorStop(0, 'rgba(255,90,31,0.1)'); g.addColorStop(0.5, pal[1]); g.addColorStop(0.85, pal[0]); g.addColorStop(1, pal[2]);
        ctx.fillStyle = g; ctx.globalAlpha = 0.75 + 0.25 * Math.sin(S.time * 9 + i);
        const nx = -Math.sin(a), ny = Math.cos(a);
        ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + Math.cos(a) * len * 0.55 + nx * w, by + Math.sin(a) * len * 0.55 + ny * w); ctx.lineTo(tx, ty); ctx.lineTo(bx + Math.cos(a) * len * 0.55 - nx * w, by + Math.sin(a) * len * 0.55 - ny * w); ctx.closePath(); ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (atk > 0.05 || storm) {   // залп осколков в прицел
        ctx.strokeStyle = pal[3]; ctx.lineCap = 'round';
        for (let i = 0; i < 4; i++) {
          const k = ((S.time * 6 + i * 0.25) % 1), sx = bx + side * -VW * 0.1, sy = VH * 0.5, x = sx + (cx - sx) * k, y = sy + (cy - sy) * k + Math.sin(i * 3) * 20 * (1 - k);
          ctx.globalAlpha = (1 - k) * 0.9; ctx.lineWidth = mn * 0.012;
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - (cx - sx) * 0.08, y - (cy - sy) * 0.08); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
    fpImpact(cx, cy, atk * 0.6, pal);
    return;
  }
  if (ch === 'tsukiyama') {
    // коукаку: бур-рапира на правой руке
    const thrust = Math.max(atk, ME.dashT > 0 && ME.lunge ? 1 : 0);
    const B = [VW * 0.9, VH + mn * 0.05], rest = [VW * 0.66 + sway, VH * 0.6], Tt = [rest[0] + (cx - rest[0]) * thrust, rest[1] + (cy - rest[1]) * thrust];
    const a = Math.atan2(Tt[1] - B[1], Tt[0] - B[0]), len = Math.hypot(Tt[0] - B[0], Tt[1] - B[1]), w = mn * 0.16, nx = -Math.sin(a), ny = Math.cos(a);
    const g = ctx.createLinearGradient(B[0] + nx * w / 2, B[1] + ny * w / 2, B[0] - nx * w / 2, B[1] - ny * w / 2);
    g.addColorStop(0, pal[0]); g.addColorStop(0.45, pal[2]); g.addColorStop(1, pal[1]);
    ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(B[0] + nx * w / 2, B[1] + ny * w / 2); ctx.lineTo(Tt[0], Tt[1]); ctx.lineTo(B[0] - nx * w / 2, B[1] - ny * w / 2); ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.strokeStyle = 'rgba(20,10,40,0.45)'; ctx.lineWidth = w * 0.12;
    const ph = (S.time * (thrust > 0.1 ? 14 : 3)) % 1;
    for (let k = -1; k < 14; k++) { const s1 = (k + ph) / 13, x = B[0] + Math.cos(a) * len * s1, y = B[1] + Math.sin(a) * len * s1, ww = w * (1 - s1) * 0.6; ctx.beginPath(); ctx.moveTo(x + nx * ww, y + ny * ww); ctx.lineTo(x - nx * ww + Math.cos(a) * w * 0.25, y - ny * ww + Math.sin(a) * w * 0.25); ctx.stroke(); }
    ctx.restore();
    ctx.strokeStyle = pal[3]; ctx.globalAlpha = 0.6; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(B[0], B[1]); ctx.lineTo(Tt[0], Tt[1]); ctx.stroke(); ctx.globalAlpha = 1;
    fpImpact(cx, cy, atk * 0.8, pal);
    return;
  }
  // ринкаку (Канеки, Ризе): толстые щупальца с краёв экрана
  const many = ult > 0 || (ME.vortex && ch === 'rize') || (ch === 'yamori' && ME.buffs.kagune > 0 && ME.buffs.shield > 0);
  const n = many ? 10 : ch === 'rize' || ch === 'eto' ? 6 : 4;
  const spin = ME.spinT > 0;
  const lunge = Math.max(atk, lash);
  for (let k = n - 1; k >= 0; k--) {
    const side = k % 2 ? -1 : 1, tier = Math.floor(k / 2);
    let B, rest;
    if (many && tier >= 2) {   // в ульте лезут ещё и сверху и с боков
      const t2 = tier - 2;
      B = [side > 0 ? VW + mn * 0.1 : -mn * 0.1, VH * (0.15 + t2 * 0.25)];
      rest = [cx + side * VW * 0.12, cy - VH * 0.05 + t2 * VH * 0.06];
    } else {
      B = tier === 0 ? [side > 0 ? VW * 0.97 : VW * 0.03, VH + mn * 0.14] : [side > 0 ? VW + mn * 0.12 : -mn * 0.12, VH * (0.78 - (tier - 1) * 0.2)];
      rest = tier === 0 ? [cx + side * VW * 0.2 + sway * side, VH * 0.7 + sway] : [cx + side * VW * (0.3 + (tier - 1) * 0.04) + sway * side, VH * (0.42 - (tier - 1) * 0.12) + sway];
    }
    let Tt = rest;
    const active = many || (lunge > 0 && (ch === 'rize' || lash > 0 || (side > 0) === !!ME.fpSide || tier === 1));
    if (spin) { const th = S.time * 9 + k * TAU / n; Tt = [cx + Math.cos(th) * VW * 0.32, cy + Math.sin(th) * VH * 0.28]; }
    else if (active) { const e = many ? 0.55 + 0.45 * Math.sin(ult * Math.PI) : lunge; Tt = [rest[0] + (cx + side * mn * 0.02 * tier - rest[0]) * e, rest[1] + (cy - rest[1]) * e]; }
    const C1 = [B[0] - side * VW * 0.02, B[1] - VH * 0.45], C2 = [Tt[0] + side * VW * 0.26, Tt[1] - VH * 0.02];
    const w0 = mn * (ch === 'rize' ? 0.15 : 0.19) * (1 - tier * 0.18) * (many ? 0.85 : 1);
    kaguneLimb(B, C1, C2, Tt, w0, pal, k * 1.9, glowK + (active ? 0.6 : 0));
  }
  fpImpact(cx, cy, Math.max(lunge * 0.85, many ? 0.5 + 0.3 * Math.sin(S.time * 10) : 0), pal);
  if (many) {   // трещины и красный свет по краям
    const g = ctx.createRadialGradient(cx, cy, mn * 0.2, cx, cy, Math.max(VW, VH) * 0.7);
    g.addColorStop(0, 'rgba(214,31,51,0)'); g.addColorStop(1, 'rgba(214,31,51,0.35)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, VW, VH);
    ctx.strokeStyle = 'rgba(255,60,80,0.7)'; ctx.lineWidth = 2;
    for (let i = 0; i < 7; i++) { let x = cx + (i - 3) * VW * 0.08, y = VH; ctx.beginPath(); ctx.moveTo(x, y); for (let j = 0; j < 5; j++) { x += Math.sin(i * 5 + j * 3) * 30; y -= VH * 0.06; ctx.lineTo(x, y); } ctx.stroke(); }
  }
}
function drawFPPointer() {
  const tg = S.pvp ? opponentOf(ME) : boss;
  if (!tg || tg.visible === false) return;
  const rel = wrap(Math.atan2(tg.y - ME.y, tg.x - ME.x) - FP.yaw);
  if (Math.abs(rel) < FP.fov / 2) return;
  const right = rel > 0, x = right ? VW - 34 : 34, y = VH / 2;
  ctx.save(); ctx.translate(x, y); if (!right) ctx.scale(-1, 1);
  ctx.fillStyle = 'rgba(167,123,255,0.9)'; ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-8, -14); ctx.lineTo(-2, 0); ctx.lineTo(-8, 14); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function drawMinimap() {
  if (!SET.minimap) return;
  const ph = device === 'phone', R = ph ? Math.min(38, VH * 0.1) : Math.min(70, VW * 0.11), mx = ph ? VW / 2 : VW - R - 14, my = ph ? R + (boss || S.pvp ? 54 : 12) : 74 + R, sc = R / 520;
  ctx.save();
  ctx.beginPath(); ctx.arc(mx, my, R, 0, TAU); ctx.fillStyle = 'rgba(5,6,10,0.7)'; ctx.fill(); ctx.strokeStyle = 'rgba(236,230,218,0.25)'; ctx.lineWidth = 1.5; ctx.stroke(); ctx.clip();
  ctx.translate(mx, my); ctx.rotate(-FP.yaw - Math.PI / 2); ctx.scale(sc, sc); ctx.translate(-ME.x, -ME.y);
  ctx.fillStyle = '#262a3a'; for (const b of blocks) ctx.fillRect(b.x, b.y, b.w, b.h);
  const dot = (x, y, r, c) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(x, y, r / sc, 0, TAU); ctx.fill(); };
  for (const h of humans) dot(h.x, h.y, h.courier ? 3.2 : 1.6, h.courier ? '#ffd166' : h.kind === 'g' ? '#ff6b80' : '#e6dccb');
  for (const e of enemies) dot(e.x, e.y, 2.2, e.type === 'ccg' ? '#ffd166' : '#ff4d5e');
  for (const u of pickups) dot(u.x, u.y, 2.2, BUFFS[u.type].color);
  if (boss && boss.visible !== false) dot(boss.x, boss.y, 3.5, '#a77bff');
  for (const pl of players) if (pl !== ME) dot(pl.x, pl.y, 2.6, S.pvp ? '#ff6b7a' : '#6fd3ff');
  ctx.restore();
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(mx, my - 6); ctx.lineTo(mx + 4.5, my + 4); ctx.lineTo(mx - 4.5, my + 4); ctx.closePath(); ctx.fill();
}

/* ================= 3D-графика для вида от первого лица (Three.js, js/three.min.js) =================
   Дома — объёмные коробки с окнами, земля — та же карта района, персонажи — пиксельные спрайты в 3D.
   Грузится только когда нужен; если WebGL недоступен — остаётся простой вид (рейкастинг). */
let gfx = (() => { try { return localStorage.getItem('ng_gfx') === 'lo' ? 'lo' : 'hi'; } catch (e) { return 'hi'; } })();
const GL3 = { state: 'none', T: null };
function setGfx(v) {
  gfx = v; try { localStorage.setItem('ng_gfx', v); } catch (e) {}
  const lbl = t('gfxLbl') + ': ' + t(v === 'hi' ? 'gfxHi' : 'gfxLo');
  for (const id of ['gfxBtn', 'pauseGfxBtn']) { const b = $(id); if (b) b.textContent = lbl; }
  if (v !== 'hi' && GL3.cv) GL3.cv.hidden = true;
}
function want3D() { return gfx === 'hi' && isFP(); }
function ensureThree() {
  if (GL3.state !== 'none') return;
  if (window.THREE) { initGL3(); return; }
  GL3.state = 'loading';
  const sc = document.createElement('script'); sc.src = 'js/three.min.js';
  sc.onload = () => { GL3.state = 'none'; initGL3(); };
  sc.onerror = () => { GL3.state = 'failed'; };
  document.head.append(sc);
}
function seeded(n) { let s = n | 0 || 1; return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
function facadeCanvas(seed, emissive) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 512;
  const g = c.getContext('2d'), r = seeded(seed);
  g.fillStyle = emissive ? '#000' : '#232737'; g.fillRect(0, 0, 256, 512);
  if (!emissive) { for (let i = 0; i < 900; i++) { g.fillStyle = r() < 0.5 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.12)'; g.fillRect(r() * 256, r() * 512, 3, 3); } }
  for (let row = 0; row < 16; row++) for (let col = 0; col < 8; col++) {
    const x = col * 32 + 8, y = row * 32 + 9, lit = r() < 0.22, warm = r() < 0.7;
    if (emissive) { if (lit) { g.fillStyle = warm ? '#d9a860' : '#7e93cc'; g.fillRect(x, y, 16, 14); } }
    else { g.fillStyle = lit ? (warm ? '#ffcf8a' : '#9fb8ff') : '#0b0d16'; g.fillRect(x, y, 16, 14); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(x - 2, y + 15, 20, 2); }
  }
  return c;
}
function initGL3() {
  if (GL3.state === 'ready' || GL3.state === 'failed') return;
  const T = window.THREE; if (!T) { GL3.state = 'failed'; return; }
  try {
    const cv3 = document.createElement('canvas'); cv3.id = 'glCv';
    cv3.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;touch-action:none';
    cv.parentNode.insertBefore(cv3, cv);
    const R = new T.WebGLRenderer({ canvas: cv3, antialias: false, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min(window.devicePixelRatio || 1, device === 'phone' ? 1.25 : 1.5));
    const scene = new T.Scene();
    scene.background = new T.Color('#0a0c18');
    scene.fog = new T.Fog('#0a0c18', 260, 1700);
    const cam = new T.PerspectiveCamera(70, 1, 4, 4000);
    scene.add(new T.AmbientLight(0x505a80, 0.75));
    const moonL = new T.DirectionalLight(0xaab4ff, 0.45); moonL.position.set(-600, 900, -800); scene.add(moonL);
    const myL = new T.PointLight(0xffc890, 0.9, 420, 1.6); scene.add(myL);
    const bossL = new T.PointLight(0xff3050, 0, 360, 1.6); scene.add(bossL);
    // земля — карта района
    const gtex = new T.CanvasTexture(bg); gtex.anisotropy = 4;
    const ground = new T.Mesh(new T.PlaneGeometry(W, H), new T.MeshLambertMaterial({ map: gtex }));
    ground.rotation.x = -Math.PI / 2; ground.position.set(W / 2, 0, H / 2); scene.add(ground);
    const outer = new T.Mesh(new T.PlaneGeometry(W * 4, H * 4), new T.MeshLambertMaterial({ color: 0x0b0c12 }));
    outer.rotation.x = -Math.PI / 2; outer.position.set(W / 2, -0.5, H / 2); scene.add(outer);
    // дома: каждый квартал режем на 2–3 здания разной высоты, плюс кольцо домов за краем карты
    const facades = [1, 2, 3].map(sd => ({ map: facadeCanvas(sd * 97, false), em: facadeCanvas(sd * 97, true) }));
    const roofMat = new T.MeshLambertMaterial({ color: 0x161822 });
    const rnd = seeded(4242);
    const addBuilding = (x, z, w, d, h) => {
      const f = facades[(rnd() * 3) | 0];
      const mk = (len) => {
        const m = new T.CanvasTexture(f.map), e = new T.CanvasTexture(f.em);
        for (const tx of [m, e]) { tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(len / 256, h / 512); tx.anisotropy = 4; }
        return new T.MeshLambertMaterial({ map: m, emissiveMap: e, emissive: 0xffffff, emissiveIntensity: 0.75 });
      };
      const mx = mk(d), mz = mk(w);
      const box = new T.Mesh(new T.BoxGeometry(w, h, d), [mx, mx, roofMat, roofMat, mz, mz]);
      box.position.set(x + w / 2, h / 2, z + d / 2); scene.add(box);
    };
    for (const b of blocks) {
      const n = rnd() < 0.5 ? 2 : 3; let x = b.x;
      for (let i = 0; i < n; i++) { const w = i === n - 1 ? b.x + b.w - x : (b.w / n) * (0.8 + rnd() * 0.4); addBuilding(x, b.y, w, b.h, 170 + rnd() * 190); x += w; }
    }
    for (let x = -300; x < W + 300; x += 300) { addBuilding(x, -260, 300, 240, 200 + rnd() * 200); addBuilding(x, H + 20, 300, 240, 200 + rnd() * 200); }
    for (let z = 0; z < H; z += 300) { addBuilding(-260, z, 240, 300, 200 + rnd() * 200); addBuilding(W + 20, z, 240, 300, 200 + rnd() * 200); }
    // фонари
    const poleG = new T.CylinderGeometry(2, 3, 150, 6), poleM = new T.MeshLambertMaterial({ color: 0x2a2c36 });
    const bulbG = new T.SphereGeometry(6, 10, 8), bulbM = new T.MeshBasicMaterial({ color: 0xffd79a });
    const glowTexC = document.createElement('canvas'); glowTexC.width = glowTexC.height = 64;
    { const gg = glowTexC.getContext('2d'), gr = gg.createRadialGradient(32, 32, 2, 32, 32, 32); gr.addColorStop(0, 'rgba(255,215,150,0.9)'); gr.addColorStop(1, 'rgba(255,215,150,0)'); gg.fillStyle = gr; gg.fillRect(0, 0, 64, 64); }
    const glowMat = new T.SpriteMaterial({ map: new T.CanvasTexture(glowTexC), transparent: true, depthWrite: false, blending: T.AdditiveBlending });
    for (let gx = 0; gx <= 4; gx++) for (let gy = 0; gy <= 3; gy++) {
      const lx = 96 + gx * 552 + 30, lz = 95 + gy * 470 - 30;
      const pole = new T.Mesh(poleG, poleM); pole.position.set(lx, 75, lz); scene.add(pole);
      const bulb = new T.Mesh(bulbG, bulbM); bulb.position.set(lx, 152, lz); scene.add(bulb);
      const gl = new T.Sprite(glowMat); gl.scale.set(110, 110, 1); gl.position.set(lx, 152, lz); scene.add(gl);
    }
    // луна
    const moon = new T.Mesh(new T.SphereGeometry(120, 20, 14), new T.MeshBasicMaterial({ color: 0xe6dccb, fog: false }));
    moon.position.set(W / 2 + Math.cos(-0.9) * 3000, 1100, H / 2 + Math.sin(-0.9) * 3000); scene.add(moon);
    // спрайты (пул по атласам)
    const atl = {};
    const atlas = key => {
      if (atl[key]) return atl[key];
      const img = cleanAtlas(key), tx = new T.CanvasTexture(img);
      tx.magFilter = T.NearestFilter; tx.minFilter = T.NearestFilter; tx.generateMipmaps = false;
      return (atl[key] = { tx, w: img.width, h: img.height, pool: [], used: 0 });
    };
    const pools = { shot: { pool: [], used: 0 }, pick: { pool: [], used: 0 }, disc: { pool: [], used: 0 }, ring: { pool: [], used: 0 } };
    const shotG = new T.SphereGeometry(1, 8, 6), pickG = new T.OctahedronGeometry(1), discG = new T.CircleGeometry(1, 40), ringG = new T.RingGeometry(0.9, 1, 48);
    // частицы
    const MAXP = 600, pGeo = new T.BufferGeometry(), pPos = new Float32Array(MAXP * 3), pCol = new Float32Array(MAXP * 3);
    pGeo.setAttribute('position', new T.BufferAttribute(pPos, 3)); pGeo.setAttribute('color', new T.BufferAttribute(pCol, 3));
    const pts = new T.Points(pGeo, new T.PointsMaterial({ size: 5, vertexColors: true, sizeAttenuation: true, transparent: true, opacity: 0.9, depthWrite: false }));
    pts.frustumCulled = false; scene.add(pts);
    const sector = { mesh: null, key: '' }, dashRect = new T.Group();
    { const m = new T.Mesh(new T.PlaneGeometry(560, 1), new T.MeshBasicMaterial({ color: 0xd61f33, transparent: true, opacity: 0.28, depthWrite: false })); m.geometry.translate(280, 0, 0); m.rotation.x = -Math.PI / 2; dashRect.add(m); dashRect.position.y = 0.8; dashRect.visible = false; scene.add(dashRect); }
    Object.assign(GL3, { atlasCache: atl, T, R, scene, cam, cv: cv3, gtex, myL, bossL, moon, atlas, pools, shotG, pickG, discG, ringG, pts, pPos, pCol, sector, dashRect, colors: {}, gdirty: 0 });
    GL3.state = 'ready'; window.__gl3 = GL3;
  } catch (e) { console.error(e); GL3.state = 'failed'; }
}
function gl3Color(c) { let v = GL3.colors[c]; if (!v) { v = new GL3.T.Color(); try { v.setStyle(String(c).replace(/rgba\(([^,]+),([^,]+),([^,]+),[^)]+\)/, 'rgb($1,$2,$3)')); } catch (e) { v.set(0xffffff); } GL3.colors[c] = v; } return v; }
function gl3Take(poolObj, make) {
  let m = poolObj.pool[poolObj.used];
  if (!m) { m = make(); poolObj.pool.push(m); GL3.scene.add(m); }
  poolObj.used++; m.visible = true; return m;
}
/* Один спрайт в мире: ноги в (x, y), высота над землёй lift. */
function gl3Bill(anim, idx, x, y, scale, flip, alpha, flash, lift) {
  const fr = ATLAS[anim]; if (!fr) return;
  const f = fr[clamp(idx | 0, 0, fr.length - 1)];
  const key = anim[1] === '_' && TINT[anim[0]] ? anim[0] : '';
  const A = GL3.atlas(key), T = GL3.T;
  const m = gl3Take(A, () => {
    const g = new T.PlaneGeometry(1, 1); g.translate(0, 0.5, 0);
    return new T.Mesh(g, new T.MeshBasicMaterial({ map: A.tx, alphaTest: 0.5, side: T.DoubleSide }));
  });
  const uv = m.geometry.attributes.uv, u0 = f[0] / A.w, u1 = (f[0] + f[2]) / A.w, vt = 1 - f[1] / A.h, vb = 1 - (f[1] + f[3]) / A.h;
  const a = flip ? u1 : u0, b = flip ? u0 : u1;
  uv.setXY(0, a, vt); uv.setXY(1, b, vt); uv.setXY(2, a, vb); uv.setXY(3, b, vb); uv.needsUpdate = true;
  m.scale.set(f[2] * scale, f[3] * scale, 1);
  const off = (f[2] / 2 - f[4]) * scale * (flip ? -1 : 1), rx = -Math.sin(FP.yaw), rz = Math.cos(FP.yaw);
  m.position.set(x + rx * off, lift || 0, y + rz * off);
  m.quaternion.copy(GL3.cam.quaternion);
  const mat = m.material, al = alpha === undefined ? 1 : alpha;
  mat.opacity = al; mat.transparent = al < 0.99; mat.depthWrite = al >= 0.99;
  const k = 1 + (flash || 0) * 2.2; mat.color.setRGB(k, k, k);
}
function gl3Disc(x, y, r, color, opacity, ring) {
  const P0 = ring ? GL3.pools.ring : GL3.pools.disc, T = GL3.T;
  const m = gl3Take(P0, () => { const mm = new T.Mesh(ring ? GL3.ringG : GL3.discG, new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide })); mm.rotation.x = -Math.PI / 2; return mm; });
  m.position.set(x, ring ? 1.2 : 0.8, y); m.scale.set(r, r, 1);
  m.material.color.copy(gl3Color(color)); m.material.opacity = opacity;
}
function render3D() {
  const T = GL3.T, yaw = myYaw();
  FP.yaw = yaw; FP.cos = Math.cos(yaw); FP.sin = Math.sin(yaw); FP.cx = ME.x; FP.cy = ME.y;
  const cvs = GL3.cv;
  if (cvs.hidden) cvs.hidden = false;
  if (GL3.vw !== VW || GL3.vh !== VH) { GL3.vw = VW; GL3.vh = VH; GL3.R.setSize(VW, VH, false); GL3.cam.aspect = VW / VH; GL3.cam.fov = 2 * Math.atan(Math.tan(FP.fov / 2) / GL3.cam.aspect) * 180 / Math.PI; GL3.cam.updateProjectionMatrix(); }
  FP.f = (VW / 2) / Math.tan(FP.fov / 2);
  const jump = ME.jumpT > 0 ? Math.sin(clamp(1 - ME.jumpT / CFG.leapTime, 0, 1) * Math.PI) * 90 : 0;
  const sh = shakeAmt() * 0.35;
  GL3.cam.position.set(ME.x + rand(-1, 1) * sh, FP.eye + jump + rand(-1, 1) * sh, ME.y + rand(-1, 1) * sh);
  GL3.cam.lookAt(ME.x + FP.cos * 100, FP.eye + jump, ME.y + FP.sin * 100);
  GL3.cam.updateMatrixWorld();
  // ночь / красная луна
  const red = !!(boss && boss.state !== 'dying') || S.pvp;
  if (GL3.red !== red) {
    GL3.red = red;
    const c = red ? '#2a0610' : '#0a0c18';
    GL3.scene.background.set(c); GL3.scene.fog.color.set(c);
    GL3.moon.material.color.set(red ? 0xc8102e : 0xe6dccb); GL3.moon.scale.setScalar(red ? 1.8 : 1);
  }
  GL3.myL.position.set(ME.x, 120, ME.y);
  if (boss && boss.visible !== false && boss.state !== 'dying') { GL3.bossL.intensity = 1.3; GL3.bossL.position.set(boss.x, 90, boss.y); } else GL3.bossL.intensity = 0;
  if (GL3.gdirty && performance.now() - GL3.gdirty > 400) { GL3.gtex.needsUpdate = true; GL3.gdirty = 0; }
  // сбрасываем пулы
  for (const P0 of Object.values(GL3.pools)) P0.used = 0;
  for (const key of ['', 'a', 'j']) { const A = GL3.atlasCache && GL3.atlasCache[key]; if (A) A.used = 0; }
  // персонажи и всё живое
  for (const k of corpses) { const a = k.t > 3.5 ? clamp(1 - (k.t - 3.5), 0, 1) : 1; gl3Bill(CORPSE_ANIM[k.kind], Math.min(2, k.t * 7), k.x, k.y, HUMAN_SCALE, k.flip, a * 0.9, 0); }
  for (const h of humans) {
    let anim, idx; const kk = h.kind === 'g' ? 'h' : h.kind;
    if (h.frightT > 0 && h.kind === 'w') { anim = 'w_fright'; idx = (h.walk * 0.6) % 3; }
    else if (h.state === 'flee') { anim = kk + '_run'; idx = h.walk % 3; }
    else { anim = kk + '_walk'; idx = h.walk % 4; }
    gl3Bill(anim, idx, h.x, h.y, HUMAN_SCALE, fpFlip(h.a), clamp(h.op, 0, 1), h.dieT >= 0 ? 0.5 : 0);
  }
  for (const e of enemies) {
    const anim = e.type === 'ccg' ? (e.state === 'aim' || !e.moving ? 'c_ready' : 'c_walk') : (e.moving ? 'h_run' : 'h_walk');
    const idx = e.type === 'ccg' ? (e.state === 'aim' ? 1 : e.walk % 4) : (e.moving ? e.walk % 3 : 0);
    gl3Bill(anim, idx, e.x, e.y, ENEMY_SCALE * (e.elite ? 1.45 : 1), fpFlip(e.a), clamp(e.op, 0, 1), e.hurt > 0 ? 0.7 : 0);
  }
  if (boss && boss.visible !== false) {
    const b = boss, fr = bossFrame(b), ang = b.state === 'dash' || b.state === 'dashW' ? b.lockA : b.a;
    gl3Bill(fr[0], fr[1], b.x, b.y, b.D.scale, fpFlip(ang), b.state === 'dying' ? (Math.floor(b.anim * 16) % 2 ? 0.5 : 1) : 1, b.hurt > 0 ? 0.7 : 0);
  }
  for (const pl of players) if (pl !== ME && pl.visible) withPlayer(pl, () => {
    const fr = playerFrame();
    gl3Bill(fr.anim, fr.idx, P.x, P.y, C.scale * P.shrink, fpFlip(P.atkAnim > 0 ? P.atkDir : P.look), P.down ? 0.4 : 1, 0, P.jumpT > 0 ? Math.sin(clamp(1 - P.jumpT / CFG.leapTime, 0, 1) * Math.PI) * 95 : 0);
  });
  // снаряды
  const shot = (s, mine) => {
    const m = gl3Take(GL3.pools.shot, () => new T.Mesh(GL3.shotG, new T.MeshBasicMaterial({ transparent: true, opacity: 0.95 })));
    const col = s.kind === 'bullet' ? '#fff6d6' : s.kind === 'bolt' ? '#cfefff' : s.kind === 'knife' ? '#d9dde8' : s.kind === 'feather' ? '#ff8a3d' : s.kind === 'wave' ? '#e6dccb' : mine ? (s.c || '#ff4d5e') : '#ff3355';
    m.material.color.copy(gl3Color(col)); m.position.set(s.x, 34, s.y); m.scale.setScalar(s.kind === 'wave' ? 22 : s.kind === 'bolt' ? 9 : 6);
  };
  for (const s of spikes) shot(s, false);
  for (const s of pshots) shot(s, true);
  for (const u of pickups) {
    const m = gl3Take(GL3.pools.pick, () => new T.Mesh(GL3.pickG, new T.MeshLambertMaterial({ emissiveIntensity: 0.8 })));
    const c = gl3Color(BUFFS[u.type].color); m.material.color.copy(c); m.material.emissive.copy(c);
    m.visible = !(u.life < 4 && Math.floor(u.t * 8) % 2);
    m.position.set(u.x, 28 + Math.sin(u.t * 3) * 5, u.y); m.rotation.y = u.t * 1.6; m.scale.set(11, 15, 11);
  }
  // на земле: зоны, кольца, водовороты, подсказки атак босса
  for (const z of zones) { const p = clamp(1 - z.t / z.T, 0, 1), c = 'rgb(' + (z.c || '111,211,255') + ')'; gl3Disc(z.x, z.y, z.r * p, c, 0.35); gl3Disc(z.x, z.y, z.r, c, 0.25); gl3Disc(z.x, z.y, z.r, c, 0.9, true); }
  for (const r of rings) { const p = r.t / r.life, rad = r.max * (1 - Math.pow(1 - p, 3)); gl3Disc(r.x, r.y + 20, Math.max(4, rad), 'rgb(' + r.rgb + ')', (1 - p) * 0.9, true); }
  for (const pl of players) if (pl.vortex) for (let i = 0; i < 3; i++) gl3Disc(pl.vortex.x, pl.vortex.y, 50 + i * 55 + Math.sin(S.time * 6 + i) * 8, '#d61f33', 0.7, true);
  const sec = GL3.sector;
  if (boss && boss.state === 'swipeW') {
    const b = boss, sR = b.D.swipeR || 175, sA = Math.min(Math.PI, b.D.swipeArc || 1.3), key = sR + ':' + sA + ':' + b.lockA.toFixed(2);
    if (sec.key !== key) {
      if (sec.mesh) { GL3.scene.remove(sec.mesh); sec.mesh.geometry.dispose(); }
      const g = new T.CircleGeometry(sR, 36, -(b.lockA + sA), sA * 2);
      sec.mesh = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0xd61f33, transparent: true, depthWrite: false, side: T.DoubleSide }));
      sec.mesh.rotation.x = -Math.PI / 2; GL3.scene.add(sec.mesh); sec.key = key;
    }
    sec.mesh.visible = true; sec.mesh.position.set(b.x, 0.9, b.y); sec.mesh.material.opacity = 0.18 + (1 - b.t / b.T) * 0.3;
  } else if (sec.mesh) sec.mesh.visible = false;
  if (boss && boss.state === 'dashW') { const d = GL3.dashRect; d.visible = true; d.position.set(boss.x, 0.8, boss.y); d.rotation.y = -boss.lockA; d.children[0].scale.y = (boss.r + 8) * 2; } else GL3.dashRect.visible = false;
  // прячем неиспользованное
  for (const P0 of Object.values(GL3.pools)) for (let i = P0.used; i < P0.pool.length; i++) P0.pool[i].visible = false;
  for (const A of Object.values(GL3.atlasCache || {})) for (let i = A.used; i < A.pool.length; i++) A.pool[i].visible = false;
  // частицы
  const n = Math.min(particles.length, 600), pp = GL3.pPos, pc = GL3.pCol;
  for (let i = 0; i < n; i++) { const p = particles[i], c = gl3Color(p.c), k = Math.max(0, p.life / p.max); pp[i * 3] = p.x; pp[i * 3 + 1] = 40 + (1 - k) * 10; pp[i * 3 + 2] = p.y + 40; pc[i * 3] = c.r * k; pc[i * 3 + 1] = c.g * k; pc[i * 3 + 2] = c.b * k; }
  GL3.pts.geometry.setDrawRange(0, n); GL3.pts.geometry.attributes.position.needsUpdate = true; GL3.pts.geometry.attributes.color.needsUpdate = true;
  GL3.R.render(GL3.scene, GL3.cam);
  // поверх — 2D: цифры, подписи, руки, прицел, мини-карта
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, VW, VH);
  const V = GL3.v || (GL3.v = new T.Vector3());
  const proj = (x, y, z) => { V.set(x, z, y).project(GL3.cam); if (V.z > 1 || V.z < -1) return null; const dx = x - ME.x, dy = y - ME.y; if (dx * FP.cos + dy * FP.sin < 10) return null; return { x: (V.x + 1) / 2 * VW, y: (1 - V.y) / 2 * VH, d: Math.hypot(dx, dy) }; };
  ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (const e of enemies) if (e.hp < e.max) { const p = proj(e.x, e.y, 104); if (p && p.d < 900) { const w = clamp(40 * FP.f / p.d, 12, 90), hh = Math.max(2, w / 10); ctx.fillStyle = 'rgba(0,0,0,0.6)'; ctx.fillRect(p.x - w / 2, p.y, w, hh); ctx.fillStyle = e.type === 'ccg' ? '#e6dccb' : e.type === 'rghoul' ? '#b98aff' : '#ff4d5e'; ctx.fillRect(p.x - w / 2, p.y, w * Math.max(0, e.hp / e.max), hh); } }
  for (const pl of players) if (pl !== ME && pl.visible) { const p = proj(pl.x, pl.y, 125); if (p) { const lb = pl.down ? t('downHint') : pl.name; ctx.font = '700 12px Unbounded, system-ui, sans-serif'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(0,0,0,0.85)'; ctx.strokeText(lb, p.x, p.y); ctx.fillStyle = pl.down || S.pvp ? '#ff6b7a' : '#6fd3ff'; ctx.fillText(lb, p.x, p.y); } }
  for (const u of pickups) { const p = proj(u.x, u.y, 52); if (p && p.d < 500) { ctx.font = '700 11px Unbounded, system-ui, sans-serif'; ctx.fillStyle = '#fff'; ctx.globalAlpha = 0.85; ctx.fillText(t('buff_' + u.type), p.x, p.y); ctx.globalAlpha = 1; } }
  for (const x of texts) {
    const p = proj(x.x, x.y + 90, 100 + (1 - x.life) * 40); if (!p || p.d > 1100) continue;
    ctx.globalAlpha = clamp(x.life / x.max * 1.4, 0, 1);
    ctx.font = '800 ' + Math.round(clamp(x.size * FP.f / p.d * 1.4, 10, 40)) + 'px Unbounded, system-ui, sans-serif';
    ctx.strokeStyle = 'rgba(0,0,0,0.8)'; ctx.lineWidth = 4; ctx.strokeText(x.txt, p.x, p.y); ctx.fillStyle = x.color; ctx.fillText(x.txt, p.x, p.y);
  }
  ctx.globalAlpha = 1;
  drawFPWeapon();
  ctx.strokeStyle = 'rgba(236,230,218,0.75)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(VW / 2 - 9, VH / 2); ctx.lineTo(VW / 2 - 3, VH / 2); ctx.moveTo(VW / 2 + 3, VH / 2); ctx.lineTo(VW / 2 + 9, VH / 2);
  ctx.moveTo(VW / 2, VH / 2 - 9); ctx.lineTo(VW / 2, VH / 2 - 3); ctx.moveTo(VW / 2, VH / 2 + 3); ctx.lineTo(VW / 2, VH / 2 + 9); ctx.stroke();
  drawFPPointer();
  drawMinimap();
}

/* ================= HUD ================= */
const cache = {};
function setText(id, v) { if (cache[id] !== v) { cache[id] = v; $(id).textContent = v; } }
function setWidth(id, v) { const k = id + ':w'; if (cache[k] !== v) { cache[k] = v; $(id).style.width = v; } }
function updateP2Hud() {
  const pl = LOC.game && ['play', 'pause', 'eaten', 'dying'].includes(S.mode) ? localP2() : null;
  const el = $('p2Hud'); if (!el) return;
  if (!pl) { if (!el.hidden) el.hidden = true; return; }
  if (el.hidden) el.hidden = false;
  setText('p2HudName', t('p2Name') + ' · ' + t('char_' + pl.char));
  setWidth('p2HpFill', (pl.hp / pl.max * 100).toFixed(1) + '%');
  setText('p2HpLbl', pl.down ? t('downText') : t('hp') + ' ' + Math.ceil(pl.hp));
  el.classList.toggle('low', pl.hp < 35 || pl.down);
  setWidth('p2UltFill', (pl.ult * 100).toFixed(1) + '%');
  setText('p2UltLbl', pl.ult >= 1 ? t('ultReady') + ' · ' + padLabel(SET.padKeys.ult[0], LOC.padId) : t('ult') + ' ' + Math.floor(pl.ult * 100) + '%');
  $('p2UltWrap').classList.toggle('ready', pl.ult >= 1);
  setWidth('p2PowFill', (pl.pow / CFG.powMax * 100).toFixed(1) + '%');
  setText('p2PowLbl', t('pow') + ' ' + Math.floor(pl.pow) + '/' + CFG.powMax);
  setText('p2Sk', SKILL_LIST.map(k => { const cd = pl.skT[k]; return padLabel(SET.padKeys[k][0], LOC.padId) + ' ' + (cd > 0 ? Math.ceil(cd) + 's' : pl.pow >= SKILLS[k].cost ? '✓' : SKILLS[k].cost); }).join('   '));
}
function updateHUD() {
  updateP2Hud();
  if (!['play', 'pause', 'eaten', 'dying'].includes(S.mode)) return;
  const P = ME;   // HUD всегда показывает «моего» игрока
  if (S.pvp) {
    const opp = opponentOf(ME);
    const mine = ME.id === 'h' ? S.pvpH : S.pvpG, theirs = ME.id === 'h' ? S.pvpG : S.pvpH;
    setText('scoreLbl', t('pvpScore')); setText('scoreVal', mine + ':' + theirs); setText('scoreMax', '/ ' + CFG.pvpWins);
    $('bossWrap').hidden = !opp;
    if (opp) { setText('bossName', opp.name + ' · ' + t('char_' + opp.char)); setWidth('bossFill', (opp.hp / opp.max * 100).toFixed(1) + '%'); }
  } else {
    setText('scoreLbl', t('score'));
    setText('scoreVal', String(S.score));
    setText('scoreMax', S.phase === 'hunt' ? '/ ' + CFG.bossTrigger : '');
  }
  setWidth('ultFill', (P.ult * 100).toFixed(1) + '%');
  const ready = P.ult >= 1;
  $('ultWrap').classList.toggle('ready', ready);
  $('bUlt').classList.toggle('ready', ready);
  setText('ultLabel', ready ? t('ultReady') : t('ult') + ' ' + Math.floor(P.ult * 100) + '%');
  const pv = P.ult.toFixed(3);
  if (cache.ultP !== pv) { cache.ultP = pv; $('bUlt').style.setProperty('--p', pv); }
  setWidth('powFill', (P.pow / CFG.powMax * 100).toFixed(1) + '%');
  setText('powLabel', t('pow') + ' ' + Math.floor(P.pow) + '/' + CFG.powMax);
  for (const k of SKILL_LIST) {
    const cd = P.skT ? P.skT[k] : 0, ok = P.pow >= SKILLS[k].cost && cd <= 0, id = 'sk_' + k, kk = id + ':ok';
    const el = $(id), tb = $('b' + k[0].toUpperCase() + k.slice(1));
    if (cache[kk] !== ok) { cache[kk] = ok; if (el) el.classList.toggle('ready', ok); if (tb) tb.classList.toggle('ready', ok); }
    // перезарядка: на подсказке и кнопке — секунды и заполняющийся круг
    const sec = cd > 0 ? Math.ceil(cd) : 0, ks = id + ':s';
    if (cache[ks] !== sec) {
      cache[ks] = sec;
      if (el) { el.classList.toggle('cd', sec > 0); el.children[2].textContent = sec > 0 ? sec + 's' : SKILLS[k].cost; }
      if (tb) { tb.classList.toggle('cd', sec > 0); tb.dataset.cd = sec > 0 ? sec : ''; }
    }
    if (tb) { const pv = (cd / CFG.skillCd).toFixed(2), kp = id + ':p'; if (cache[kp] !== pv) { cache[kp] = pv; tb.style.setProperty('--cd', pv); } }
  }
  if (S.phase !== 'hunt') {
    $('hpWrap').hidden = false;
    setWidth('hpFill', (P.hp / P.max * 100).toFixed(1) + '%');
    setText('hpLabel', t('hp') + ' ' + Math.ceil(P.hp));
    $('hpWrap').classList.toggle('low', P.hp < 35);
  }
  if (boss && !S.pvp) { setWidth('bossFill', (boss.hp / boss.max * 100).toFixed(1) + '%'); $('bossWrap').classList.toggle('enraged', boss.enraged); }
  const wl = $('waveLabel');
  wl.hidden = S.phase !== 'survival' && !S.pvp && !S.lvl;
  if (S.pvp) setText('waveLabel', t('pvpRound', S.round));
  else if (S.lvl) { const ol = objLabel(); setText('waveLabel', (S.diff && S.diff !== 'normal' ? t('diff_' + S.diff) + ' · ' : '') + t('levelShort', chNum(S.lvl, S.fac)) + ' · ' + (S.phase === 'boss' ? t('boss_' + (S.lastBossId || lvlBoss(S.lvl))) : S.phase === 'obj' ? ol : t('wave', Math.min(S.wave, S.lvl.waves) + '/' + S.lvl.waves) + (ol ? ' · ' + ol : ''))); }
  else if (S.phase === 'survival') setText('waveLabel', t('wave', S.wave) + ' · ' + Math.ceil(S.waveT) + 's' + (S.muts && S.muts.length ? ' · ' + S.muts.map(m => MUTS[m].g).join('') : ''));
  // active buffs
  const act = Object.keys(P.buffs).filter(k => P.buffs[k] > 0);
  const key = act.join(',');
  const ul = $('buffList');
  if (cache.buffKey !== key) {
    cache.buffKey = key; ul.textContent = '';
    for (const k of act) {
      const li = document.createElement('li'); li.style.setProperty('--c', BUFFS[k].color);
      const i = document.createElement('i'), s = document.createElement('span');
      li.append(i, s); li.dataset.k = k; ul.append(li);
    }
  }
  for (const li of ul.children) li.lastChild.textContent = t('buff_' + li.dataset.k) + ' ' + Math.ceil(P.buffs[li.dataset.k]);
}

/* ================= leaderboard ================= */
function boardRow(e, place, mine) {
  const li = document.createElement('li');
  if (mine) li.className = 'mine';
  const pl = document.createElement('span'); pl.className = 'pl'; pl.textContent = place;
  const nm = document.createElement('span'); nm.className = 'nm'; nm.textContent = e.name;
  if (mine) { const y = document.createElement('em'); y.textContent = t('boardYou'); nm.append(' ', y); }
  const ch = document.createElement('span'); ch.className = 'ch'; ch.textContent = t('char_' + e.char) + (e.df && DIFFS[e.df] ? ' · ' + t('diff_' + e.df) : '') + (e.wave ? ' · ' + t('wave', e.wave) : '') + (e.with ? ' · ' + t('coopWith', e.with) : '');
  const sc = document.createElement('b'); sc.textContent = e.score;
  li.append(pl, nm, ch, sc);
  return li;
}
/* Адрес базы: можно одну ссылку или несколько — игра возьмёт первую, которая отвечает. */
const ONLINE_URLS = [].concat(window.LEADERBOARD_URL || []).map(u => String(u).trim().replace(/\/+$/, '')).filter(Boolean);
let ONLINE_URL = ONLINE_URLS[0] || '';
let onlineResolved = ONLINE_URLS.length <= 1;
async function resolveOnline() {
  if (onlineResolved) return ONLINE_URL;
  for (const u of ONLINE_URLS) {
    try { const r = await fetch(u + '/scores.json?shallow=true'); if (r.ok) { ONLINE_URL = u; onlineResolved = true; return u; } } catch (e) {}
  }
  throw new Error('no database reachable');
}
let onlineBoard = null, boardNoteKey = 'boardLocal';
const sameEntry = (a, b) => a && b && a.at === b.at && a.name === b.name && a.score === b.score;
const validEntry = e => e && typeof e.name === 'string' && e.name.length <= 16 && Number.isFinite(e.score) && e.score >= 0 && e.score < 1e6;
async function syncOnline(entry) {
  try {
    await resolveOnline();
    const clean = entry && { name: entry.name.slice(0, 16), score: Math.floor(entry.score), wave: entry.wave | 0, char: entry.char, at: entry.at };
    if (clean && entry.with) clean.with = entry.with;
    if (clean && entry.df) clean.df = entry.df;
    if (clean) {
      const w = await fetch(ONLINE_URL + '/scores.json', { method: 'POST', body: JSON.stringify(clean) });
      if (!w.ok) throw new Error('write HTTP ' + w.status);
    }
    const r = await fetch(ONLINE_URL + '/scores.json?orderBy=%22score%22&limitToLast=200');
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const data = await r.json();
    onlineBoard = Object.values(data || {}).filter(validEntry).sort((a, b) => b.score - a.score || a.at - b.at);
    if (clean && !onlineBoard.some(e => sameEntry(e, entry))) { onlineBoard.push(clean); onlineBoard.sort((a, b) => b.score - a.score || a.at - b.at); }
    if (S.mode === 'lose' && lastEntry === entry) renderBoard(entry, onlineBoard, entry ? 'boardOnline' : 'boardCheat');
  } catch (err) {
    if (S.mode === 'lose' && lastEntry === entry) renderBoard(entry, board, entry ? 'boardOffline' : 'boardCheat');
  }
}
function renderBoard(current, list, noteKey) {
  list = list || board;
  if (noteKey) boardNoteKey = noteKey;
  $('boardNote').textContent = t(boardNoteKey);
  const ol = $('boardList'); ol.textContent = '';
  const idx = current ? list.findIndex(e => e === current || sameEntry(e, current)) : -1;
  list.slice(0, 10).forEach((e, i) => ol.append(boardRow(e, i + 1, i === idx)));
  if (idx >= 10) {
    const gap = document.createElement('li'); gap.className = 'gap'; gap.textContent = t('boardPlace', idx + 1); ol.append(gap);
    ol.append(boardRow(current, idx + 1, true));
  }
}

/* ================= nickname ================= */
function showNickScreen() {
  $('nickInput').value = nick; $('nickHint').textContent = t('nickHint'); $('nickHint').classList.remove('err');
  showScreen('scrName');
  setTimeout(() => { try { $('nickInput').focus(); } catch (e) {} }, 50);
}
$('nickForm').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('nickInput').value.replace(/\s+/g, ' ').trim().slice(0, 16);
  if (v.length < 2) { $('nickHint').textContent = t('nickShort'); $('nickHint').classList.add('err'); return; }
  nick = v; store.set('ng_nick', v);
  $('changeNickBtn').textContent = nick + ' · ' + t('changeNick');
  if (device) { renderLists(); renderChars(); showScreen('scrMenu'); } else showScreen('scrDevice');
});


/* ================= аккаунт Google (Firebase Auth) =================
   Прогресс лежит в Realtime Database: /users/<uid>/progress. Без входа всё работает как раньше. */
var FB = { auth: null, user: null, saveT: 0, loading: false };
function localProgress() {
  return { nick, unlocked, beaten, seen, best, selected, levels: levelsDone, chd: chDone, ach: ACHS, prog: PROG, at: Date.now() };
}
const union = (a, b) => Array.from(new Set([].concat(a || [], b || [])));
function mergeProgress(cloud, displayName) {
  if (cloud && typeof cloud === 'object') {
    unlocked = union(unlocked, cloud.unlocked).filter(id => CHARS[id] && !CHARS[id].soon);
    beaten = union(beaten, cloud.beaten).filter(id => BOSSES[id]);
    seen = union(seen, cloud.seen);
    best = Math.max(best, cloud.best | 0);
    levelsDone = Math.max(levelsDone, Math.min(LEVELS.length, cloud.levels | 0));
    if (Array.isArray(cloud.chd)) { chDone = union(chDone, cloud.chd).filter(id => LEVELS.some(L => L.id === id)); store.set('ng_chdone', JSON.stringify(chDone)); }
    if (typeof cloud.nick === 'string' && cloud.nick.trim().length >= 2) nick = cloud.nick.trim().slice(0, 16);
    if (cloud.selected && unlocked.includes(cloud.selected)) selected = cloud.selected;
    if (cloud.prog && typeof cloud.prog === 'object' && (cloud.prog.at || 0) > (PROG.at || 0)) {   // прокачка и трофеи: берём более свежую версию целиком
      const v = cloud.prog;
      PROG = { rc: Math.max(0, v.rc | 0), c: v.c && typeof v.c === 'object' ? v.c : {}, claimed: Array.isArray(v.claimed) ? v.claimed : [], frame: v.frame || '', skin: v.skin || '', at: v.at || 0 };
      store.set('ng_prog', JSON.stringify(PROG));
    }
    if (cloud.ach && typeof cloud.ach === 'object') {
      const c = cloud.ach, cs = c.st || {};
      ACHS.got = union(ACHS.got, c.got).filter(id => ACH.some(a => a.id === id));
      for (const k of ['prey', 'kills', 'bossKills', 'qte', 'ults', 'skills', 'elites']) ACHS.st[k] = Math.max(ACHS.st[k] || 0, cs[k] | 0);
      ACHS.st.bossSet = union(ACHS.st.bossSet, cs.bossSet); ACHS.st.flags = union(ACHS.st.flags, cs.flags);
      try { localStorage.setItem('ng_ach', JSON.stringify(ACHS)); } catch (e) {}
    }
  }
  if (!unlocked.includes('kaneki')) unlocked.unshift('kaneki');
  if ((!nick || nick.length < 2) && displayName) nick = String(displayName).trim().slice(0, 16);
  try {
    localStorage.setItem('ng_unlocked', JSON.stringify(unlocked)); localStorage.setItem('ng_beaten', JSON.stringify(beaten));
    localStorage.setItem('ng_seen', JSON.stringify(seen)); localStorage.setItem('ng_best', String(best));
    localStorage.setItem('ng_char', selected); localStorage.setItem('ng_levels', String(levelsDone)); if (nick) localStorage.setItem('ng_nick', nick);
  } catch (e) {}
}
async function cloudReq(method, body) {
  const base = String(window.LEADERBOARD_URL || (window.FIREBASE_CONFIG || {}).databaseURL || '').replace(/\/+$/, '');
  if (!FB.user || !base) throw new Error('no user');
  const tok = await FB.user.getIdToken();
  const r = await fetch(base + '/users/' + FB.user.uid + '/progress.json?auth=' + encodeURIComponent(tok), body ? { method, body: JSON.stringify(body) } : { method });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}
function scheduleCloudSave() {
  if (!FB || !FB.user || FB.loading) return;
  clearTimeout(FB.saveT);
  FB.saveT = setTimeout(() => { cloudReq('PUT', localProgress()).catch(e => console.warn('cloud save', e)); }, 1200);
}
function authNote(key, n, bad) {
  const el = $('authNote'); if (!el) return;
  el.textContent = t(key, n); el.classList.toggle('err', !!bad);
}
function renderAccount() {
  const btn = $('accountBtn'), g = $('googleBtn');
  const avail = !!FB.auth;
  btn.hidden = !avail;
  if (FB.user) {
    btn.textContent = t('authAs', FB.user.displayName || FB.user.email || 'Google') + ' · ' + t('authSignOut');
    g.textContent = t('authAs', FB.user.displayName || FB.user.email || 'Google');
    g.disabled = true;
  } else {
    btn.textContent = t('authSignIn');
    g.textContent = t('authGoogle');
    g.disabled = !avail;
  }
}
function initAuth() {
  if (location.protocol === 'file:') { authNote('authFile'); $('googleBtn').disabled = true; renderAccount(); return; }
  if (!window.firebase || !window.FIREBASE_CONFIG) { authNote('authNoLib', null, true); $('googleBtn').disabled = true; renderAccount(); return; }
  try {
    if (!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
    FB.auth = firebase.auth();
    FB.auth.onAuthStateChanged(onAuthChange);
    FB.auth.getRedirectResult().catch(e => authNote('authErr', e.code || e.message, true));
  } catch (e) { authNote('authErr', e.message, true); }
  renderAccount();
}
async function signInGoogle() {
  if (!FB.auth) return;
  const prov = new firebase.auth.GoogleAuthProvider();
  prov.setCustomParameters({ prompt: 'select_account' });
  authNote('authSigning');
  try { await FB.auth.signInWithPopup(prov); }
  catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(e.code)) { FB.auth.signInWithRedirect(prov); return; }
    if (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request') { authNote('authNote'); return; }
    authNote('authErr', e.code || e.message, true);
  }
}
async function onAuthChange(user) {
  FB.user = user || null;
  renderAccount();
  if (!user) { authNote('authNote'); return; }
  FB.loading = true; authNote('authLoading');
  try {
    const cloud = await cloudReq('GET');
    mergeProgress(cloud, user.displayName);
    FB.loading = false;
    await cloudReq('PUT', localProgress());
    authNote('authSaved');
  } catch (e) {
    FB.loading = false;
    mergeProgress(null, user.displayName);
    authNote('authErr', e.message, true);
  }
  renderChars(); renderModes(); renderAccount();
  $('changeNickBtn').textContent = (nick ? nick + ' · ' : '') + t('changeNick');
  // если ждали ник — пропускаем экран ника
  if (!$('scrName').hidden && nick && nick.length >= 2) {
    $('nickInput').value = nick;
    if (device) { renderLists(); showScreen('scrMenu'); } else showScreen('scrDevice');
  }
}
$('googleBtn').addEventListener('click', signInGoogle);
$('accountBtn').addEventListener('click', () => { if (FB.user) FB.auth.signOut(); else signInGoogle(); });

/* ================= сброс прогресса ================= */
async function resetProgress() {
  unlocked = ['kaneki', 'amon']; beaten = []; seen = ['kaneki']; selected = 'kaneki'; ACHS = { got: [], st: ACH_ZERO() }; try { localStorage.setItem('ng_ach', JSON.stringify(ACHS)); } catch (e) {} best = 0; levelsDone = 0; chDone = []; store.set('ng_chdone', '[]'); modeSel = 'l1';
  board = []; lastEntry = null;
  try {
    localStorage.setItem('ng_unlocked', '["kaneki","amon"]'); localStorage.setItem('ng_beaten', '[]'); localStorage.setItem('ng_seen', '["kaneki"]');
    localStorage.setItem('ng_char', 'kaneki'); localStorage.setItem('ng_best', '0'); localStorage.setItem('ng_levels', '0');
    localStorage.setItem('ng_mode', 'l1'); localStorage.setItem('ng_board', '[]');
  } catch (e) {}
  renderChars(); renderModes();
  if (FB && FB.user) {
    try { clearTimeout(FB.saveT); await cloudReq('PUT', localProgress()); }
    catch (e) { return t('resetCloudErr', e.message); }
  }
  return t('resetDone');
}

/* ================= выбор режима ================= */
function renderModes() {
  const list = $('modeList'); if (!list) return;
  if (!modeOpen(modeSel)) modeSel = 'l1';
  list.textContent = '';
  const items = LEVELS.filter(L => levelFor(L, facOf(selected))).map(L => ({ id: 'l' + L.id, name: t('levelName', chNum(L, facOf(selected))), sub: (L.obj ? t('obj_' + L.obj.type) : L.waves + ' ' + t('wavesWord')) + ' · ' + t('boss_' + lvlBoss(L, facOf(selected))) + (L.ally ? ' · ' + t('withAlly', t('char_' + L.ally)) : '') + ((L.mods || []).map(m => ' · ' + t('mod_' + m)).join('')) + (L.forceChar ? ' · ' + t('playAs', t('char_' + L.forceChar)) : ''), done: chIsDone(L.id), lock: t('modeLocked', chNum(L, facOf(selected)) - 1) }))
    .concat([{ id: 'endless', name: t('endlessName'), sub: t('endlessSub'), done: false, lock: t('endlessLocked', STORY_BASE) }]);
  for (const it of items) {
    const open = modeOpen(it.id);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mode' + (open ? '' : ' locked') + (it.done ? ' done' : '');
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(it.id === modeSel));
    b.setAttribute('aria-disabled', String(!open));
    const nm = document.createElement('b'); nm.textContent = it.name;
    const sb = document.createElement('small'); sb.textContent = open ? it.sub : it.lock;
    b.append(nm, sb);
    if (it.done) { const d = document.createElement('span'); d.className = 'done-tag'; d.textContent = t('modeDone'); b.append(d); }
    b.addEventListener('click', () => { if (!open) return; modeSel = it.id; store.set('ng_mode', it.id); renderModes(); });
    list.append(b);
  }
}

/* ================= достижения =================
   Хранятся в ng_ach (и в аккаунте Google). В забегах с читами не засчитываются. */
const ALL_BOSSES = ['tsukiyama', 'touka', 'rize', 'juuzou', 'arima', 'kaneki', 'eyepatch', 'yamori', 'eto'];
const ACH = [
  { id: 'first', icon: '🩸', test: s => s.prey >= 1 },
  { id: 'prey100', icon: '🍖', test: s => s.prey >= 100, prog: s => [s.prey, 100] },
  { id: 'prey1000', icon: '👹', test: s => s.prey >= 1000, prog: s => [s.prey, 1000] },
  { id: 'kills100', icon: '⚔️', test: s => s.kills >= 100, prog: s => [s.kills, 100] },
  { id: 'kills1000', icon: '💀', test: s => s.kills >= 1000, prog: s => [s.kills, 1000] },
  { id: 'boss1', icon: '👑', test: s => s.bossKills >= 1 },
  { id: 'allbosses', icon: '🏆', test: s => ALL_BOSSES.every(b => s.bossSet.includes(b)), prog: s => [ALL_BOSSES.filter(b => s.bossSet.includes(b)).length, ALL_BOSSES.length] },
  { id: 'story_ghoul', icon: '🌕', test: s => s.flags.includes('story_ghoul') },
  { id: 'story_ccg', icon: '📁', test: s => s.flags.includes('story_ccg') },
  { id: 'nohit', icon: '🛡️', test: s => s.flags.includes('nohit') },
  { id: 'speed', icon: '⏱️', test: s => s.flags.includes('speed') },
  { id: 'hard', icon: '🔥', test: s => s.flags.includes('hard') },
  { id: 'nightmare', icon: '😱', test: s => s.flags.includes('nightmare') },
  { id: 'insane', icon: '🤯', test: s => s.flags.includes('insane') },
  { id: 'qte1', icon: '🎯', test: s => s.qte >= 1 },
  { id: 'qte10', icon: '⚡', test: s => s.qte >= 10, prog: s => [s.qte, 10] },
  { id: 'ults', icon: '💥', test: s => s.ults >= 25, prog: s => [s.ults, 25] },
  { id: 'skills', icon: '🌀', test: s => s.skills >= 100, prog: s => [s.skills, 100] },
  { id: 'elites', icon: '⭐', test: s => s.elites >= 10, prog: s => [s.elites, 10] },
  { id: 'courier', icon: '📦', test: s => s.flags.includes('courier') },
  { id: 'coop', icon: '🤝', test: s => s.flags.includes('coop') },
  { id: 'pvp', icon: '🥊', test: s => s.flags.includes('pvp') },
  { id: 'wave10', icon: '🌊', test: s => s.flags.includes('wave10') },
  { id: 'score500', icon: '💯', test: s => s.flags.includes('score500') },
  { id: 'fp', icon: '👁️', test: s => s.flags.includes('fp') },
  { id: 'lvl5', icon: '🧬', test: () => ROSTER.some(id => charLv(id) >= 5) },
  { id: 'lvl10', icon: '💠', test: () => ROSTER.some(id => charLv(id) >= PROG_MAX) },
  { id: 'rankS', icon: '🏅', test: () => ROSTER.some(id => charTr(id) >= RANK_AT[3]) },
  { id: 'road1000', icon: '🛣️', test: () => totalTr() >= 1000, prog: () => [Math.min(1000, totalTr()), 1000] },
  { id: 'allchars', icon: '🎭', test: () => ROSTER.every(id => unlocked.includes(id)), prog: () => [ROSTER.filter(id => unlocked.includes(id)).length, ROSTER.length] }
];
const ACH_ZERO = () => ({ prey: 0, kills: 0, bossKills: 0, qte: 0, ults: 0, skills: 0, elites: 0, bossSet: [], flags: [] });
let ACHS = (() => { const v = readJSON('ng_ach', null); const z = { got: [], st: ACH_ZERO() }; if (v && typeof v === 'object') { z.got = Array.isArray(v.got) ? v.got : []; Object.assign(z.st, v.st || {}); } return z; })();
let achSaveT = 0;
function achSave() { clearTimeout(achSaveT); achSaveT = setTimeout(() => store.set('ng_ach', JSON.stringify(ACHS)), 600); }
const achOn = () => !S.cheated;
function achBump(k, n) { if (!achOn()) return; ACHS.st[k] = (ACHS.st[k] || 0) + (n || 1); achCheck(); achSave(); }
function achFlag(f) { if (!achOn() || ACHS.st.flags.includes(f)) return; ACHS.st.flags.push(f); achCheck(); achSave(); }
function achBoss(id) { if (!achOn()) return; ACHS.st.bossKills++; if (!ACHS.st.bossSet.includes(id)) ACHS.st.bossSet.push(id); achCheck(); achSave(); }
const achToastQ = [];
function achCheck() {
  for (const a of ACH) if (!ACHS.got.includes(a.id)) { let ok = false; try { ok = a.test(ACHS.st); } catch (e) {} if (ok) { ACHS.got.push(a.id); achToastQ.push(a); achSave(); } }
  achToastNext();
}
function achToastNext() {
  const el = $('achToast'); if (!el || el.classList.contains('show') || !achToastQ.length) return;
  const a = achToastQ.shift();
  $('achToastIcon').textContent = a.icon; $('achToastName').textContent = t('ach_' + a.id);
  el.classList.add('show');
  setTimeout(() => { el.classList.remove('show'); setTimeout(achToastNext, 450); }, 3200);
}
function renderAch() {
  const list = $('achList'); if (!list) return;
  achCheck();
  list.textContent = '';
  $('achCount').textContent = ACHS.got.length + ' / ' + ACH.length;
  for (const a of ACH) {
    const got = ACHS.got.includes(a.id), li = document.createElement('li');
    li.className = 'ach' + (got ? ' got' : '');
    const ic = document.createElement('span'); ic.className = 'ic'; ic.textContent = got ? a.icon : '🔒';
    const tx = document.createElement('div');
    const nm = document.createElement('b'); nm.textContent = t('ach_' + a.id);
    const ds = document.createElement('small'); ds.textContent = t('achD_' + a.id);
    tx.append(nm, ds);
    if (a.prog && !got) { const [v, m] = a.prog(ACHS.st); const bar = document.createElement('i'); bar.className = 'pg'; bar.style.setProperty('--p', Math.min(1, v / m)); const nn = document.createElement('em'); nn.textContent = Math.min(v, m) + ' / ' + m; tx.append(bar, nn); }
    li.append(ic, tx); list.append(li);
  }
}
/* Итоги главы → флаги достижений. */
function achChapter(L, fac, timeS, coop) {
  if (fac === 'ghoul' && L.id === STORY_BASE) achFlag('story_ghoul');
  if (fac === 'ccg' && L.id === lastLevelFor('ccg')) achFlag('story_ccg');
  if (fac === 'ghoul' && L.id === lastLevelFor('ghoul')) achFlag('story_ghoul');
  if (['hard', 'nightmare', 'insane'].includes(S.diff)) achFlag('hard');
  if (['nightmare', 'insane'].includes(S.diff)) achFlag('nightmare');
  if (S.diff === 'insane') achFlag('insane');
  if (timeS < 240) achFlag('speed');
  if (coop) achFlag('coop');
}

/* ================= QTE =================
   'seq' — успеть нажать стрелки по порядку, 'mash' — быстро жать, пока не заполнится полоска. */
let QTE = null;
const QDIRS = ['up', 'right', 'down', 'left'], QICON = { up: '↑', right: '→', down: '↓', left: '←' };
const QP = { easy: { n: 3, step: 1.9, mash: 9 }, normal: { n: 4, step: 1.45, mash: 13 }, hard: { n: 4, step: 1.15, mash: 16 }, nightmare: { n: 5, step: 1.0, mash: 19 }, insane: { n: 6, step: 0.82, mash: 22 } };
function qteStart(type, text, done) {
  const q = QP[S.diff || diffSel] || QP.normal, now = performance.now();
  const ph = device === 'phone', mashT = ph ? 2800 : 2400;
  QTE = { type, text, done, steps: Array.from({ length: q.n }, () => pick(QDIRS)), i: 0, step: q.step * 1000 * (ph ? 1.15 : 1), need: Math.round(q.mash * (ph ? 0.85 : 1)), got: 0, t0: now, mashT, until: now + (type === 'mash' ? mashT : q.step * 1000 * (ph ? 1.15 : 1)) };
  const el = $('qte'); el.hidden = false; el.className = 'qte ' + type;
  $('qteText').textContent = text;
  $('qteHint').textContent = t(type === 'mash' ? (device === 'phone' ? 'qteMashPhone' : 'qteMashPc') : (device === 'phone' ? 'qteSeqPhone' : 'qteSeqPc'));
  qteDraw();
}
function qteDraw() {
  if (!QTE) return;
  const keys = $('qteKeys'); keys.textContent = '';
  if (QTE.type === 'seq') QTE.steps.forEach((d, i) => { const k = document.createElement('span'); k.textContent = QICON[d]; k.className = i < QTE.i ? 'ok' : i === QTE.i ? 'now' : ''; keys.append(k); });
  else { const k = document.createElement('span'); k.className = 'now mash'; k.textContent = device === 'phone' ? '👆' : t('qteSpace'); keys.append(k); }
  $('qteFill').style.width = (QTE.type === 'mash' ? Math.min(1, QTE.got / QTE.need) : QTE.i / QTE.steps.length) * 100 + '%';
}
function qteInput(k) {
  if (!QTE) return;
  if (QTE.type === 'mash') { if (k !== 'mash' && !QDIRS.includes(k)) return; QTE.got++; if (QTE.got >= QTE.need) return qteEnd(true); qteDraw(); return; }
  if (!QDIRS.includes(k)) return;
  if (k === QTE.steps[QTE.i]) { QTE.i++; if (QTE.i >= QTE.steps.length) return qteEnd(true); QTE.until = performance.now() + QTE.step; qteDraw(); }
  else qteEnd(false);
}
function qteUpdate(now) {
  if (!QTE) return;
  const left = clamp((QTE.until - now) / (QTE.type === 'mash' ? QTE.mashT : QTE.step), 0, 1);
  $('qteTimer').style.width = left * 100 + '%';
  if (now >= QTE.until) qteEnd(false);
}
function qteEnd(win) {
  if (!QTE) return;
  const f = QTE.done; QTE = null;
  $('qte').hidden = true;
  if (f) f(win);
}
/* Схватка с боссом: на 60% и 25% здоровья в главах сюжета. */
function bossQTE(b) {
  if (QTE || !ME || ME.down || S.mode !== 'play' || NET.role === 'guest') return;
  const type = Math.random() < 0.65 ? 'seq' : 'mash';
  banner(t('qteBoss'), '', 1.2, true);
  ME.inv = 99;
  qteStart(type, t(type === 'mash' ? 'qteBossMash' : 'qteBossSeq', t('boss_' + b.id)), win => {
    ME.inv = 0.8;
    if (!boss || boss !== b) return;
    if (win) {
      achBump('qte');
      b.state = 'stun'; b.t = 2.4; b.T = 2.4;
      withPlayer(ME, () => damageBoss(Math.round(b.max * 0.1)));
      addRing(b.x, b.y - 30, 220, '255,209,102', 0.6); burst(b.x, b.y - 50, 50, ['#ffd166', '#ffffff', '#d61f33'], 480, 2, 5, 0.4, 1); S.shake = 20;
      banner(t('qteWin'), t('qteWinSub'), 1.8, true);
    } else {
      ME.inv = 0; withPlayer(ME, () => hurtPlayer(18, b.x, b.y));
      banner(t('qteFail'), '', 1.6, true);
    }
  });
}
let storyQte = null;   // итог QTE во вступлении главы: true — бонус, false — штраф

/* ================= сложность ================= */
function renderDiffs() {
  const list = $('diffList'); if (!list) return;
  list.textContent = '';
  for (const id of DIFF_LIST) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'diff'; b.style.setProperty('--c', DIFFS[id].color);
    b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(id === diffSel));
    const nm = document.createElement('b'); nm.textContent = t('diff_' + id);
    const sm = document.createElement('small'); sm.textContent = t('diffSub_' + id);
    b.append(nm, sm);
    b.addEventListener('click', () => { diffSel = id; try { localStorage.setItem('ng_diff', id); } catch (e) {} renderDiffs(); });
    list.append(b);
  }
  $('diffInfo').textContent = t('diffInfo_' + diffSel);
}

/* ================= сюжет ================= */
/* Кто реально придёт боссом (если ты сам играешь за босса главы — придёт другой). */
function chapterBoss(L, charId) {
  const id = lvlBoss(L, facOf(charId));
  return id === charId ? (id === 'kaneki' ? 'tsukiyama' : 'kaneki') : id;
}
function storyChapter(levelId, fac) {
  const ST = window.STORY && (window.STORY[lang] || window.STORY.ru);
  const n = chNum(levelId, fac);
  return ST && ST[fac] && ST[fac].chapters[n - 1] ? { book: ST[fac].name, ch: ST[fac].chapters[n - 1], sub: ST.sub } : null;
}
function fillStory(el, lines, charId, levelId, fac) {
  el.textContent = '';
  const L = LEVELS[levelId - 1], planned = lvlBoss(L, fac), real = chapterBoss(L, charId);
  for (const [who, text] of lines) {
    const p = document.createElement('p');
    let speaker = who;
    if (who === planned && real !== planned) speaker = real;   // реплики босса говорит тот, кто пришёл вместо него
    if (!who) p.className = 'nar';
    else {
      if (who === 'me') p.className = 'me';
      const b = document.createElement('b');
      b.textContent = who === 'me' ? t('char_' + charId) : (t('boss_' + speaker) || t('char_' + speaker));
      p.append(b);
    }
    p.append(text);
    el.append(p);
  }
}
let storyThen = null;
/* Карточка главы (название + короткое описание), потом заставка. o: { fac, me, partner, host, coop } */
function showStory(levelId, o, then) {
  const s = storyChapter(levelId, o.fac);
  if (!s) { then(); return; }
  storyThen = () => {
    const L = LEVELS[levelId - 1], planned = lvlBoss(L, o.fac), real = chapterBoss(L, o.host);
    const lines = s.ch.intro.slice();
    if (real !== planned) lines.push(['', s.sub.replace('{n}', t('char_' + o.host))]);
    playCut({ lines, scene: s.ch.scene, fac: o.fac, lv: levelId, part: 'intro', me: o.me, partner: o.partner, planned, real }, then);
  };
  $('storyEyebrow').textContent = s.book + ' · ' + t('chapterN', chNum(levelId, o.fac));
  $('storyTitle').textContent = s.ch.title;
  $('storyDesc').textContent = s.ch.desc || '';
  $('storyBackBtn').hidden = !!o.coop;
  setMode('menu'); showScreen('scrStory');
}
function playOutro(levelId, fac, then) {
  const s = storyChapter(levelId, fac);
  if (!s || !s.ch.outro) { then(); return; }
  const L = LEVELS[levelId - 1], host = players[0] ? players[0].char : selected;
  const partner = players.find(p => p !== ME);
  playCut({ lines: s.ch.outro.slice(), branches: s.ch.choiceA ? { a: s.ch.choiceA, b: s.ch.choiceB } : null, scene: s.ch.scene, fac, lv: levelId, part: 'end', me: ME ? ME.char : selected, partner: partner ? partner.char : null,
    planned: L.boss2 || lvlBoss(L, fac), real: L.boss2 ? boss2For(L, host) : chapterBoss(L, host), bossDown: true }, then);
}
/* Начать игру из меню: перед главой сюжета в одиночной игре — карточка главы и заставка. */
function startFromMenu() {
  const lv = modeSel !== 'endless' ? +modeSel.slice(1) : 0;
  const fc = lv && LEVELS[lv - 1].forceChar || selected;
  if (lv && !NET.role) showStory(lv, { fac: facOf(selected), me: fc, partner: LOC.on ? LOC.char : null, host: fc }, () => newGame());
  else newGame();
}

/* ================= заставки (визуальная новелла) =================
   Свои картинки: положи в assets/story/ файлы <фракция>-<глава>.jpg (фон главы),
   <фракция>-<глава>-<номер реплики>.jpg (картинка к реплике вступления), <фракция>-<глава>-end-<номер>.jpg (концовка).
   Фракция — ghoul или ccg. Если картинки нет, рисуется сцена из спрайтов. */
const PORTRAIT = { yamori: ['y_ready', 0], juuzou_new: ['j_idle', 0], arima_new: ['a_idle', 0], ayato: ['b_idle', 0], nishiki: ['n_idle', 0], haise: ['q_idle', 0], mado: ['d_idle', 0], shinohara: ['p_idle', 0], eto: ['e_idle', 0], kaneki: ['k_deploy', 4], eyepatch: ['k_deploy', 5], tsukiyama: ['g_pose', 0], touka: ['t_ready', 0], rize: ['r_idle', 0], amon: ['c_ready', 0], juuzou: ['j_ready', 0], arima: ['a_ready', 0] };
const IMGC = {};
function storyImg(name) {
  if (IMGC[name] !== undefined) return IMGC[name] && IMGC[name].ok ? IMGC[name] : null;
  const img = new Image(); IMGC[name] = img;
  let tried = 0;
  const exts = ['jpg', 'png', 'webp'];
  img.onload = () => { img.ok = true; };
  img.onerror = () => { tried++; if (tried < exts.length) img.src = 'assets/story/' + name + '.' + exts[tried]; else IMGC[name] = null; };
  img.src = 'assets/story/' + name + '.jpg';
  return null;
}
let CUT = null;
const cutCv = $('cutCv'), cutG = cutCv.getContext('2d');
function playCut(o, done) {
  CUT = Object.assign({ i: -1, shown: 0, lineT: 0, t0: performance.now(), bossIn: -1, done, waiting: false }, o);
  const base = o.fac + '-' + chNum(o.lv, o.fac) + (o.part === 'mid' ? '-mid' : '');
  storyImg(base);
  o.lines.forEach((_, i) => storyImg(base + '-' + (o.part === 'end' ? 'end-' : '') + (i + 1)));
  $('cutWait').hidden = true; $('cutBox').hidden = false; $('cutSkip').hidden = false;
  showScreen(null); $('scrCut').hidden = false;
  cutNext();
}
function cutLine() { return CUT && CUT.lines[CUT.i]; }
function cutNext() {
  if (!CUT) return;
  const L = cutLine();
  if (L && CUT.shown < L[1].length) { CUT.shown = L[1].length; cutRenderText(); return; }   // сначала дописываем фразу
  CUT.i++;
  if (CUT.i >= CUT.lines.length) { cutFinish(); return; }
  CUT.shown = 0; CUT.lineT = performance.now();
  const who = CUT.lines[CUT.i][0];
  if (who === 'qte') {
    const L = CUT.lines[CUT.i];
    CUT.shown = L[1].length; cutRenderText();
    if ((CUT.part !== 'intro' && CUT.part !== 'mid') || NET.role === 'guest') { CUT.lines[CUT.i] = ['', L[1]]; cutRenderText(); return; }
    CUT.inQte = true; $('cutBox').hidden = true;
    qteStart(L[2] || 'seq', L[1], win => {
      if (!CUT) return;
      CUT.inQte = false; $('cutBox').hidden = false;
      if (win !== null) storyQte = !!win;
      if (win) achBump('qte');
      CUT.lines[CUT.i] = ['', t(win ? 'qteCutWin' : win === null ? 'qteCutSkip' : 'qteCutFail')];
      CUT.shown = 0; CUT.lineT = performance.now(); cutRenderText();
    });
    return;
  }
  if (who === 'choice') {   // выбор в сюжете: ['choice', вопрос, вариант A, вариант B]
    const L = CUT.lines[CUT.i];
    if (NET.role === 'guest' || !CUT.branches) { CUT.lines[CUT.i] = ['', L[1]]; cutRenderText(); return; }
    CUT.shown = L[1].length; cutRenderText();
    CUT.inQte = true; CUT.choiceF = 0;
    const box = $('cutChoice'); box.hidden = false;
    $('cutChA').textContent = L[2]; $('cutChB').textContent = L[3];
    cutChoiceFocus();
    return;
  }
  if (who && who !== 'me' && CUT.bossIn < 0) CUT.bossIn = performance.now();
  cutRenderText();
}
function cutChoiceFocus() { $('cutChA').classList.toggle('on', CUT.choiceF === 0); $('cutChB').classList.toggle('on', CUT.choiceF === 1); }
function cutChoose(k) {
  if (!CUT || $('cutChoice').hidden) return;
  $('cutChoice').hidden = true; CUT.inQte = false;
  S.choice = k ? 'b' : 'a';
  const L = CUT.lines[CUT.i];
  CUT.lines[CUT.i] = ['me', L[k ? 3 : 2]];
  CUT.lines.splice(CUT.i + 1, 0, ...((k ? CUT.branches.b : CUT.branches.a) || []));
  CUT.shown = 0; CUT.lineT = performance.now(); cutRenderText();
}
function cutSpeaker(who) {
  if (!who) return '';
  if (who === 'me') return CUT.me;
  return who === CUT.planned ? CUT.real : who;
}
function cutRenderText() {
  const [who0, text] = cutLine(), who = who0 === 'qte' ? '' : who0;
  const sp = cutSpeaker(who), wEl = $('cutWho');
  wEl.textContent = sp ? (t('boss_' + sp) || t('char_' + sp)) : '';
  wEl.className = who === 'me' ? 'me' : '';
  $('cutBox').classList.toggle('nar', !who);
  $('cutText').textContent = text.slice(0, Math.floor(CUT.shown));
}
function cutFinish() {
  if (!CUT || CUT.waiting) return;
  const f = CUT.done;
  CUT.waiting = true;
  $('cutBox').hidden = true; $('cutSkip').hidden = true;
  if (f) f();
}
function cutWaitFriend() { if (CUT) $('cutWait').hidden = false; }
function closeCut() { CUT = null; $('scrCut').hidden = true; }
function updateCut(now) {
  if (!CUT) return;
  const L = cutLine();
  if (L && CUT.shown < L[1].length && !CUT.waiting) { CUT.shown = Math.min(L[1].length, (now - CUT.lineT) / 1000 * 48); cutRenderText(); }
  drawCut(now);
}
/* -------- сцены -------- */
function srand(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function drawCity(g, w, h, gy, col, lit, seed) {
  let x = -20, i = 0;
  while (x < w + 20) {
    const bw = 60 + srand(seed + i) * 120, bh = h * (0.22 + srand(seed + i + 50) * 0.38);
    g.fillStyle = col; g.fillRect(x, gy - bh, bw, bh);
    if (lit) for (let wy = gy - bh + 14; wy < gy - 20; wy += 22) for (let wx = x + 10; wx < x + bw - 14; wx += 18) {
      if (srand(wx * 0.37 + wy * 1.7 + seed) < 0.28) { g.fillStyle = srand(wx + wy) < 0.5 ? 'rgba(255,214,140,0.55)' : 'rgba(170,200,255,0.35)'; g.fillRect(wx, wy, 8, 11); }
    }
    x += bw + 4; i++;
  }
}
function drawScene(g, w, h, scene, tt) {
  const gy = h * 0.78;
  if (scene === 'redmoon') {
    const sk = g.createLinearGradient(0, 0, 0, gy); sk.addColorStop(0, '#12020a'); sk.addColorStop(1, '#4a0a14');
    g.fillStyle = sk; g.fillRect(0, 0, w, h);
    const mx = w * 0.5, my = h * 0.3, mr = h * 0.17;
    const gl = g.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 2.6); gl.addColorStop(0, 'rgba(214,31,51,0.55)'); gl.addColorStop(1, 'rgba(214,31,51,0)');
    g.fillStyle = gl; g.fillRect(0, 0, w, h);
    g.fillStyle = '#c8102e'; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
    g.fillStyle = 'rgba(120,0,20,0.35)'; g.beginPath(); g.arc(mx - mr * 0.3, my - mr * 0.2, mr * 0.25, 0, TAU); g.arc(mx + mr * 0.35, my + mr * 0.25, mr * 0.18, 0, TAU); g.fill();
    drawCity(g, w, h, gy, '#07030a', false, 3);
    g.fillStyle = '#090306'; g.fillRect(0, gy, w, h - gy);
    for (let i = 0; i < 4; i++) { g.fillStyle = 'rgba(214,31,51,' + (0.05 + 0.03 * Math.sin(tt * 0.6 + i)) + ')'; g.fillRect(0, gy - 30 - i * 26, w, 50); }
  } else if (scene === 'cafe') {
    const wl = g.createLinearGradient(0, 0, 0, h); wl.addColorStop(0, '#2b1b12'); wl.addColorStop(1, '#120a06');
    g.fillStyle = wl; g.fillRect(0, 0, w, h);
    const wx = w * 0.34, wy = h * 0.12, ww = w * 0.32, wh = h * 0.42;
    g.fillStyle = '#0b1424'; g.fillRect(wx, wy, ww, wh);
    g.save(); g.beginPath(); g.rect(wx, wy, ww, wh); g.clip(); g.translate(wx, wy); drawCity(g, ww, wh, wh + 4, '#060a12', true, 11); g.restore();
    g.strokeStyle = 'rgba(150,200,255,0.25)'; g.lineWidth = 1;
    for (let i = 0; i < 40; i++) { const rx = wx + srand(i) * ww, ry = wy + ((srand(i + 9) * wh + tt * 260) % wh); g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx - 3, ry + 12); g.stroke(); }
    g.strokeStyle = '#3a2416'; g.lineWidth = 8; g.strokeRect(wx, wy, ww, wh); g.beginPath(); g.moveTo(wx + ww / 2, wy); g.lineTo(wx + ww / 2, wy + wh); g.stroke();
    for (let i = 0; i < 3; i++) {
      const lx = w * (0.2 + i * 0.3), ly = h * 0.08;
      const lg = g.createRadialGradient(lx, ly + 20, 4, lx, ly + 20, h * 0.35); lg.addColorStop(0, 'rgba(255,190,110,0.45)'); lg.addColorStop(1, 'rgba(255,190,110,0)');
      g.fillStyle = lg; g.fillRect(lx - h * 0.35, 0, h * 0.7, h * 0.7);
      g.fillStyle = '#ffcf8a'; g.beginPath(); g.arc(lx, ly + 20, 7, 0, TAU); g.fill();
      g.strokeStyle = '#1a100a'; g.lineWidth = 2; g.beginPath(); g.moveTo(lx, 0); g.lineTo(lx, ly + 14); g.stroke();
    }
    g.fillStyle = '#3a2216'; g.fillRect(0, gy, w, h - gy); g.fillStyle = '#5a3a24'; g.fillRect(0, gy, w, 8);
  } else if (scene === 'restaurant') {
    const wl = g.createLinearGradient(0, 0, 0, h); wl.addColorStop(0, '#1c0f26'); wl.addColorStop(1, '#0a0510');
    g.fillStyle = wl; g.fillRect(0, 0, w, h);
    for (const side of [0, 1]) { const cx = side ? w - w * 0.14 : 0; const cg = g.createLinearGradient(cx, 0, cx + w * 0.14, 0); cg.addColorStop(0, '#5a0a18'); cg.addColorStop(1, '#2a0410'); g.fillStyle = cg; g.fillRect(cx, 0, w * 0.14, gy); }
    const lx = w / 2, ly = h * 0.12;
    const lg = g.createRadialGradient(lx, ly, 6, lx, ly, h * 0.5); lg.addColorStop(0, 'rgba(255,220,150,0.4)'); lg.addColorStop(1, 'rgba(255,220,150,0)');
    g.fillStyle = lg; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d9b46a'; g.lineWidth = 2; g.beginPath(); g.ellipse(lx, ly, 60, 14, 0, 0, TAU); g.stroke();
    for (let i = 0; i < 7; i++) { g.fillStyle = '#ffe3a0'; g.beginPath(); g.arc(lx - 54 + i * 18, ly + 2, 3, 0, TAU); g.fill(); }
    g.fillStyle = '#e9e2d6'; g.fillRect(w * 0.2, gy - 26, w * 0.6, 26); g.fillStyle = '#c8102e'; g.fillRect(w * 0.45, gy - 26, w * 0.1, 26);
    for (let i = 0; i < 5; i++) { const cx = w * (0.25 + i * 0.125); g.fillStyle = '#f2e6c8'; g.fillRect(cx - 3, gy - 46, 6, 20); g.fillStyle = 'rgba(255,190,90,' + (0.7 + 0.3 * Math.sin(tt * 9 + i)) + ')'; g.beginPath(); g.ellipse(cx, gy - 52, 4, 7, 0, 0, TAU); g.fill(); }
    g.fillStyle = '#0d0612'; g.fillRect(0, gy, w, h - gy);
  } else {
    const sk = g.createLinearGradient(0, 0, 0, gy); sk.addColorStop(0, '#05070f'); sk.addColorStop(1, '#1a1630');
    g.fillStyle = sk; g.fillRect(0, 0, w, h);
    const mx = w * 0.8, my = h * 0.18, mr = h * 0.06;
    const gl = g.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 4); gl.addColorStop(0, 'rgba(230,220,203,0.35)'); gl.addColorStop(1, 'rgba(230,220,203,0)');
    g.fillStyle = gl; g.fillRect(0, 0, w, h);
    g.fillStyle = '#e6dccb'; g.beginPath(); g.arc(mx, my, mr, 0, TAU); g.fill();
    drawCity(g, w, h, gy, '#0c0e18', true, 1);
    g.fillStyle = '#0a0b11'; g.fillRect(0, gy, w, h - gy);
    for (let i = 0; i < 3; i++) { const lx = w * (0.15 + i * 0.35); const lg = g.createRadialGradient(lx, gy, 4, lx, gy, h * 0.3); lg.addColorStop(0, 'rgba(255,200,120,0.22)'); lg.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = lg; g.fillRect(lx - h * 0.3, gy - h * 0.3, h * 0.6, h * 0.6); }
    g.strokeStyle = 'rgba(160,190,255,0.18)'; g.lineWidth = 1;
    for (let i = 0; i < 70; i++) { const rx = srand(i) * w, ry = (srand(i + 7) * h + tt * 520) % h; g.beginPath(); g.moveTo(rx, ry); g.lineTo(rx - 4, ry + 16); g.stroke(); }
  }
}
function drawCutChar(g, id, x, gy, hgt, flip, active, aura) {
  const pr = (id === 'juuzou' && JZ.ready ? PORTRAIT.juuzou_new : id === 'arima' && AR.ready ? PORTRAIT.arima_new : PORTRAIT[id]) || PORTRAIT.kaneki, fr = ATLAS[pr[0]];
  if (!fr || !atlasReady) return;
  const f = fr[clamp(pr[1] | 0, 0, fr.length - 1)], sc = hgt / f[3] * (active ? 1.04 : 1);
  g.fillStyle = 'rgba(0,0,0,0.45)'; g.beginPath(); g.ellipse(x, gy, hgt * 0.22, hgt * 0.05, 0, 0, TAU); g.fill();
  if (aura) { const ag = g.createRadialGradient(x, gy - hgt * 0.5, 10, x, gy - hgt * 0.5, hgt * 0.7); ag.addColorStop(0, 'rgba(214,31,51,0.35)'); ag.addColorStop(1, 'rgba(214,31,51,0)'); g.fillStyle = ag; g.fillRect(x - hgt, gy - hgt * 1.3, hgt * 2, hgt * 1.5); }
  const bob = active ? Math.sin(performance.now() / 260) * hgt * 0.01 : 0;
  // в заставке спрайты крупные — берём копию атласа без полупрозрачного ореола
  const src = cleanAtlas(pr[0][1] === '_' && TINT[pr[0][0]] ? pr[0][0] : '');
  g.save(); g.translate(Math.round(x), Math.round(gy + bob)); if (flip) g.scale(-1, 1);
  g.globalAlpha = active ? 1 : 0.5;
  g.drawImage(src, f[0], f[1], f[2], f[3], -f[4] * sc, -f[3] * sc, f[2] * sc, f[3] * sc);
  g.restore();
}
const CLEAN = {};
function cleanAtlas(key) {
  if (CLEAN[key]) return CLEAN[key];
  const img = key ? TINT[key] : atlasImg;
  try {
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const cg = c.getContext('2d'); cg.drawImage(img, 0, 0);
    const d = cg.getImageData(0, 0, c.width, c.height), px = d.data;
    const W2 = c.width, H2 = c.height, n = W2 * H2;
    // остатки тёмно-серого фона JPG, связанные с прозрачной областью, — убираем заливкой
    const isBg = j => { const r = px[j * 4], gg = px[j * 4 + 1], b = px[j * 4 + 2]; return r < 62 && gg < 66 && b < 78 && b - r > 2 && b - r < 30 && Math.abs(gg - r) < 12 && r > 14; };
    const seen = new Uint8Array(n), q = new Int32Array(n); let qh = 0, qt = 0;
    for (let j = 0; j < n; j++) if (px[j * 4 + 3] < 150) { px[j * 4 + 3] = 0; seen[j] = 1; q[qt++] = j; }
    while (qh < qt) {
      const j = q[qh++], x = j % W2, y = (j / W2) | 0;
      const nb = [x > 0 ? j - 1 : -1, x < W2 - 1 ? j + 1 : -1, y > 0 ? j - W2 : -1, y < H2 - 1 ? j + W2 : -1];
      for (const k of nb) if (k >= 0 && !seen[k] && isBg(k)) { seen[k] = 1; px[k * 4 + 3] = 0; q[qt++] = k; }
    }
    for (let i = 3; i < px.length; i += 4) if (px[i] >= 150) px[i] = 255;
    cg.putImageData(d, 0, 0);
    CLEAN[key] = c;
  } catch (e) { CLEAN[key] = img; }
  return CLEAN[key];
}
function drawCut(now) {
  const dpr = Math.min(2, window.devicePixelRatio || 1), w = window.innerWidth, h = window.innerHeight;
  if (cutCv.width !== Math.round(w * dpr) || cutCv.height !== Math.round(h * dpr)) { cutCv.width = Math.round(w * dpr); cutCv.height = Math.round(h * dpr); }
  const g = cutG; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.imageSmoothingEnabled = true;
  const tt = (now - CUT.t0) / 1000, base = CUT.fac + '-' + CUT.lv;
  const lineImg = CUT.i >= 0 ? storyImg(base + '-' + (CUT.part === 'end' ? 'end-' : '') + (CUT.i + 1)) : null;
  const bg = lineImg || storyImg(base);
  if (bg) {
    const k = Math.max(w / bg.naturalWidth, h / bg.naturalHeight), iw = bg.naturalWidth * k, ih = bg.naturalHeight * k;
    g.drawImage(bg, (w - iw) / 2, (h - ih) / 2, iw, ih);
    const sh = g.createLinearGradient(0, h * 0.45, 0, h); sh.addColorStop(0, 'rgba(5,6,10,0)'); sh.addColorStop(1, 'rgba(5,6,10,0.85)');
    g.fillStyle = sh; g.fillRect(0, 0, w, h);
  } else drawScene(g, w, h, CUT.scene, tt);
  if (!lineImg) {
    g.imageSmoothingEnabled = false;
    const boxH = $('cutBox').offsetHeight || 0, gy = Math.min(h * 0.8, h - boxH - 20);
    const hgt = Math.min(gy * 0.68, w * 0.42), L = cutLine(), who = L ? L[0] : '';
    const bossShown = CUT.bossDown || CUT.bossIn > 0;
    const duo = !!CUT.partner, hh = duo ? hgt * 0.85 : hgt;
    if (duo) drawCutChar(g, CUT.partner, w * 0.11, gy - h * 0.025, hh * 0.92, false, false, false);
    drawCutChar(g, CUT.me, w * (duo ? 0.32 : 0.26), gy, hh, false, who === 'me', false);
    if (bossShown) {
      const k = CUT.bossDown ? 1 : clamp((now - CUT.bossIn) / 450, 0, 1), e = 1 - Math.pow(1 - k, 3);
      const bx = w * (0.74 + (1 - e) * 0.35);
      drawCutChar(g, CUT.real, bx, gy, hgt * (CUT.real === 'eyepatch' ? 1.08 : 1), true, who && who !== 'me', CUT.real === 'eyepatch');
    }
  }
  const vg = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.75);
  vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(0,0,0,0.6)');
  g.fillStyle = vg; g.fillRect(0, 0, w, h);
}

/* ================= character select ================= */
let facView = null;   // какая вкладка фракции открыта в меню
function renderChars() {
  const list = $('charList'); if (!list) return;
  list.textContent = '';
  if (!facView) facView = facOf(selected);
  for (const f of FACTIONS) { const tb = $(f === 'ccg' ? 'facCcg' : 'facGhoul'); if (tb) tb.setAttribute('aria-selected', String(f === facView)); }
  if ($('facNote')) $('facNote').textContent = t('facNote_' + facView);
  for (const id of ROSTER) {
    if (facOf(id) !== facView) continue;
    const ch = CHARS[id], open = unlocked.includes(id);
    const b = document.createElement('button');
    b.className = 'char' + (open ? '' : ' locked');
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(id === selected));
    b.setAttribute('aria-disabled', String(!open));
    const cvs = document.createElement('canvas'); cvs.width = 96; cvs.height = 96;
    const name = document.createElement('b'); name.textContent = t('char_' + id);
    const sub = document.createElement('small');
    sub.textContent = open ? '' : ch.soon ? t('charSoon') : t('char_' + id + '_lock');
    b.append(cvs, name);
    if (!open) b.append(sub);
    if (open) {
      const lvb = document.createElement('span'); lvb.className = 'lvb'; lvb.textContent = charLv(id); lvb.title = t('lvShort', charLv(id)); b.append(lvb);
      const trb = document.createElement('small'); trb.className = 'trb'; trb.textContent = '🏆 ' + charTr(id) + ' · ' + rankName(id, charTr(id)); b.append(trb);
    }
    if (open && !seen.includes(id)) { const n = document.createElement('span'); n.className = 'new'; n.textContent = t('charNew'); b.append(n); }
    b.addEventListener('click', () => {
      if (!open) return;
      selected = id; store.set('ng_char', id); renderModes();
      if (!seen.includes(id)) { seen.push(id); store.set('ng_seen', JSON.stringify(seen)); }
      renderChars();
    });
    list.append(b);
    if (atlasReady && ATLAS[ch.portrait[0]]) {
      const g = cvs.getContext('2d'); g.imageSmoothingEnabled = false;
      const f = ATLAS[ch.portrait[0]][ch.portrait[1]];
      const sc = Math.min(84 / f[2], 88 / f[3]);
      drawSprite(ch.portrait[0], ch.portrait[1], 48 - (f[2] / 2 - f[4]) * sc, 92, sc, false, 1, 0, g);
    }
  }
  $('charInfo').textContent = t('char_' + selected + '_info');
  renderCharProg(); renderProfBar();
}

/* ================= онлайн-кооп =================
   Хост (создал комнату) считает весь мир. Гость шлёт хосту свои нажатия
   и 20 раз в секунду получает снимок мира + события (кровь, тексты, звуки).
   Связь — напрямую между браузерами через PeerJS (WebRTC). */
const NET = { role: null, peer: null, conn: null, code: '', peerNick: '', peerChar: 'kaneki', inGame: false, overlay: false, sendT: 0, inT: 0, lastSnap: 0 };
const GIN = { mx: 0, my: 0, aim: null, atk: false, ds: 0, us: 0, as: 0, qs: 0, rs: 0, fs: 0, ad: 0 };   // ввод гостя
let EV = [];
function emit() { if (NET.role === 'host' && NET.conn && NET.inGame) EV.push(Array.prototype.slice.call(arguments)); }
const LOCAL_TEST = /[?&]nettest\b/.test(location.search);   // тест двумя вкладками без интернета
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const genCode = () => Array.from({ length: 5 }, () => CODE_CHARS[(Math.random() * CODE_CHARS.length) | 0]).join('');
const r1 = v => Math.round(v);
const r2 = v => Math.round(v * 100) / 100;

function netStatus(id, key, n, bad) {
  const el = $(id); if (!el) return;
  el.textContent = key ? t(key, n) : '';
  el.classList.toggle('err', !!bad);
}
function netSend(msg) { try { if (NET.conn && NET.conn.open !== false) NET.conn.send(msg); } catch (e) {} }

/* Тестовая «сеть» через BroadcastChannel: две вкладки одного сайта, адрес с ?nettest */
function fakeConn(code, side) {
  const bc = new BroadcastChannel('ng-' + code), h = {};
  const fire = (ev, x) => (h[ev] || []).forEach(f => f(x));
  const c = {
    open: false,
    on(ev, fn) { (h[ev] = h[ev] || []).push(fn); },
    send(m) { bc.postMessage({ from: side, m }); },
    close() { try { bc.postMessage({ from: side, bye: 1 }); bc.close(); } catch (e) {} }
  };
  bc.onmessage = e => {
    const d = e.data; if (d.from === side) return;
    if (d.bye) { c.open = false; fire('close'); return; }
    if (d.hi) { if (d.hi === 1) bc.postMessage({ from: side, hi: 2 }); if (!c.open) { c.open = true; fire('open'); } return; }
    fire('data', d.m);
  };
  if (side === 'g') setTimeout(() => bc.postMessage({ from: side, hi: 1 }), 30);
  return c;
}
function bindConn(conn) {
  NET.conn = conn;
  conn.on('data', d => { try { onNetData(typeof d === 'string' ? JSON.parse(d) : d); } catch (e) { console.error(e); } });
  conn.on('close', onNetClose);
  conn.on('error', onNetClose);
  if (conn.open) onNetOpen(); else conn.on('open', onNetOpen);
}
function netLeave() {
  if (NET.conn) { netSend({ t: 'bye' }); try { NET.conn.close(); } catch (e) {} }
  if (NET.peer) { try { NET.peer.destroy(); } catch (e) {} }
  Object.assign(NET, { role: null, peer: null, conn: null, code: '', inGame: false, overlay: false });
  for (const p of players) p.remote = false;
  updateOnlineUI();
}
function hostRoom() {
  netLeave();
  NET.role = 'host'; NET.code = genCode();
  updateOnlineUI();
  if (LOCAL_TEST) { bindConn(fakeConn(NET.code, 'h')); netStatus('hostStatus', 'netWaiting'); showCode(); return; }
  if (typeof Peer === 'undefined') { netStatus('hostStatus', 'netNoLib', null, true); NET.role = null; return; }
  netStatus('hostStatus', 'netCreating');
  const peer = new Peer('ngul-' + NET.code, { debug: 0 });
  NET.peer = peer;
  peer.on('open', () => { showCode(); netStatus('hostStatus', 'netWaiting'); });
  peer.on('connection', conn => {
    if (NET.conn && NET.conn.open) { try { conn.close(); } catch (e) {} return; }   // в комнате уже двое
    bindConn(conn);
  });
  peer.on('error', err => {
    if (err && err.type === 'unavailable-id') { hostRoom(); return; }   // такой код занят — берём другой
    netStatus('hostStatus', 'netError', null, true);
  });
}
function joinRoom(code) {
  netLeave();
  code = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length !== 5) { netStatus('joinStatus', 'netCodeShort', null, true); return; }
  NET.role = 'guest'; NET.code = code;
  netStatus('joinStatus', 'netConnecting');
  updateOnlineUI();
  if (LOCAL_TEST) { bindConn(fakeConn(code, 'g')); return; }
  if (typeof Peer === 'undefined') { netStatus('joinStatus', 'netNoLib', null, true); NET.role = null; return; }
  const peer = new Peer({ debug: 0 });
  NET.peer = peer;
  peer.on('open', () => bindConn(peer.connect('ngul-' + code, { reliable: true, serialization: 'json' })));
  peer.on('error', err => netStatus('joinStatus', err && err.type === 'peer-unavailable' ? 'netNotFound' : 'netError', null, true));
}
function showCode() { const el = $('roomCode'); el.textContent = NET.code; el.hidden = false; }
function onNetOpen() {
  if (NET.role === 'guest') netSend({ t: 'hello', nick, char: selected, lv: charLv(selected), sk: PROG.skin });
}
function onNetClose() {
  if (!NET.role) return;
  const wasHost = NET.role === 'host';
  NET.conn = null;
  if (wasHost) {
    // друг ушёл — продолжаем одни
    players = players.filter(p => !p.remote);
    NET.peerNick = '';
    if (NET.inGame && S.pvp) { NET.inGame = false; toMenu(); banner(t('friendLeft'), '', 3, true); return; }
    if (NET.inGame && S.mode !== 'lose') banner(t('friendLeft'), '', 2.5, true);
    NET.inGame = false;
    netStatus('hostStatus', 'netWaiting');
    updateOnlineUI();
  } else {
    const inGame = NET.inGame;
    netLeave();
    if (inGame && S.mode !== 'lose') { toMenu(); banner(t('hostLeft'), '', 3, true); }
    else netStatus('joinStatus', 'netError', null, true);
  }
}
function onNetData(m) {
  if (!m || !m.t) return;
  if (NET.role === 'host') {
    if (m.t === 'hello') {
      NET.peerNick = String(m.nick || '???').slice(0, 16);
      NET.peerChar = CHARS[m.char] && !CHARS[m.char].soon ? m.char : 'kaneki';
      NET.peerLv = clamp(m.lv | 0 || 1, 1, PROG_MAX); NET.peerSkin = KAG_SKINS[m.sk] ? m.sk : '';
      netSend({ t: 'welcome', nick, char: selected });
      netStatus('hostStatus', 'netFriendIn', NET.peerNick + ' · ' + t('char_' + NET.peerChar));
      updateOnlineUI();
    } else if (m.t === 'in') {
      NET.lastIn = performance.now();
      const G = players.find(p => p.remote); if (G) G.input = m;
    } else if (m.t === 'sready') { NET.storyG = true; coopStoryCheck();
    } else if (m.t === 'cheat') {
      const G = players.find(p => p.remote);
      if (CHEATS[m.code] && NET.inGame && G) { S.cheated = true; withPlayer(G, () => CHEATS[m.code]()); }
    } else if (m.t === 'bye') onNetClose();
  } else if (NET.role === 'guest') {
    if (m.t === 'welcome') { NET.peerNick = String(m.nick || '???'); netStatus('joinStatus', 'netJoined', NET.peerNick); }
    else if (m.t === 'start') guestStart(m);
    else if (m.t === 'story') { stopBossMusic(false); showStory(m.lv, { fac: m.fac, me: selected, partner: m.hc, host: m.hc, coop: true }, () => { netSend({ t: 'sready' }); cutWaitFriend(); }); }
    else if (m.t === 's') applySnap(m);
    else if (m.t === 'end') guestEnd(m);
    else if (m.t === 'pvpend') { NET.inGame = false; stopBossMusic(true); showPvpEnd(m); }
    else if (m.t === 'lvdone') {
      NET.inGame = false; stopBossMusic(true);
      const L = LEVELS[m.id - 1];
      if (L) {
        const u = L.unlock;
        if (u && !unlocked.includes(u)) { unlocked.push(u); store.set('ng_unlocked', JSON.stringify(unlocked)); S.unlockedNow = u; }
        markChDone(L.id);
        if (!L.only && L.id > levelsDone) { levelsDone = L.id; store.set('ng_levels', String(levelsDone)); }
      }
      setMode('lvdone');
      if (L) achChapter(L, S.fac || 'ghoul', m.tm || 999, true);
      if (L) playOutro(L.id, S.fac || 'ghoul', () => { closeCut(); showLevelDone(m); }); else showLevelDone(m);
    }
    else if (m.t === 'bye') onNetClose();
  }
}
function updateOnlineUI() {
  const host = NET.role === 'host', guest = NET.role === 'guest';
  $('startCoopBtn').hidden = !(host && NET.conn && NET.peerNick);
  $('startPvpBtn').hidden = $('startCoopBtn').hidden;
  if (!host) $('roomCode').hidden = true;
  $('hostBtn').textContent = t(host ? 'hostAgain' : 'hostBtn');
  $('joinBtn').disabled = false;
  $('retryBtn').hidden = guest;
  $('waitHostNote').hidden = !guest;
}

/* ---------- хост ---------- */
/* Кооп в сюжете: оба смотрят заставку, игра начинается, когда оба нажали «дальше». */
function startCoop(pvp, noStory) {
  if (NET.role !== 'host' || !NET.conn || !NET.peerNick) return;
  const lv = !pvp && modeSel !== 'endless' ? +modeSel.slice(1) : 0;
  if (lv && !noStory && storyChapter(lv, facOf(selected))) {
    NET.storyH = false; NET.storyG = false; NET.storyLv = lv;
    const hc = LEVELS[lv - 1].forceChar || selected;
    netSend({ t: 'story', lv, fac: facOf(selected), hc });
    showStory(lv, { fac: facOf(selected), me: hc, partner: NET.peerChar, host: hc, coop: true }, () => { NET.storyH = true; cutWaitFriend(); coopStoryCheck(); });
    return;
  }
  startCoopNow(pvp);
}
function coopStoryCheck() { if (NET.role === 'host' && NET.storyH && NET.storyG) { NET.storyH = NET.storyG = false; startCoopNow(false); } }
function startCoopNow(pvp, fromBoss) {
  if (NET.role !== 'host' || !NET.conn || !NET.peerNick) return;
  NET.inGame = true; EV = []; NET.lastIn = performance.now(); NET.mode = pvp ? 'pvp' : 'coop';
  newGame({ nick: NET.peerNick, char: NET.peerChar }, !!pvp, fromBoss);
  netSend({ t: 'start', nick, char: selected, pvp: pvp ? 1 : 0, df: S.diff });
  NET.sendT = 0;
}
const startPvp = () => startCoop(true);
function packPlayer(p) {
  return { id: p.id, x: r1(p.x), y: r1(p.y), lk: r2(p.look), fl: p.flip ? 1 : 0, ad: r2(p.atkDir), aa: r2(p.atkAnim), ut: r2(p.ultT), uh: p.ultHit ? 1 : 0,
    dt: r2(p.dashT), et: r2(p.eatT), mv: p.moving ? 1 : 0, kg: r2(p.kag), iv: r2(p.inv), hp: r1(p.hp), mx: p.max, u: r2(p.ult),
    bk: r2(p.buffs.kagune), bs: r2(p.buffs.speed), bh: r2(p.buffs.shield), sr: r2(p.shrink), dn: p.down ? 1 : 0, rv: r2(p.rev), ch: p.char, nm: p.name,
    pw: r1(p.pow), jt: r2(p.jumpT), jx: r1(p.jx1), jy: r1(p.jy1), sn: r2(p.spinT), sk: r2(p.skCd), sm: r2(p.stormT), lt: r2(p.lashT), la: r2(p.lashA), lr: p.lashR | 0, sr2: p.spinR | 0, vx: p.vortex ? [r1(p.vortex.x), r1(p.vortex.y), r2(p.vortex.t)] : 0, kt: [r1(p.skT.shot * 10) / 10, r1(p.skT.leap * 10) / 10, r1(p.skT.spin * 10) / 10] };
}
const EST = { move: 0, windup: 1, cool: 2, aim: 3 };
const ETYPES = ['ghoul', 'ccg', 'rghoul'];
function hostSend(dt) {
  if (NET.role !== 'host' || !NET.inGame || !NET.conn) return;
  if (performance.now() - (NET.lastIn || 0) > 6000) { onNetClose(); return; }   // друг молчит 6 сек — считаем, что ушёл
  NET.sendT -= dt;
  if (NET.sendT > 0) return;
  NET.sendT = 0.05;
  const b = boss;
  netSend({
    t: 's', m: S.mode, ph: S.phase, sc: S.score, w: S.wave, wt: r2(S.waveT), k: S.kills, et: r2(S.endT), sh: r2(S.shake),
    pv: S.pvp ? [S.pvpH, S.pvpG, S.round, r2(S.freeze), r2(S.roundEndT)] : null,
    lv: S.lvl ? S.lvl.id : 0, lb: S.lastBossId || '', fc: S.fac, df: S.diff, ev: S.ev || '',
    pl: players.map(packPlayer),
    h: humans.map(h => [h.id, r1(h.x), r1(h.y), r2(h.a), h.kind, h.state === 'flee' ? 1 : 0, r2(h.walk), r2(h.op), h.frightT > 0 ? 1 : 0, r2(h.alert), h.leaving ? 1 : 0, h.dieT >= 0 ? 1 : 0, h.courier ? 1 : 0]),
    e: enemies.map(e => [e.id, ETYPES.indexOf(e.type), r1(e.x), r1(e.y), r2(e.a), EST[e.state] || 0, r2(e.t), e.moving ? 1 : 0, r2(e.walk), r2(e.hurt), r1(e.hp), r1(e.max), r2(e.aimA || 0), r2(e.flash || 0), r2(e.op), e.elite ? 1 : 0, e.mut ? e.mut.reduce((m, k) => m | (1 << MUT_IDS.indexOf(k)), 0) : 0, e.mini ? 1 : 0]),
    b: b ? { id: b.id, x: r1(b.x), y: r1(b.y), a: r2(b.a), st: b.state, t: r2(b.t), T: r2(b.T || 0), an: r2(b.anim), sw: r2(b.swipeFx), la: r2(b.lockA), en: b.enraged ? 1 : 0, hu: r2(b.hurt), hp: r1(b.hp), mx: b.max, vi: b.visible === false ? 0 : 1, lt: b.lastAtk } : null,
    sp: spikes.map(s => [s.kind, r1(s.x), r1(s.y), r2(s.a), s.sp]),
    ps: pshots.map(s => [r1(s.x), r1(s.y), r2(s.a), s.sp, s.kind || '', s.c || '']),
    zn: zones.map(z => [r1(z.x), r1(z.y), z.r, r2(z.t), z.T, z.c || '']),
    pu: pickups.map(u => [r1(u.x), r1(u.y), u.type, r2(u.t), r2(u.life)]),
    ev: EV
  });
  EV = [];
}

/* ---------- гость ---------- */
function guestStart(m) {
  closeCut();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  stopBossMusic(false);
  clearWorld();
  Object.assign(S, { score: 0, phase: m.pvp ? 'pvp' : 'hunt', time: 0, flash: 0, shake: 0, kills: 0, wave: 0, waveT: 0, unlockedNow: null, unlockShown: false, lastBoss: null, cheated: false, god: false,
    pvp: !!m.pvp, pvpH: 0, pvpG: 0, round: 1, freeze: 0, roundEndT: 0 });
  NET.mode = m.pvp ? 'pvp' : 'coop';
  ME = makePlayer(W / 2 + 40, H / 2 + 40, selected, 'g', myOpts(selected, !!m.pvp)); players = [ME]; P = ME; C = ME.C;
  S.diff = DIFFS[m.df] ? m.df : 'normal'; S.trDone = false; S.trRes = null;
  NET.peerNick = String(m.nick || NET.peerNick || '???');
  NET.inGame = true; NET.inT = 0; NET.lastSnap = performance.now();
  cam.x = ME.x; cam.y = ME.y - 40;
  $('hpWrap').hidden = true; $('bossWrap').hidden = true; $('waveLabel').hidden = true;
  for (const k in cache) delete cache[k];
  $('buffList').textContent = '';
  refreshSkillLabels(ME.char);
  ME.yaw = -Math.PI / 2;
  showScreen(null); setMode('play');
}
function syncById(list, rows, make, fill) {
  const byId = new Map(list.map(o => [o.id, o]));
  const out = [];
  for (const r of rows) {
    let o = byId.get(r[0]);
    if (!o) { o = make(r); }
    fill(o, r);
    out.push(o);
  }
  return out;
}
const ESTN = ['move', 'windup', 'cool', 'aim'];
function applySnap(m) {
  if (!NET.inGame) return;
  NET.lastSnap = performance.now();
  // игроки
  const prevDown = ME.down;
  players = m.pl.map(d => {
    let p = players.find(q => q.id === d.id);
    if (!p) { p = makePlayer(d.x, d.y, d.ch, d.id); p.x = d.x; p.y = d.y; }
    if (p.char !== d.ch && CHARS[d.ch]) { p.char = d.ch; p.C = CHARS[d.ch]; }
    Object.assign(p, { tx: d.x, ty: d.y, look: d.lk, flip: !!d.fl, atkDir: d.ad, atkAnim: d.aa, ultT: d.ut, ultHit: !!d.uh, dashT: d.dt, eatT: d.et, moving: !!d.mv, kag: d.kg,
      inv: d.iv, hp: d.hp, max: d.mx, ult: d.u, shrink: d.sr, down: !!d.dn, rev: d.rv, name: d.nm, visible: true,
      pow: d.pw || 0, jumpT: d.jt || 0, jx1: d.jx || 0, jy1: d.jy || 0, spinT: d.sn || 0, skCd: d.sk || 0, stormT: d.sm || 0, lashT: d.lt || 0, lashA: d.la || 0, lashR: d.lr || 0, spinR: d.sr2 || 135,
      vortex: d.vx ? { x: d.vx[0], y: d.vx[1], t: d.vx[2] } : null });
    if (d.kt) { p.skT.shot = d.kt[0]; p.skT.leap = d.kt[1]; p.skT.spin = d.kt[2]; }
    p.buffs.kagune = d.bk; p.buffs.speed = d.bs; p.buffs.shield = d.bh;
    return p;
  });
  const me = players.find(p => p.id === 'g');
  if (me) { ME = me; P = ME; C = ME.C; }
  if (ME.down && !prevDown) banner(t('youDown'), t('youDownSub'), 2.5, true);
  // мир
  if (m.m !== S.mode) setMode(m.m);
  S.phase = m.ph; S.score = m.sc; S.wave = m.w; S.waveT = m.wt; S.kills = m.k; S.endT = m.et;
  S.shake = Math.max(S.shake, m.sh);
  S.pvp = !!m.pv; S.fac = m.fc || 'ghoul'; S.diff = m.df || 'normal'; S.ev = m.ev || null; S.lvl = m.lv ? LEVELS[m.lv - 1] : null; S.lastBossId = m.lb || '';
  if (m.pv) { S.pvpH = m.pv[0]; S.pvpG = m.pv[1]; S.round = m.pv[2]; S.freeze = m.pv[3]; S.roundEndT = m.pv[4]; }
  humans = syncById(humans, m.h, r => ({ id: r[0], x: r[1], y: r[2], r: 12 }), (o, r) => {
    o.tx = r[1]; o.ty = r[2]; o.a = r[3]; o.kind = typeof r[4] === 'string' ? r[4] : r[4] ? 'w' : 'm'; o.state = r[5] ? 'flee' : 'wander'; o.walk = r[6]; o.op = r[7];
    o.frightT = r[8] ? 1 : 0; o.alert = r[9]; o.leaving = !!r[10]; o.dieT = r[11] ? 0 : -1; o.courier = !!r[12];
  });
  enemies = syncById(enemies, m.e, r => ({ id: r[0], x: r[2], y: r[3], r: 13 }), (o, r) => {
    o.type = ETYPES[r[1]] || 'ghoul'; o.tx = r[2]; o.ty = r[3]; o.a = r[4]; o.state = ESTN[r[5]]; o.t = r[6]; o.moving = !!r[7]; o.walk = r[8];
    o.hurt = r[9]; o.hp = r[10]; o.max = r[11]; o.aimA = r[12]; o.flash = r[13]; o.op = r[14]; o.elite = !!r[15]; o.mut = r[16] ? MUT_IDS.filter((k, i) => r[16] & (1 << i)) : null; o.mini = !!r[17];
  });
  if (m.b) {
    const d = m.b;
    if (!boss || boss.id !== d.id) {
      boss = { id: d.id, D: BOSSES[d.id], x: d.x, y: d.y, r: 24 };
      $('bossName').textContent = t('boss_' + d.id); $('bossWrap').hidden = false;
    }
    Object.assign(boss, { tx: d.x, ty: d.y, a: d.a, state: d.st, t: d.t, T: d.T, anim: d.an, swipeFx: d.sw, lockA: d.la, enraged: !!d.en, hurt: d.hu, hp: d.hp, max: d.mx, visible: !!d.vi, lastAtk: d.lt });
  } else if (boss) { boss = null; if (!S.pvp) $('bossWrap').hidden = true; }
  spikes = m.sp.map(r => ({ kind: r[0], x: r[1], y: r[2], a: r[3], sp: r[4] }));
  pshots = m.ps.map(r => ({ x: r[0], y: r[1], a: r[2], sp: r[3], kind: r[4] || undefined, c: r[5] || undefined }));
  zones = (m.zn || []).map(r => ({ x: r[0], y: r[1], r: r[2], t: r[3], T: r[4], c: r[5] || undefined }));
  pickups = m.pu.map(r => ({ x: r[0], y: r[1], type: r[2], t: r[3], life: r[4] }));
  // события
  for (const ev of m.ev || []) {
    const k = ev[0], a = ev.slice(1);
    if (k === 'b') burst.apply(null, a);
    else if (k === 'tx') floatText.apply(null, a);
    else if (k === 'rg') addRing.apply(null, a);
    else if (k === 'jz') jzFx.push({ x: a[0], y: a[1], t: 0, k: a[2] || 'j' });
    else if (k === 'st') stain.apply(null, a);
    else if (k === 'co') addCorpse(a[0], a[1], a[2], !!a[3]);
    else if (k === 'bn') banner(a[0], a[1], a[2]);
    else if (k === 'scr') playScream(a[0], a[1], true);
    else if (k === 'mus') { if (a[0] === 1) startBossMusic(); else stopBossMusic(a[0] === 2); }
    else if (k === 'hit') { if (a[0] === ME.id) S.flash = 1; }
    else if (k === 'bossdown') { S.lastBoss = a[0]; unlockFromBoss(a[0]); achBoss(a[0]); if (view === 'fp') achFlag('fp'); }
    else if (k === 'raid') raidBanner();
  }
}
function guestUpdate(dt) {
  if (S.mode !== 'lose' && performance.now() - (NET.lastSnap || performance.now()) > 6000) { onNetClose(); return; }   // хост пропал
  S.time += dt;
  S.flash = Math.max(0, S.flash - dt * 2.2);
  S.shake = Math.max(0, S.shake - dt * 30);
  const k = Math.min(1, dt * 14);
  const smooth = o => {
    if (o.tx === undefined) return;
    if (Math.hypot(o.tx - o.x, o.ty - o.y) > 220) { o.x = o.tx; o.y = o.ty; }
    else { o.x += (o.tx - o.x) * k; o.y += (o.ty - o.y) * k; }
  };
  players.forEach(smooth); humans.forEach(smooth); enemies.forEach(smooth); if (boss) smooth(boss);
  for (const s of spikes) { s.x += Math.cos(s.a) * s.sp * dt; s.y += Math.sin(s.a) * s.sp * dt; }
  for (const s of pshots) { s.x += Math.cos(s.a) * s.sp * dt; s.y += Math.sin(s.a) * s.sp * dt; }
  for (const z of zones) z.t = Math.max(0, z.t - dt);
  for (const p of players) { if (p.lashT > 0) p.lashT = Math.max(0, p.lashT - dt); if (p.jumpT > 0) p.jumpT = Math.max(0, p.jumpT - dt); if (p.spinT > 0) p.spinT = Math.max(0, p.spinT - dt); }
  for (let i = corpses.length - 1; i >= 0; i--) { corpses[i].t += dt; if (corpses[i].t > 4.5) corpses.splice(i, 1); }
  updateFx(dt);
  cam.x += (ME.x - cam.x) * Math.min(1, dt * 6);
  cam.y += (ME.y - 40 - cam.y) * Math.min(1, dt * 6);
  // отправляем свои нажатия ~30 раз в секунду
  NET.inT -= dt;
  if (NET.inT <= 0) {
    NET.inT = 1 / 30;
    const v = inputVec();
    GIN.mx = r2(v.x); GIN.my = r2(v.y);
    GIN.atk = !NET.overlay && (atkHeld || kHeld('atk') || PAD.atk);
    if (view === 'fp' || PAD.aim !== null) { GIN.aim = r2(withPlayer(ME, aimAngle)); GIN.ad = 0; }
    else if (device !== 'phone' && mouse.active) { const w = screenToWorld(mouse.x, mouse.y); GIN.aim = r2(Math.atan2(w.y - (ME.y - 30), w.x - ME.x)); GIN.ad = r1(Math.hypot(w.x - ME.x, w.y - ME.y)); }
    else { GIN.aim = null; GIN.ad = 0; }
    netSend(Object.assign({ t: 'in' }, GIN));
  }
}
function guestEnd(m) {
  NET.inGame = true;
  Object.assign(S, { score: m.sc, kills: m.k, wave: m.w, phase: m.ph, time: m.tm, cheated: !!m.ch, lvl: m.lv ? LEVELS[m.lv - 1] : null });
  finishRun(m.nick);
}

/* ================= screens & modes ================= */
function showScreen(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  $('lang').hidden = !id;
  $('settingsBtn').classList.toggle('hide', id === 'scrSettings' || id === 'scrName');
  const sb = $('settingsBtn'); sb.title = sb.ariaLabel = t('setTitle');
}
function setMode(m) {
  S.mode = m;
  $('hud').hidden = !['play', 'pause', 'eaten', 'dying'].includes(m);
  $('touch').hidden = !(device === 'phone' && m === 'play');
  if (m !== 'play') resetInput();
}
function resetInput() {
  for (const k in keys) keys[k] = false;
  if (stick.id !== null) { try { $('stickZone').releasePointerCapture(stick.id); } catch (e) {} }
  atkHeld = false; stick.active = false; stick.id = null; stick.x = stick.y = 0; $('stick').hidden = true;
}
function clearWorld() {
  buildWorld();
  humans = []; corpses = []; particles = []; texts = []; rings = []; spikes = []; enemies = []; pshots = []; pickups = []; zones = []; boss = null; bombs = []; jzFx = [];
}
function populateAttract() {
  clearWorld();
  ME = makePlayer(-9999, -9999); ME.visible = false; players = [ME]; P = ME; C = ME.C;
  for (let i = 0; i < 18; i++) spawnHuman();
  for (const h of humans) h.op = 1;
}
/* Чекпоинт на босса: в главах на Лёгком и Обычном после смерти у босса можно начать сразу с него. */
let checkpoint = null;
const CKPT_DIFFS = ['easy', 'normal'];
function newGame(coop, pvp, fromBoss) {
  const ck = fromBoss && checkpoint ? checkpoint : null;
  if (!ck) checkpoint = null;
  if (ck) modeSel = 'l' + ck.lv;
  closeCut();
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  stopBossMusic(false);
  clearWorld();
  Object.assign(S, { pvp: !!pvp, pvpH: 0, pvpG: 0, round: 1, freeze: 0, roundEndT: 0, lvl: !pvp && modeSel !== 'endless' ? LEVELS[+modeSel.slice(1) - 1] || LEVELS[0] : null, waveSpawn: 0, waveBreak: 0, lastBossId: '' });
  Object.assign(S, { score: 0, phase: pvp ? 'pvp' : S.lvl ? 'waves' : 'hunt', time: 0, flash: 0, shake: 0, spawnT: 0, kills: 0, wave: 0, waveT: 0, enemyT: 0, buffT: 4, healT: 4, unlockedNow: null, unlockShown: false, lastBoss: null, cheated: false, god: false });
  S.boss2Done = false;
  S.diff = pvp ? 'normal' : diffSel; S.ev = null; S.eliteLeft = 0; S.lastEv = null; S.trDone = false; S.trRes = null; S.muts = []; bombs = [];
  const myC = (S.lvl && S.lvl.forceChar) || selected;
  ME = makePlayer(W / 2 - (coop ? 40 : 0), H / 2 + 40, myC, 'h', myOpts(myC, pvp)); players = [ME];
  S.fac = ME.C.fac;   // фракция мира — по хосту: за гулей добыча — люди, за CCG — гули
  if (coop) {
    const G = makePlayer(W / 2 + 40, H / 2 + 40, coop.char, 'g', { lv: pvp ? 1 : NET.peerLv || 1, skin: NET.peerSkin || '' });
    G.remote = true; G.name = coop.nick || '???'; G.input = {};
    players.push(G);
  }
  LOC.game = false;
  if (LOC.fpBack && !LOC.on) { LOC.fpBack = false; setView('fp'); }
  if (!coop && !pvp && LOC.on && canLocal2()) addLocalP2(false);
  S.elv = players.reduce((a, p) => a + (p.lv || 1), 0) / players.length;
  for (const pl of players) if (pl.perks && pl.perks.includes('shield')) pl.buffs.shield = 6;
  P = ME; C = ME.C;
  cam.x = ME.x; cam.y = ME.y - 40;
  if (pvp) startPvpRound();
  for (let i = 0; i < (pvp ? CFG.pvpHumans : S.lvl ? CFG.humansSurvival : CFG.humansAlive); i++) spawnHuman();
  for (const h of humans) h.kind = preyKind();
  if (S.lvl) { S.wave = 1; S.waveSpawn = waveSize(1); S.waveBreak = 2.5; }
  S.obj = null; S.objFail = null; S.objBossT = 0; S.objBonus = 0; S.choice = null;
  const mods = (S.lvl && S.lvl.mods) || [];
  S.darkMod = mods.includes('dark'); S.noHeal = mods.includes('noheal');
  if (S.lvl && S.lvl.ally && !coop && !pvp) addAlly(S.lvl.ally === ME.char ? 'amon' : S.lvl.ally);
  if (S.lvl && !ck) objStart(S.lvl);
  if (ck && S.lvl) { S.diff = ck.diff; S.score = ck.score; S.kills = ck.kills; S.time = ck.time; S.wave = S.lvl.waves; S.waveSpawn = 0; S.waveBreak = 0; }
  $('hpWrap').hidden = true; $('bossWrap').hidden = true; $('waveLabel').hidden = true;
  for (const k in cache) delete cache[k];
  $('buffList').textContent = '';
  refreshSkillLabels(ME.char);
  ME.yaw = ME.face || -Math.PI / 2;
  showScreen(null); setMode('play');
  if (S.lvl && storyQte !== null && !ck) {
    if (storyQte) { ME.ult = Math.max(ME.ult, 0.5); ME.pow = Math.max(ME.pow, 8); setTimeout(() => floatText(t('qteBonus'), ME.x, ME.y - 150, '#ffd166', 18), 2800); }
    else { ME.hp = Math.round(ME.max * 0.75); setTimeout(() => floatText(t('qtePenalty'), ME.x, ME.y - 150, '#ff6b7a', 18), 2800); }
  }
  storyQte = null;
  if (pvp) startBossMusic();
  else if (ck && S.lvl) { if (ck.b2) { S.boss2Done = true; startBoss(boss2For(S.lvl, ME.char)); } else startBoss(lvlBoss(S.lvl)); }
  else if (S.lvl) banner(t('levelBanner', chNum(S.lvl, S.fac)), t('levelStartSub', S.lvl.waves) + ' ' + t('boss_' + lvlBoss(S.lvl)), 2.6);
  else banner(t('huntBanner'), t(S.fac === 'ccg' ? 'huntSub_ccg' : 'huntSub'), 2.2);
  if (view === 'fp') setTimeout(() => { if (S.mode === 'play') banner(t('viewLbl') + ': ' + t('viewFp'), t(device === 'phone' ? 'fpHintPhone' : 'fpHintPc'), 2.6, true); }, 2700);
}
function toMenu() {
  closeCut();
  stopBossMusic(false);
  if (NET.role) netLeave();
  S.pvp = false; S.lvl = null;
  LOC.game = false; if (LOC.fpBack) { LOC.fpBack = false; setView('fp'); }
  populateAttract(); setMode('menu'); renderChars(); renderModes(); showScreen('scrMenu');
  $('banner').classList.remove('show');
}
function togglePause() {
  if (NET.role && NET.inGame) {
    // в онлайне игра не останавливается — просто открываем/закрываем меню
    NET.overlay = !NET.overlay;
    showScreen(NET.overlay ? 'scrPause' : null);
    resetInput();
    return;
  }
  if (S.mode === 'play') { setMode('pause'); showScreen('scrPause'); try { bossMusic.pause(); } catch (e) {} }
  else if (S.mode === 'pause') {
    showScreen(null); setMode('play'); last = performance.now();
    if (boss && S.phase === 'boss' && !SND.muted) { try { const pr = bossMusic.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} }
  }
}
function chooseDevice(d) {
  device = d; store.set('ng_device', d);
  document.body.dataset.device = d;
  resize(); renderLists(); renderChars(); showScreen('scrMenu');
}

/* ================= i18n apply ================= */
function renderLists() {
  const r = $('rulesList'); r.textContent = '';
  for (const s of t('rules')) { const li = document.createElement('li'); li.textContent = s; r.append(li); }
  const c = $('ctrlList'); c.textContent = '';
  const kl = a => SET.keys[a].filter(Boolean).map(keyLabel).join(' / ') || '—';
  const rows = device === 'phone' ? t('ctrlPhone') : [
    [['up', 'left', 'down', 'right'].map(a => keyLabel(SET.keys[a][0])).join(''), t('ctrlD_move')],
    [t('ctrlMouse'), t('ctrlD_aim')],
    [kl('atk') + ' / ' + t('lmb'), t('ctrlD_atk')], [kl('dash') + ' / ' + t('rmb'), t('ctrlD_dash')], [kl('ult'), t('ctrlD_ult')],
    [kl('shot'), t('ctrlD_shot')], [kl('leap'), t('ctrlD_leap')], [kl('spin'), t('ctrlD_spin')],
    [kl('view'), t('ctrlD_view')], [kl('pause'), t('ctrlD_pause')], [kl('mute'), t('ctrlD_mute')], ['F11', t('ctrlD_fs')], [t('padWord'), t('ctrlD_pad')]
  ];
  for (const [k, v] of rows) {
    const li = document.createElement('li'), kb = document.createElement('kbd'), sp = document.createElement('span');
    kb.textContent = k; sp.textContent = v; li.append(kb, sp); c.append(li);
  }
  $('menuDevice').textContent = (device === 'phone' ? t('phone') : t('pc')) + ' · ' + t('demoTag');
  $('devPc').querySelector('.last').hidden = device !== 'pc';
  $('devPhone').querySelector('.last').hidden = device !== 'phone';
}
/* Подписи навыков в HUD и на кнопках телефона — под текущего персонажа. */
function refreshSkillLabels(charId) {
  charId = charId || (ME && S.mode !== 'menu' ? ME.char : selected);
  for (const k of SKILL_LIST) {
    const name = t('ab_' + abilityOf(charId, k));
    const li = $('sk_' + k); if (li) { li.children[1].textContent = name; li.children[2].textContent = SKILLS[k].cost; }
    const b = $('b' + k[0].toUpperCase() + k.slice(1));
    if (b) { b.textContent = name; const sm = document.createElement('small'); sm.textContent = SKILLS[k].cost + ' ' + t('powShort'); b.append(sm); }
  }
  for (const k in cache) if (/^sk_/.test(k)) delete cache[k];
  refreshCtrlHints();
}
function applyLang() {
  document.documentElement.lang = lang;
  for (const el of document.querySelectorAll('[data-i18n]')) { const v = t(el.dataset.i18n); if (typeof v === 'string') el.textContent = v; }
  $('langRu').setAttribute('aria-pressed', String(lang === 'ru'));
  $('langEn').setAttribute('aria-pressed', String(lang === 'en'));
  refreshSkillLabels();
  renderLists(); renderChars(); renderModes(); renderDiffs();
  if (boss) $('bossName').textContent = t('boss_' + boss.id);
  $('muteBtn').textContent = t(SND.muted ? 'soundOff' : 'soundOn');
  setView(view); setGfx(gfx); fsLabels();
  if (!$('scrSettings').hidden) renderSettings();
  updateOnlineUI();
  if (typeof FB !== 'undefined' && FB) renderAccount();
  $('changeNickBtn').textContent = (nick ? nick + ' · ' : '') + t('changeNick');
  if (S.mode === 'lose') renderBoard(lastEntry, boardNoteKey === 'boardOnline' ? onlineBoard : board);
  for (const k in cache) delete cache[k];
}
function setLang(l) { lang = l; store.set('ng_lang', l); applyLang(); }

/* ================= чит-коды для разработки =================
   Набери буквы на клавиатуре прямо во время игры:
   skip — следующий этап (охота → босс → босс убит → следующая волна)
   kill — сразу умереть (экран с очками)
   god  — бессмертие вкл/выкл
   Попадает ли результат с читами в лидерборд — настройка CFG.cheatsToBoard. */
const CHEATS = {
  skip() {
    if (S.pvp) { const o = opponentOf(P); if (o && S.roundEndT <= 0) withPlayer(o, () => { o.hp = 0; playerDown(); }); return; }
    if (S.phase === 'waves') { for (const e of enemies.slice()) damageEnemy(e, 1e6, 0); S.waveSpawn = 0; S.waveBreak = 0; return; }
    if (S.phase === 'hunt') { S.score = Math.max(S.score, CFG.bossTrigger); startBoss(); }
    else if (S.phase === 'boss' && boss) damageBoss(99999);
    else if (S.phase === 'survival') { S.wave++; S.waveT = CFG.waveLength; banner(t('waveBanner', S.wave), t('waveSub'), 1.5); }
  },
  kill() {
    if (S.pvp) { P.god = false; if (S.roundEndT <= 0) { P.hp = 0; playerDown(); } return; }
    for (const p of players) { p.god = false; p.hp = 0; p.down = isCoop(); } lose();
  },
  sith() { P.pow = CFG.powMax; },   // полная Сила
  god() { P.god = !P.god; S.god = P.god; }
};
let cheatBuf = '';
function cheatKey(e) {
  // берём физическую клавишу (KeyS → s), чтобы коды работали и в русской раскладке
  const m = /^Key([A-Z])$/.exec(e.code || '');
  if (!m) return false;
  cheatBuf = (cheatBuf + m[1].toLowerCase()).slice(-8);
  for (const code in CHEATS) {
    if (cheatBuf.endsWith(code)) {
      cheatBuf = '';
      S.cheated = true;
      if (NET.role === 'guest' && NET.inGame) { netSend({ t: 'cheat', code }); return true; }
      CHEATS[code]();
      floatText('CHEAT: ' + code.toUpperCase() + (code === 'god' ? (P.god ? ' ON' : ' OFF') : ''), P.x, P.y - 140, '#6fd3ff', 16);
      return true;
    }
  }
  return false;
}

/* Нажатие «удар / рывок / ульта»: у хоста и в одиночной игре — сразу, у гостя — отправляем хосту. */
function act(kind) {
  if (NET.overlay) return;
  if (NET.role === 'guest' && NET.inGame) {
    if (kind === 'dash') GIN.ds++; else if (kind === 'ult') GIN.us++; else if (kind === 'shot') GIN.qs++; else if (kind === 'leap') GIN.rs++; else if (kind === 'spin') GIN.fs++; else GIN.as++;
    return;
  }
  withPlayer(ME, () => (kind === 'dash' ? dash() : kind === 'ult' ? useUlt() : SKILLS[kind] ? useSkill(kind) : attack()));
}


/* ---- интерфейс прокачки: полоска профиля, карточка персонажа, путь трофеев ---- */
function renderProfBar() {
  const n = $('profNick'); if (!n) return;
  n.textContent = nick || '???'; n.className = 'prof-nick' + (PROG.frame ? ' fr-' + PROG.frame : '');
  setTextEl('profTr', totalTr()); setTextEl('profRc', PROG.rc);
  for (const [id, k] of [['profTr', 'trName'], ['profRc', 'rcName']]) { const el = $(id); if (el && el.parentNode) el.parentNode.title = t(k); }
  $('roadDot').hidden = !roadReady();
}
function renderCharProg() {
  const el = $('charProg'); if (!el) return;
  const id = selected, lv = charLv(id), tr = charTr(id), ri = rankIdx(tr);
  el.textContent = '';
  const top = document.createElement('div'); top.className = 'cp-top';
  const a = document.createElement('b'); a.textContent = t('lvLine', lv);
  const r = document.createElement('span'); r.className = 'rank r' + ri; r.textContent = rankName(id, tr);
  const c = document.createElement('span'); c.textContent = '🏆 ' + tr;
  const nx = document.createElement('small'); nx.textContent = ri + 1 < RANK_AT.length ? t('rankNext', RANK_AT[ri + 1] - tr) : t('rankTop');
  top.append(a, r, c, nx);
  const st = document.createElement('p'); st.className = 'cp-stats';
  st.textContent = t('lvStats').replace('{h}', Math.round(LV_HP * (lv - 1) * 100)).replace('{d}', Math.round(LV_DMG * (lv - 1) * 100));
  const ul = document.createElement('ul'); ul.className = 'cp-perks';
  (PERKS[id] || []).forEach((k, i) => {
    const li = document.createElement('li'), on = lv >= PERK_LV[i];
    li.className = on ? 'on' : 'off';
    const nm = document.createElement('b'); nm.textContent = (on ? '★ ' : '🔒 ') + t('pk_' + k);
    const ds = document.createElement('span'); ds.textContent = t('pkD_' + k) + (on ? '' : ' · ' + t('perkLock', PERK_LV[i]));
    li.append(nm, ds); ul.append(li);
  });
  const bar = document.createElement('div'); bar.className = 'cp-act';
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'btn sm'; btn.id = 'upBtn';
  if (lv >= PROG_MAX) { btn.textContent = t('lvMax'); btn.disabled = true; }
  else {
    const cost = LV_COST[lv + 1];
    btn.textContent = t('upBtn').replace('{lv}', lv + 1).replace('{c}', cost);
    if (PROG.rc < cost) { btn.disabled = true; btn.title = t('noRc'); btn.textContent = t('upBtnNo').replace('{lv}', lv + 1).replace('{c}', cost).replace('{n}', cost - PROG.rc); }
    btn.addEventListener('click', () => { if (upgradeChar(id)) { renderChars(); const b = $('upBtn'); if (b) b.focus(); } });
  }
  const bal = document.createElement('small'); bal.textContent = t('rcHave', PROG.rc);
  bar.append(btn, bal);
  const note = document.createElement('p'); note.className = 'cp-note'; note.textContent = t('endlessScale');
  el.append(top, st, ul, bar, note);
}
function roadReward(r) {
  return r.rc ? t('rw_rc', r.rc) : r.frame ? t('rw_frame', t('frame_' + r.frame)) : t('rw_skin', t('skin_' + r.skin));
}
function renderRoad() {
  const tot = totalTr();
  setTextEl('roadTotal', tot); setTextEl('roadRc', PROG.rc);
  const next = ROAD.find(r => r.at > tot), prevAt = (ROAD.filter(r => r.at <= tot).pop() || { at: 0 }).at;
  $('roadFill').style.width = next ? ((tot - prevAt) / (next.at - prevAt) * 100).toFixed(1) + '%' : '100%';
  setTextEl('roadNext', next ? t('roadNext', next.at - tot) + ' · ' + roadReward(next) : t('roadDone'));
  const ol = $('roadList'); ol.textContent = '';
  ROAD.forEach((r, i) => {
    const got = PROG.claimed.includes(i), ready = !got && tot >= r.at;
    const li = document.createElement('li'); li.className = got ? 'got' : ready ? 'ready' : 'locked';
    const at = document.createElement('b'); at.textContent = '🏆 ' + r.at;
    const rw = document.createElement('span'); rw.className = 'rw' + (r.skin ? ' skin' : r.frame ? ' frame' : '');
    if (r.skin) rw.style.setProperty('--sk', KAG_SKINS[r.skin][0]);
    rw.textContent = (r.rc ? '🧬 ' : r.frame ? '🖼 ' : '🦴 ') + roadReward(r);
    li.append(at, rw);
    if (ready) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn sm'; b.textContent = t('roadClaim'); b.addEventListener('click', () => claimRoad(i)); li.append(b); }
    else { const m = document.createElement('em'); m.textContent = got ? '✓' : '🔒'; li.append(m); }
    ol.append(li);
  });
  const fl = $('frameList'); fl.textContent = '';
  for (const f of [''].concat(ownedFrames())) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cos' + (PROG.frame === f ? ' on' : '');
    const nn = document.createElement('span'); nn.className = 'prof-nick' + (f ? ' fr-' + f : ''); nn.textContent = f ? t('frame_' + f) : t('frameNone');
    b.append(nn); b.addEventListener('click', () => { PROG.frame = f; saveProg(); renderRoad(); renderProfBar(); });
    fl.append(b);
  }
  const sl = $('skinList'); sl.textContent = '';
  for (const k of [''].concat(ownedSkins())) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'cos sw' + (PROG.skin === k ? ' on' : '');
    const dot = document.createElement('i'); dot.style.background = k ? KAG_SKINS[k][0] : 'linear-gradient(135deg,#c8102e,#5a8cff,#7d2bd1)';
    const nn = document.createElement('span'); nn.textContent = k ? t('skin_' + k) : t('skinDefault');
    b.append(dot, nn); b.addEventListener('click', () => { PROG.skin = k; saveProg(); renderRoad(); });
    sl.append(b);
  }
}
$('roadBtn').addEventListener('click', () => { renderRoad(); showScreen('scrRoad'); });
$('roadBackBtn').addEventListener('click', () => { renderChars(); showScreen('scrMenu'); });

/* ================= input wiring ================= */
$('langRu').addEventListener('click', () => setLang('ru'));
$('langEn').addEventListener('click', () => setLang('en'));
$('devPc').addEventListener('click', () => chooseDevice('pc'));
$('devPhone').addEventListener('click', () => chooseDevice('phone'));
$('changeDevBtn').addEventListener('click', () => showScreen('scrDevice'));
$('changeNickBtn').addEventListener('click', showNickScreen);
$('settingsBtn').addEventListener('click', () => { const cur = [...document.querySelectorAll('.screen')].find(x => !x.hidden); openSettings(cur && cur.id !== 'scrSettings' ? cur.id : 'scrMenu'); });
$('setBackBtn').addEventListener('click', () => { keyCapture = null; padCapture = null; renderLists(); showScreen(setBackTo); });
for (const tb of document.querySelectorAll('#setTabs button')) tb.addEventListener('click', () => {
  for (const x of document.querySelectorAll('#setTabs button')) x.setAttribute('aria-selected', String(x === tb));
  for (const pnl of document.querySelectorAll('.set-panel')) pnl.hidden = pnl.dataset.tab !== tb.dataset.tab;
});
for (const k of ['music', 'sfx', 'mouse', 'touch', 'pad']) $('set_' + k).addEventListener('input', e => {
  SET[k] = +e.target.value; saveSettings();
  if (k === 'music' && musicFade === 0) bossMusic.volume = MUSV();
  renderSettings();
});
$('set_sfx').addEventListener('change', () => { if (!SND.muted) { try { const a = new Audio(pick(SND.screams)); a.volume = clamp(0.5 * SET.sfx * 1.25, 0, 1); a.play().catch(() => {}); } catch (e) {} } });
for (const k of ['shake', 'dmgNums', 'minimap', 'assist', 'rumble']) $('set_' + k).addEventListener('change', e => { SET[k] = e.target.checked; saveSettings(); if (k === 'rumble' && SET.rumble) padRumble(200, 0.7); });
$('set_muted').addEventListener('change', e => setMuted(!e.target.checked));
$('setLangRu').addEventListener('click', () => setLang('ru'));
$('setLangEn').addEventListener('click', () => setLang('en'));
$('keysReset').addEventListener('click', () => { for (const a of KEY_ACTIONS) SET.keys[a] = KEY_DEFAULTS[a].slice(); saveSettings(); renderBinds(); refreshCtrlHints(); });
$('padReset').addEventListener('click', () => { for (const a of PAD_ACTIONS) SET.padKeys[a] = PAD_DEFAULTS[a].slice(); saveSettings(); renderBinds(); });
window.addEventListener('gamepadconnected', () => { try { pollPad(0); } catch (e) {} renderPadStatus(); });
window.addEventListener('gamepaddisconnected', () => renderPadStatus());
$('padAskMe').addEventListener('click', () => closePadAsk('p1'));
$('padAskP2').addEventListener('click', () => closePadAsk('p2'));
$('p2Remove').addEventListener('click', () => setLocal2(false));
$('padReask').addEventListener('click', () => { for (const k in PADROLE) delete PADROLE[k]; if (LOC.on) setLocal2(false); renderPadStatus(); });
for (const b of document.querySelectorAll('#qtePad button')) b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); qteInput(b.dataset.q); });
$('qte').addEventListener('pointerdown', e => { if (QTE && QTE.type === 'mash' && !e.target.closest('#qtePad')) qteInput('mash'); });
$('achBtn').addEventListener('click', () => { renderAch(); showScreen('scrAch'); });
$('achBackBtn').addEventListener('click', () => showScreen('scrMenu'));
/* ---- во весь экран ---- */
const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement;
const fsCan = () => !!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen);
const standalone = () => !fsEl() && ((window.matchMedia && matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches) || navigator.standalone === true);   // запущено с иконки — уже без браузера
function fsLabels() {
  const on = !!fsEl();
  for (const id of ['fsBtn', 'pauseFsBtn']) { const b = $(id); if (b) { b.textContent = t(on ? 'fsOff' : 'fsOn'); b.hidden = standalone() && device === 'phone'; } }
  const h = $('fsHudBtn'); if (h) { h.textContent = on ? '✕' : '⛶'; h.hidden = standalone() && device === 'phone'; h.setAttribute('aria-label', t(on ? 'fsOff' : 'fsOn')); }
}
/* iPhone: Safari не умеет полноэкранный режим для сайтов — показываем, как поставить игру на экран «Домой» */
let iosFsPaused = false;
function openIosFs() {
  iosFsPaused = false;
  if (S.mode === 'play' && !NET.inGame) { togglePause(); iosFsPaused = true; }
  $('iosFs').hidden = false;
  try { $('iosFsOk').focus(); } catch (e) {}
}
function closeIosFs() {
  $('iosFs').hidden = true;
  if (iosFsPaused && S.mode === 'pause') togglePause();
  iosFsPaused = false;
}
$('iosFsOk').addEventListener('click', closeIosFs);
$('iosFs').addEventListener('click', e => { if (e.target.id === 'iosFs') closeIosFs(); });
function toggleFS() {
  if (fsEl()) { try { (document.exitFullscreen || document.webkitExitFullscreen).call(document); } catch (e) {} return; }
  if (!fsCan()) { openIosFs(); return; }
  const el = document.documentElement;
  try {
    const r = (el.requestFullscreen || el.webkitRequestFullscreen).call(el, { navigationUI: 'hide' });
    const after = () => { try { if (device === 'phone' && screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} };
    if (r && r.then) r.then(after).catch(() => {}); else after();
  } catch (e) {}
}
for (const id of ['fsBtn', 'pauseFsBtn', 'fsHudBtn']) $(id).addEventListener('click', toggleFS);
/* ---- установка как приложение (PWA): своё окно, иконка на рабочем столе, работает без интернета ---- */
let installEvt = null;
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) { window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); }); }
document.addEventListener('fullscreenchange', () => { fsLabels(); resize(); });
document.addEventListener('webkitfullscreenchange', () => { fsLabels(); resize(); });
$('viewBtn').addEventListener('click', () => setView(view === 'fp' ? 'top' : 'fp'));
$('gfxBtn').addEventListener('click', () => setGfx(gfx === 'hi' ? 'lo' : 'hi'));
$('pauseGfxBtn').addEventListener('click', () => setGfx(gfx === 'hi' ? 'lo' : 'hi'));
$('pauseViewBtn').addEventListener('click', () => setView(view === 'fp' ? 'top' : 'fp'));
for (const id of ['facGhoul', 'facCcg']) $(id).addEventListener('click', e => { facView = e.currentTarget.dataset.fac; renderChars(); });
$('playBtn').addEventListener('click', () => {
  if (device === 'phone') { try { const p = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen(); if (p && p.catch) p.catch(() => {}); } catch (e) {} }
  startFromMenu();
});
$('storyGoBtn').addEventListener('click', () => { const f = storyThen; storyThen = null; if (f) f(); });
$('scrCut').addEventListener('click', e => { if (e.target.id === 'cutSkip') return; if (CUT && !CUT.waiting && !CUT.inQte) cutNext(); });
$('cutSkip').addEventListener('click', e => { e.stopPropagation(); if (QTE) qteEnd(null); if (CUT && !$('cutChoice').hidden) cutChoose(0); if (CUT) CUT.inQte = false; cutFinish(); });
$('cutChA').addEventListener('click', e => { e.stopPropagation(); cutChoose(0); });
$('cutChB').addEventListener('click', e => { e.stopPropagation(); cutChoose(1); });
$('storyBackBtn').addEventListener('click', () => { storyThen = null; toMenu(); });
$('ckptBtn').addEventListener('click', () => { if (NET.role === 'host' && NET.conn && NET.peerNick) startCoopNow(false, true); else { if (NET.role) netLeave(); newGame(null, false, true); } });
$('retryBtn').addEventListener('click', () => { if (NET.role === 'host' && NET.conn && NET.peerNick) startCoop(false, true); else { if (NET.role) netLeave(); newGame(); } });
$('onlineBtn').addEventListener('click', () => { updateOnlineUI(); showScreen('scrOnline'); });
$('hostBtn').addEventListener('click', hostRoom);
$('startCoopBtn').addEventListener('click', () => startCoop(false));
$('startPvpBtn').addEventListener('click', startPvp);
$('rematchBtn').addEventListener('click', startPvp);
$('pvpMenuBtn').addEventListener('click', toMenu);
$('lvMenuBtn').addEventListener('click', toMenu);
$('resetBtn').addEventListener('click', () => { $('resetStatus').textContent = ''; $('resetYesBtn').disabled = false; showScreen('scrReset'); });
$('resetNoBtn').addEventListener('click', () => openSettings(setBackTo));
$('resetYesBtn').addEventListener('click', async () => {
  $('resetYesBtn').disabled = true;
  const msg = await resetProgress();
  $('resetStatus').textContent = msg;
  setTimeout(() => { if (!$('scrReset').hidden) { renderChars(); renderModes(); showScreen('scrMenu'); } }, 1200);
});
$('lvNextBtn').addEventListener('click', () => {
  const nx = S.lvl ? nextLevelFor(S.lvl, facOf(selected)) : facLevels(facOf(selected))[0];
  const next = nx ? 'l' + nx.id : 'endless';
  if (modeOpen(next)) { modeSel = next; store.set('ng_mode', next); }
  if (NET.role === 'host' && NET.conn && NET.peerNick) startCoop(false); else { if (NET.role) netLeave(); startFromMenu(); }
});
$('joinForm').addEventListener('submit', e => { e.preventDefault(); joinRoom($('joinInput').value); });
$('onlineBackBtn').addEventListener('click', () => { netLeave(); netStatus('hostStatus'); netStatus('joinStatus'); showScreen('scrMenu'); });
$('resumeBtn').addEventListener('click', togglePause);
$('pauseBtn').addEventListener('click', togglePause);
$('pauseMenuBtn').addEventListener('click', toMenu);
$('muteBtn').addEventListener('click', () => setMuted(!SND.muted));
$('loseMenuBtn').addEventListener('click', toMenu);

const GAME_KEYS = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'];
window.addEventListener('keydown', e => {
  if (captureKey(e)) return;   // ждём клавишу для перебинда в настройках
  if (QTE) {
    let k = null;
    for (const d of ['up', 'down', 'left', 'right']) if (kIs(e.code, d)) k = d;
    if (!k && (e.code === 'Space' || e.code === 'Enter' || kIs(e.code, 'atk') || kIs(e.code, 'ult'))) k = 'mash';
    if (k) { e.preventDefault(); if (!e.repeat) qteInput(k); }
    return;
  }
  if (CUT && !$('cutChoice').hidden) { if (e.code === 'ArrowLeft' || e.code === 'ArrowRight' || kIs(e.code, 'left') || kIs(e.code, 'right')) { CUT.choiceF = 1 - CUT.choiceF; cutChoiceFocus(); } else if (e.code === 'Digit1') cutChoose(0); else if (e.code === 'Digit2') cutChoose(1); else if (e.code === 'Enter' || e.code === 'Space') cutChoose(CUT.choiceF); e.preventDefault(); return; }
  if (CUT && !CUT.waiting && !CUT.inQte) { if (e.code === 'Space' || e.code === 'Enter' || kIs(e.code, 'atk')) { e.preventDefault(); cutNext(); } else if (e.code === 'Escape') cutFinish(); return; }
  const used = KEY_ACTIONS.some(a => kIs(e.code, a));
  if (S.mode === 'play' && (GAME_KEYS.includes(e.code) || used)) e.preventDefault();
  if (S.mode === 'play') {
    if (!e.repeat) {
      if ((e.code === 'Escape' || kIs(e.code, 'pause')) && NET.overlay) { togglePause(); return; }
      if (NET.overlay) return;
      if (kIs(e.code, 'ult')) act('ult');
      if (kIs(e.code, 'dash') || e.code === 'ShiftRight' && kIs('ShiftLeft', 'dash')) act('dash');
      if (kIs(e.code, 'atk')) act('atk');
      if (kIs(e.code, 'shot')) act('shot');
      if (kIs(e.code, 'leap')) act('leap');
      if (kIs(e.code, 'spin')) act('spin');
      if (cheatKey(e)) return;
      if (e.code === 'Escape' || kIs(e.code, 'pause')) { togglePause(); return; }
      if (kIs(e.code, 'mute')) setMuted(!SND.muted);
      if (kIs(e.code, 'view')) { setView(view === 'fp' ? 'top' : 'fp'); banner(t('viewLbl') + ': ' + t(view === 'fp' ? 'viewFp' : 'viewTop'), view === 'fp' ? t(device === 'phone' ? 'fpHintPhone' : 'fpHintPc') : '', 2.2, true); }
    }
    keys[e.code] = true;
  } else if (S.mode === 'pause' && (e.code === 'Escape' || kIs(e.code, 'pause'))) { if (!$('scrSettings').hidden) { $('setBackBtn').click(); return; } togglePause(); }
  else if (e.code === 'Escape' && !$('scrSettings').hidden) $('setBackBtn').click();
});
window.addEventListener('keyup', e => { keys[e.code] = false; });
window.addEventListener('blur', () => { if (S.mode === 'play' && !NET.inGame) togglePause(); else resetInput(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && S.mode === 'play' && !NET.inGame) togglePause(); });

cv.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true; } });
// от первого лица на ПК: мышь захватывается, движение мыши — поворот
document.addEventListener('mousemove', e => { if (view === 'fp' && ME && S.mode === 'play' && document.pointerLockElement === cv) ME.yaw = myYaw() + (e.movementX || 0) * 0.0026 * SET.mouse; });
cv.addEventListener('pointerdown', e => {
  if (S.mode === 'play' && view === 'fp' && e.pointerType === 'mouse' && document.pointerLockElement !== cv && cv.requestPointerLock) { try { const r = cv.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (err) {} }
  if (S.mode !== 'play' || e.pointerType !== 'mouse') return;
  mouse.x = e.clientX; mouse.y = e.clientY; mouse.active = true;
  if (e.button === 0) { atkHeld = true; act('atk'); }
  else if (e.button === 2) act('dash');
});
window.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') atkHeld = false; });
cv.addEventListener('contextmenu', e => e.preventDefault());

const zone = $('stickZone'), stickEl = $('stick'), knob = $('stickKnob');
zone.addEventListener('pointerdown', e => {
  if (stick.active) return;
  e.preventDefault();
  stick.active = true; stick.id = e.pointerId; stick.ox = e.clientX; stick.oy = e.clientY; stick.x = stick.y = 0;
  try { zone.setPointerCapture(e.pointerId); } catch (err) {}
  stickEl.style.left = stick.ox + 'px'; stickEl.style.top = stick.oy + 'px'; stickEl.hidden = false;
  knob.style.transform = 'translate(0px,0px)';
});
zone.addEventListener('pointermove', e => {
  if (!stick.active || e.pointerId !== stick.id) return;
  let dx = e.clientX - stick.ox, dy = e.clientY - stick.oy;
  const l = Math.hypot(dx, dy), R = 58;
  if (l > R) { dx *= R / l; dy *= R / l; }
  stick.x = dx / R; stick.y = dy / R;
  knob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
});
// поворот пальцем по правой части экрана (от первого лица на телефоне)
const lookZone = $('lookZone'), look = { id: null, x: 0 };
lookZone.addEventListener('pointerdown', e => { if (look.id !== null) return; e.preventDefault(); look.id = e.pointerId; look.x = e.clientX; try { lookZone.setPointerCapture(e.pointerId); } catch (err) {} });
lookZone.addEventListener('pointermove', e => { if (e.pointerId !== look.id || !ME) return; ME.yaw = myYaw() + (e.clientX - look.x) * 0.0085 * SET.touch; look.x = e.clientX; });
for (const ev of ['pointerup', 'pointercancel']) lookZone.addEventListener(ev, e => { if (e.pointerId === look.id) look.id = null; });
const endStick = e => { if (e.pointerId !== stick.id) return; stick.active = false; stick.id = null; stick.x = stick.y = 0; stickEl.hidden = true; };
zone.addEventListener('pointerup', endStick);
zone.addEventListener('pointercancel', endStick);

const bAtk = $('bAtk');
bAtk.addEventListener('pointerdown', e => { e.preventDefault(); atkHeld = true; act('atk'); });
for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) bAtk.addEventListener(ev, () => { atkHeld = false; });
$('bDash').addEventListener('pointerdown', e => { e.preventDefault(); act('dash'); });
$('bUlt').addEventListener('pointerdown', e => { e.preventDefault(); act('ult'); });
$('bShot').addEventListener('pointerdown', e => { e.preventDefault(); act('shot'); });
$('bLeap').addEventListener('pointerdown', e => { e.preventDefault(); act('leap'); });
$('bSpin').addEventListener('pointerdown', e => { e.preventDefault(); act('spin'); });
for (const id of ['bAtk', 'bDash', 'bUlt', 'bShot', 'bLeap', 'bSpin']) $(id).addEventListener('contextmenu', e => e.preventDefault());

window.addEventListener('resize', resize);
// iPhone Safari: запрещаем приближение щипком и двойным касанием во время игры
document.addEventListener('gesturestart', e => e.preventDefault(), { passive: false });
document.addEventListener('gesturechange', e => e.preventDefault(), { passive: false });
let lastTouchEnd = 0;
document.addEventListener('touchend', e => {
  const now = Date.now();
  const tag = e.target && e.target.tagName;
  // против приближения двойным касанием — только в самой игре; на экранах меню и конца нажатия не глушим
  if (S.mode === 'play' && now - lastTouchEnd < 350 && tag !== 'INPUT' && tag !== 'TEXTAREA' && !(e.target.closest && e.target.closest('.screen'))) e.preventDefault();
  lastTouchEnd = now;
}, { passive: false });
document.addEventListener('dblclick', e => e.preventDefault(), { passive: false });
window.addEventListener('pagehide', () => { if (NET.conn) netSend({ t: 'bye' }); });

/* ================= boot ================= */
// приложение для ПК (Eel, порт 8777): если файлы игры отдаются «вживую», подключаем eel.js сами — по нему приложение понимает, что окно закрыли
if (location.port === '8777' && !window.eel) { try { const sc = document.createElement('script'); sc.src = '/eel.js'; document.head.append(sc); } catch (e) {} }
let last = performance.now();
function frame(now) {
  // игровой цикл не должен останавливаться из-за одной ошибки (иначе игра «зависает»)
  try { step(now); } catch (e) { if (!frame.errT || now - frame.errT > 2000) { frame.errT = now; console.error(e); } }
  requestAnimationFrame(frame);
}
function step(now) {
  const raw = Math.min(0.05, (now - last) / 1000);
  try { pollPad(raw); } catch (e) { if (!pollPad.err) { pollPad.err = 1; console.error('pad', e); } }
  if (view === 'fp' && ME && S.mode === 'play') { const tr = (kHeld('turnR') ? 1 : 0) - (kHeld('turnL') ? 1 : 0); if (tr) ME.yaw = myYaw() + tr * 2.6 * SET.mouse * raw; }
  const dt = Math.min(0.033, raw);
  last = now;
  if (NET.role === 'guest' && NET.inGame) guestUpdate(dt);
  else {
    if (S.mode === 'play' || S.mode === 'eaten') update(QTE && S.mode === 'play' ? dt * 0.08 : dt);
    else if (S.mode === 'dying') update(dt * 0.45);
    else if (S.mode === 'menu') updateMenu(dt);
    if (S.mode === 'eaten' || S.mode === 'dying') updateEnd(raw);
    hostSend(raw);
  }
  updateMusic(raw);
  if (QTE) qteUpdate(now);
  if (CUT) { try { updateCut(now); } catch (e) { console.error(e); } }
  try { render(); } catch (e) { if (!frame.errR || now - frame.errR > 2000) { frame.errR = now; console.error(e); } }
  updateHUD();
}
if (device) document.body.dataset.device = device;
resize();
applyLang();
populateAttract();
showNickScreen();
initAuth();
requestAnimationFrame(frame);
setTimeout(() => { try { achCheck(); } catch (e) {} }, 1500);

/* Отладка в консоли: __ng.score(99) — почти до босса, __ng.ult() — полная ульта,
   __ng.boss() — сразу к боссу, __ng.unlockAll() / __ng.reset() — разблокировки. */
window.__ng = {
  score(n) { S.score = n; },
  ult() { P.ult = 1; },
  pow() { P.pow = CFG.powMax; },
  bossNow(id) { S.cheated = true; for (const e of enemies.slice()) damageEnemy(e, 1e6, 0); S.waveSpawn = 0; startBoss(id); },
  boss() { if (S.phase === 'hunt') { S.score = CFG.bossTrigger; startBoss(); } },
  killBoss() { if (boss) damageBoss(9999); },
  skip() { S.cheated = true; CHEATS.skip(); },
  die() { S.cheated = true; CHEATS.kill(); },
  god() { S.cheated = true; CHEATS.god(); return S.god; },
  wave(n) { S.wave = n; },
  buff(k) { applyBuff(k, P.x, P.y); },
  unlockAll() { unlocked = ROSTER.filter(id => !CHARS[id].soon); store.set('ng_unlocked', JSON.stringify(unlocked)); renderChars(); },
  resetAll: () => resetProgress(),
  reset() { beaten = []; store.set('ng_beaten', '[]'); unlocked = ['kaneki']; seen = ['kaneki']; selected = 'kaneki'; best = 0; store.set('ng_unlocked', '["kaneki"]'); store.set('ng_seen', '["kaneki"]'); store.set('ng_char', 'kaneki'); store.set('ng_best', '0'); renderChars(); },
  qte: () => QTE && { type: QTE.type, steps: QTE.steps, i: QTE.i, need: QTE.need },
  wev(ev) { S.ev = null; S.lastEv = null; const o = WAVE_EVENTS; WAVE_EVENTS.length = 0; WAVE_EVENTS.push(ev); startWaveEvent(); WAVE_EVENTS.length = 0; o.push('elite', 'swarm', 'blackout', 'courier'); },
  ach: () => ({ got: ACHS.got, st: ACHS.st }),
  hitBoss() { if (boss) withPlayer(ME, () => damageBoss(boss.max * 0.45)); },
  faceBoss() { if (boss && ME) ME.yaw = Math.atan2(boss.y - ME.y, boss.x - ME.x); },
  fac: () => ({ fac: S.fac, prey: humans.map(h => h.kind).join(''), en: enemies.map(e => e.type).join(','), boss: boss && boss.id, char: P.char }),
  kinds: () => ({ sp: spikes.map(s => s.kind).join(','), zn: zones.length, st: boss && boss.state, ch: boss && boss.chain }),
  dbg: () => ({ pshots: pshots.length, humans: humans.length, ultT: P.ultT, ult: P.ult, sel: selected, cult: C.ult, corpses: corpses.length, boss: boss && boss.hp }),
  down(id) { const pl = players.find(p => p.id === id); if (pl) withPlayer(pl, () => { pl.hp = 0; playerDown(); }); },
  bossTo(x, y) { if (boss) { boss.x = x; boss.y = y; } },
  tp(id, x, y) { const pl = players.find(p => p.id === id); if (pl) { pl.x = x; pl.y = y; } },
  merge(c) { mergeProgress(c, 'Google Name'); renderChars(); return { nick, unlocked, beaten, best, selected }; },
  levels(n) { levelsDone = n; store.set('ng_levels', String(n)); chDone = LEVELS.filter(L => L.id <= n && L.id <= 7).map(L => L.id); store.set('ng_chdone', JSON.stringify(chDone)); renderModes(); },
  chd(a) { chDone = a; store.set('ng_chdone', JSON.stringify(a)); renderModes(); },
  mode(m) { modeSel = m; renderModes(); },
  net: () => ({ lvl: S.lvl && S.lvl.id, wave: S.wave, waveSpawn: S.waveSpawn, role: NET.role, inGame: NET.inGame, mode: S.mode, phase: S.phase, score: S.score, players: players.map(p => ({ id: p.id, ch: p.char, x: Math.round(p.x), y: Math.round(p.y), hp: p.hp, down: p.down, remote: p.remote })), humans: humans.length, enemies: enemies.length, boss: boss && boss.id }),
  obj: () => S.obj && { type: S.obj.type, done: S.obj.done, phase: S.phase, npc: S.obj.npc && S.obj.npc.hp, cages: S.obj.cages && S.obj.cages.map(c => c.freed), guards: S.obj.guards && S.obj.guards.length, g0: S.obj.guards && S.obj.guards[0] && { x: S.obj.guards[0].x, y: S.obj.guards[0].y, a: S.obj.guards[0].a }, alarm: S.obj.alarm, goal: S.obj.goal, T: S.obj.T, runner: S.obj.runner && S.obj.runner.hp, fail: S.objFail, allies: players.filter(p => p.ai).map(p => p.char) },
  objWin() { objDone(); },
  tpGoal() { if (S.obj && S.obj.goal) { ME.x = S.obj.goal.x; ME.y = S.obj.goal.y; } },
  sheets: () => Object.fromEntries(Object.entries(CSHEETS).map(([k, v]) => [k, !!v.ready])),
  rc(n) { PROG.rc = n; saveProg(); renderChars(); },
  tr(id, n) { cp(id).tr = n; saveProg(); renderChars(); },
  prog: () => JSON.parse(JSON.stringify(PROG)),
  elv: () => ({ elv: S.elv, k: endlessK(), muts: S.muts, mut: enemies.filter(e => e.mut).length, mini: enemies.filter(e => e.mini).length, n: enemies.length, bombs: bombs.length, me: ME && { lv: ME.lv, max: ME.max, dmgK: ME.dmgK, perks: ME.perks } }),
  muts(m) { S.muts = m; },
  p2: () => { const pl = localP2(); return { on: LOC.on, game: LOC.game, char: LOC.char, ask: !!padAsk, roles: Object.assign({}, PADROLE), pl: pl && { x: Math.round(pl.x), y: Math.round(pl.y), atk: pl.atkAnim, hp: pl.hp, dash: pl.dashT, ch: pl.char }, view }; },
  me: () => ({ atk: P.atkAnim, x: Math.round(P.x), y: Math.round(P.y), dash: P.dashT, set: SET, pad: { lx: PAD.lx, ly: PAD.ly, atk: PAD.atk } }),
  state: () => ({ mode: S.mode, phase: S.phase, score: S.score, wave: S.wave, enemies: enemies.length, hp: P.hp, kills: S.kills })
};
})();
