// ../shared/src/constants.ts
var TICK_RATE = 60;
var TICK_MS = 1e3 / TICK_RATE;
var FP = 100;
var STAGE_WIDTH = 1200 * FP;
var MAX_SEPARATION = 640 * FP;
var SPAWN_X = [450 * FP, 750 * FP];
var ROUND_SECONDS = 99;
var ROUND_FRAMES = ROUND_SECONDS * TICK_RATE;
var FINISH_WINDOW = 5 * TICK_RATE;
var WALL_MARGIN = 6 * FP;

// ../shared/src/input.ts
var Btn = {
  UP: 1 << 0,
  DOWN: 1 << 1,
  LEFT: 1 << 2,
  RIGHT: 1 << 3,
  HP: 1 << 4,
  LP: 1 << 5,
  HK: 1 << 6,
  LK: 1 << 7,
  BLK: 1 << 8,
  SP: 1 << 9
};
var PRESS_BUTTONS = [Btn.HP, Btn.LP, Btn.HK, Btn.LK, Btn.SP];

// ../shared/src/fighters.config.ts
var STAND = { x: -30, y: 0, w: 60, h: 180 };
var CROUCH = { x: -30, y: 0, w: 60, h: 100 };
var AIR = { x: -28, y: 20, w: 56, h: 150 };
var PUSH = { x: -25, y: 0, w: 50, h: 170 };
var normals = (o = {}) => {
  const base = {
    lp: {
      startupFrames: 4,
      activeFrames: 3,
      recoveryFrames: 8,
      damage: 40,
      chipDamage: 0,
      hitstun: 14,
      blockstun: 10,
      knockback: 400,
      hitLevel: "HIGH",
      hitbox: { x: 30, y: 130, w: 60, h: 20 },
      cancelableInto: ["lp", "hp", "lk", "hk", "uppercut", "special1", "special2", "special3"]
    },
    hp: {
      startupFrames: 6,
      activeFrames: 3,
      recoveryFrames: 14,
      damage: 60,
      chipDamage: 0,
      hitstun: 18,
      blockstun: 12,
      knockback: 600,
      hitLevel: "HIGH",
      hitbox: { x: 30, y: 130, w: 70, h: 24 },
      cancelableInto: ["hk", "uppercut", "special1", "special2", "special3"]
    },
    lk: {
      startupFrames: 6,
      activeFrames: 4,
      recoveryFrames: 12,
      damage: 55,
      chipDamage: 0,
      hitstun: 16,
      blockstun: 12,
      knockback: 500,
      hitLevel: "MID",
      hitbox: { x: 30, y: 60, w: 75, h: 24 },
      cancelableInto: ["hp", "hk", "sweep", "special1", "special2", "special3"]
    },
    hk: {
      startupFrames: 9,
      activeFrames: 4,
      recoveryFrames: 18,
      damage: 75,
      chipDamage: 0,
      hitstun: 20,
      blockstun: 14,
      knockback: 800,
      hitLevel: "HIGH",
      hitbox: { x: 35, y: 120, w: 85, h: 28 },
      cancelableInto: ["special1", "special2", "special3"]
    },
    uppercut: {
      startupFrames: 7,
      activeFrames: 4,
      recoveryFrames: 18,
      damage: 130,
      chipDamage: 10,
      hitstun: 0,
      blockstun: 14,
      knockback: 300,
      hitLevel: "MID",
      hitbox: { x: 20, y: 60, w: 50, h: 130 },
      cancelableInto: [],
      knockdown: true,
      launch: { vx: 200, vy: 2e3 },
      hitstop: 10
    },
    sweep: {
      startupFrames: 8,
      activeFrames: 4,
      recoveryFrames: 22,
      damage: 70,
      chipDamage: 0,
      hitstun: 0,
      blockstun: 14,
      knockback: 200,
      hitLevel: "LOW",
      hitbox: { x: 30, y: 0, w: 90, h: 24 },
      cancelableInto: [],
      knockdown: true,
      launch: { vx: 100, vy: 600 }
    },
    jumpKick: {
      // stays active until landing (move ends on touchdown, not on frame count)
      startupFrames: 4,
      activeFrames: 60,
      recoveryFrames: 0,
      damage: 80,
      chipDamage: 0,
      hitstun: 20,
      blockstun: 12,
      knockback: 600,
      hitLevel: "HIGH",
      hitbox: { x: 15, y: 10, w: 75, h: 60 },
      cancelableInto: []
    },
    throw: {
      startupFrames: 4,
      activeFrames: 2,
      recoveryFrames: 20,
      damage: 120,
      chipDamage: 0,
      hitstun: 0,
      blockstun: 0,
      knockback: 0,
      hitLevel: "MID",
      hitbox: null,
      cancelableInto: [],
      unblockable: true,
      throwRange: 75,
      knockdown: true
    },
    special1: {
      startupFrames: 14,
      activeFrames: 1,
      recoveryFrames: 20,
      damage: 90,
      chipDamage: 15,
      hitstun: 22,
      blockstun: 16,
      knockback: 500,
      hitLevel: "HIGH",
      hitbox: null,
      cancelableInto: [],
      projectile: { speed: 900, box: { x: 50, y: 120, w: 40, h: 30 }, lifetime: 120 }
    },
    special2: {
      startupFrames: 8,
      activeFrames: 14,
      recoveryFrames: 16,
      damage: 100,
      chipDamage: 12,
      hitstun: 0,
      blockstun: 16,
      knockback: 900,
      hitLevel: "MID",
      hitbox: { x: 20, y: 60, w: 60, h: 90 },
      cancelableInto: [],
      knockdown: true,
      launch: { vx: 400, vy: 1e3 },
      dash: { speed: 1400 }
    },
    special3: {
      // Rising Flame: reversal uppercut, invulnerable start, launches
      startupFrames: 4,
      activeFrames: 10,
      recoveryFrames: 28,
      damage: 120,
      chipDamage: 18,
      hitstun: 0,
      blockstun: 18,
      knockback: 300,
      hitLevel: "MID",
      hitbox: { x: 10, y: 40, w: 70, h: 170 },
      cancelableInto: [],
      knockdown: true,
      launch: { vx: 250, vy: 2100 },
      invulnFrames: 7,
      rise: 1500,
      hitstop: 9
    }
  };
  for (const k of Object.keys(o)) base[k] = { ...base[k], ...o[k] };
  return base;
};
var FIGHTERS = {
  pyro: {
    id: "pyro",
    name: "\u041A\u043E\u0447\u0435\u0433\u0430\u0440",
    maxHealth: 1e3,
    walkFwd: 360,
    walkBack: 280,
    jumpVy: 1800,
    jumpVx: 450,
    pushbox: PUSH,
    hurtbox: { stand: STAND, crouch: CROUCH, air: AIR },
    moves: normals(),
    // fireball + flame dash defaults
    specials: [
      { move: "special1", motion: ["D", "F"], button: Btn.HP },
      // Fireball
      { move: "special2", motion: ["B", "F"], button: Btn.LK },
      // Flame Dash
      { move: "special3", motion: ["F", "D", "DF"], button: Btn.HP }
      // Rising Flame
    ],
    finishers: [
      { motion: ["F", "N", "F", "D"], button: Btn.HP, range: 140, name: "\u0422\u043E\u043F\u043A\u0430", kind: "burn" },
      { motion: ["D", "N", "D", "B"], button: Btn.LK, range: 220, name: "\u0421\u0435\u043B\u0444\u0456 \u043D\u0430 \u043F\u0430\u043C\u2019\u044F\u0442\u044C", kind: "selfie" },
      { motion: ["B", "F", "B"], button: Btn.HK, range: 120, name: "\u0414\u0437\u0432\u0456\u043D\u043E\u043A \u0437\u0434\u0430\u043B\u0435\u043A\u0443", kind: "kick" }
    ]
  },
  frost: {
    id: "frost",
    name: "\u0425\u043E\u043B\u043E\u0434\u0438\u043B\u044C\u0449\u0438\u043A",
    maxHealth: 1e3,
    walkFwd: 330,
    walkBack: 300,
    jumpVy: 1750,
    jumpVx: 430,
    pushbox: PUSH,
    hurtbox: { stand: STAND, crouch: CROUCH, air: AIR },
    moves: normals({
      hp: { damage: 65, startupFrames: 7 },
      hk: { damage: 80, knockback: 900 },
      special1: {
        // Ice Orb: slow, low damage, freezes on hit
        damage: 30,
        chipDamage: 0,
        startupFrames: 16,
        recoveryFrames: 26,
        hitstun: 0,
        knockback: 0,
        projectile: { speed: 700, box: { x: 50, y: 115, w: 36, h: 36 }, lifetime: 150, freezeFrames: 70 }
      },
      special3: {
        // Ice Spike: spikes erupt from the floor at mid range (no projectile slot)
        startupFrames: 18,
        activeFrames: 6,
        recoveryFrames: 22,
        invulnFrames: 0,
        rise: 0,
        damage: 95,
        chipDamage: 12,
        blockstun: 16,
        knockback: 200,
        hitstop: 8,
        hitLevel: "MID",
        hitbox: { x: 120, y: 0, w: 80, h: 120 },
        launch: { vx: 150, vy: 1500 }
      },
      special2: {
        // Ice Slide: low-hitting gap closer
        startupFrames: 6,
        activeFrames: 16,
        damage: 90,
        hitLevel: "LOW",
        hitbox: { x: 10, y: 0, w: 80, h: 40 },
        dash: { speed: 1300 },
        launch: { vx: 200, vy: 700 }
      }
    }),
    specials: [
      { move: "special1", motion: ["D", "F"], button: Btn.LP },
      // Ice Orb
      { move: "special2", motion: ["D", "B"], button: Btn.LK },
      // Ice Slide
      { move: "special3", motion: ["D", "N", "D"], button: Btn.HK }
      // Ice Spike
    ],
    finishers: [
      { motion: ["D", "F", "D"], button: Btn.LK, range: 140, name: "\u0413\u043B\u0438\u0431\u043E\u043A\u0430 \u0437\u0430\u043C\u043E\u0440\u043E\u0437\u043A\u0430", kind: "shatter" },
      { motion: ["D", "N", "D", "B"], button: Btn.LK, range: 220, name: "\u0421\u0435\u043B\u0444\u0456 \u043D\u0430 \u043F\u0430\u043C\u2019\u044F\u0442\u044C", kind: "selfie" },
      { motion: ["B", "F", "B"], button: Btn.HK, range: 120, name: "\u0414\u0437\u0432\u0456\u043D\u043E\u043A \u0437\u0434\u0430\u043B\u0435\u043A\u0443", kind: "kick" }
    ]
  },
  granny: {
    id: "granny",
    name: "\u0411\u0430\u0431\u0430 \u0413\u0430\u043B\u044F",
    maxHealth: 1050,
    walkFwd: 290,
    walkBack: 250,
    jumpVy: 1650,
    jumpVx: 400,
    pushbox: PUSH,
    hurtbox: { stand: { x: -30, y: 0, w: 60, h: 166 }, crouch: CROUCH, air: AIR },
    moves: normals({
      // rolling pin: slower, longer, harder
      hp: { startupFrames: 8, damage: 75, hitbox: { x: 30, y: 120, w: 95, h: 30 }, knockback: 750 },
      lp: { damage: 38, hitbox: { x: 30, y: 120, w: 75, h: 22 } },
      special1: {
        // Slipper throw: fast, low arc, modest damage
        startupFrames: 12,
        damage: 70,
        chipDamage: 10,
        hitstun: 20,
        knockback: 450,
        projectile: { speed: 1050, box: { x: 45, y: 110, w: 34, h: 18 }, lifetime: 110 }
      },
      special2: {
        // Shopping-bag ram: armoured shoulder charge
        startupFrames: 10,
        activeFrames: 12,
        damage: 105,
        hitLevel: "MID",
        hitbox: { x: 15, y: 70, w: 60, h: 80 },
        dash: { speed: 1250 },
        launch: { vx: 500, vy: 900 }
      },
      special3: {
        // Pension Plop: hop up, land bottom-first on whoever is in front
        startupFrames: 6,
        activeFrames: 60,
        recoveryFrames: 14,
        damage: 115,
        chipDamage: 14,
        hitstun: 0,
        blockstun: 18,
        knockback: 300,
        hitLevel: "HIGH",
        hitbox: { x: 0, y: -10, w: 85, h: 70 },
        knockdown: true,
        launch: { vx: 200, vy: 700 },
        rise: 1400,
        invulnFrames: 0,
        hitstop: 10,
        cancelableInto: []
      }
    }),
    specials: [
      { move: "special1", motion: ["D", "F"], button: Btn.HP },
      // Slipper
      { move: "special2", motion: ["B", "F"], button: Btn.HP },
      // Bag ram
      { move: "special3", motion: ["D", "N", "D"], button: Btn.LP }
      // Pension Plop
    ],
    finishers: [
      { motion: ["F", "B", "F"], button: Btn.HP, range: 200, name: "\u041A\u0430\u043F\u0435\u0446\u044C-\u0432\u0435\u043B\u0435\u0442\u0435\u043D\u044C", kind: "slipper" },
      { motion: ["D", "N", "D", "B"], button: Btn.LK, range: 220, name: "\u0421\u0435\u043B\u0444\u0456 \u043D\u0430 \u043F\u0430\u043C\u2019\u044F\u0442\u044C", kind: "selfie" },
      { motion: ["B", "F", "B"], button: Btn.HK, range: 120, name: "\u0414\u0437\u0432\u0456\u043D\u043E\u043A \u0437\u0434\u0430\u043B\u0435\u043A\u0443", kind: "kick" }
    ]
  }
};
var ARCH = {
  zoner: {
    special1: { startupFrames: 12, damage: 80, projectile: { speed: 1e3, box: { x: 50, y: 118, w: 38, h: 28 }, lifetime: 120 } },
    hp: { damage: 55 }
  },
  rush: {
    special2: { startupFrames: 6, activeFrames: 16, damage: 95, dash: { speed: 1500 } },
    lp: { recoveryFrames: 7 },
    special1: { startupFrames: 16, damage: 75, projectile: { speed: 850, box: { x: 50, y: 118, w: 34, h: 26 }, lifetime: 110 } }
  },
  grappler: {
    throw: { damage: 150, throwRange: 90 },
    hp: { startupFrames: 8, damage: 72, knockback: 750, hitbox: { x: 30, y: 120, w: 90, h: 30 } },
    special1: { startupFrames: 18, damage: 85, projectile: { speed: 750, box: { x: 50, y: 100, w: 46, h: 40 }, lifetime: 120 } },
    special2: { startupFrames: 10, activeFrames: 12, damage: 115, hitbox: { x: 15, y: 60, w: 65, h: 100 }, dash: { speed: 1200 }, launch: { vx: 550, vy: 900 } }
  },
  tricky: {
    special1: { startupFrames: 14, damage: 40, chipDamage: 0, hitstun: 0, knockback: 0, projectile: { speed: 750, box: { x: 50, y: 115, w: 36, h: 36 }, lifetime: 140, freezeFrames: 55 } },
    special2: { startupFrames: 6, activeFrames: 16, damage: 85, hitLevel: "LOW", hitbox: { x: 10, y: 0, w: 80, h: 40 }, dash: { speed: 1300 }, launch: { vx: 200, vy: 700 } }
  }
};
var S3 = {
  rise: {},
  spike: {
    startupFrames: 18,
    activeFrames: 6,
    recoveryFrames: 22,
    invulnFrames: 0,
    rise: 0,
    damage: 95,
    chipDamage: 12,
    blockstun: 16,
    knockback: 200,
    hitstop: 8,
    hitLevel: "MID",
    hitbox: { x: 120, y: 0, w: 80, h: 120 },
    launch: { vx: 150, vy: 1500 }
  },
  plop: {
    startupFrames: 6,
    activeFrames: 60,
    recoveryFrames: 14,
    damage: 115,
    chipDamage: 14,
    hitstun: 0,
    blockstun: 18,
    knockback: 300,
    hitLevel: "HIGH",
    hitbox: { x: 0, y: -10, w: 85, h: 70 },
    knockdown: true,
    launch: { vx: 200, vy: 700 },
    rise: 1400,
    invulnFrames: 0,
    hitstop: 10
  }
};
var STD_M = [["D", "F"], Btn.HP, ["B", "F"], Btn.LK, ["F", "D", "DF"], Btn.HP];
var SELFIE = { motion: ["D", "N", "D", "B"], button: Btn.LK, range: 220, name: "\u0421\u0435\u043B\u0444\u0456 \u043D\u0430 \u043F\u0430\u043C\u2019\u044F\u0442\u044C", kind: "selfie" };
var CALL = { motion: ["B", "F", "B"], button: Btn.HK, range: 120, name: "\u0414\u0437\u0432\u0456\u043D\u043E\u043A \u0437\u0434\u0430\u043B\u0435\u043A\u0443", kind: "kick" };
function worker(w) {
  const sp = w.speed ?? 0;
  const merged = { ...ARCH[w.arch] };
  merged.special3 = { ...S3[w.s3] };
  for (const k of Object.keys(w.over ?? {})) merged[k] = { ...merged[k] ?? {}, ...w.over[k] };
  const m = w.m ?? STD_M;
  return {
    id: w.id,
    name: w.name,
    maxHealth: w.hp ?? (w.arch === "grappler" ? 1080 : 1e3),
    walkFwd: 330 + sp * 30,
    walkBack: 270 + sp * 25,
    jumpVy: 1750 + sp * 30,
    jumpVx: 430 + sp * 20,
    pushbox: PUSH,
    hurtbox: { stand: STAND, crouch: CROUCH, air: AIR },
    moves: normals(merged),
    specials: [
      { move: "special1", motion: m[0], button: m[1] },
      { move: "special2", motion: m[2], button: m[3] },
      { move: "special3", motion: m[4], button: m[5] }
    ],
    finishers: [w.fin, SELFIE, CALL]
  };
}
var DROP = (name, object, motion = ["F", "N", "F", "D"], button = Btn.HP) => ({ motion, button, range: 180, name, kind: "drop", object });
var WORKERS = [
  { id: "master", name: "\u041C\u0430\u0439\u0441\u0442\u0435\u0440", arch: "grappler", s3: "spike", fin: DROP("\u042F\u0449\u0438\u043A \u0437 \u0456\u043D\u0441\u0442\u0440\u0443\u043C\u0435\u043D\u0442\u043E\u043C", "toolbox") },
  {
    id: "solder",
    name: "\u041F\u0430\u044F\u043B\u044C\u043D\u0438\u043A",
    arch: "zoner",
    speed: 1,
    s3: "spike",
    m: [["D", "F"], Btn.LP, ["B", "F"], Btn.LK, ["D", "N", "D"], Btn.HK],
    fin: { motion: ["F", "N", "F", "D"], button: Btn.HP, range: 150, name: "\u041A\u043E\u0440\u043E\u0442\u043A\u0435 \u0437\u0430\u043C\u0438\u043A\u0430\u043D\u043D\u044F", kind: "zap" }
  },
  {
    id: "librarian",
    name: "\u0411\u0456\u0431\u043B\u0456\u043E\u0442\u0435\u043A\u0430\u0440\u043A\u0430",
    arch: "tricky",
    s3: "spike",
    m: [["D", "F"], Btn.LP, ["D", "B"], Btn.LK, ["D", "N", "D"], Btn.HK],
    fin: DROP("\u0428\u0430\u0444\u0430 \u0435\u043D\u0446\u0438\u043A\u043B\u043E\u043F\u0435\u0434\u0456\u0439", "bookcase")
  },
  {
    id: "welder",
    name: "\u0417\u0432\u0430\u0440\u043D\u0438\u043A",
    arch: "zoner",
    s3: "rise",
    fin: { motion: ["F", "N", "F", "D"], button: Btn.HP, range: 140, name: "\u0428\u043E\u0432 \u043D\u0430\u0437\u0430\u0432\u0436\u0434\u0438", kind: "burn" }
  },
  {
    id: "sergeant",
    name: "\u0421\u0442\u0430\u0440\u0448\u0438\u043D\u0430",
    arch: "rush",
    hp: 1050,
    s3: "plop",
    m: [["D", "F"], Btn.HP, ["B", "F"], Btn.HP, ["D", "N", "D"], Btn.LP],
    fin: DROP("\u041D\u0430\u0440\u044F\u0434 \u043F\u043E\u0437\u0430 \u0447\u0435\u0440\u0433\u043E\u044E", "crate")
  },
  {
    id: "sparky",
    name: "\u0415\u043B\u0435\u043A\u0442\u0440\u0438\u043A",
    arch: "zoner",
    speed: 1,
    s3: "rise",
    fin: { motion: ["D", "F", "D"], button: Btn.LK, range: 160, name: "\u0424\u0430\u0437\u0430-\u043D\u0443\u043B\u044C", kind: "zap" }
  },
  {
    id: "stacker",
    name: "\u041A\u043E\u043C\u0456\u0440\u043D\u0438\u043A",
    arch: "grappler",
    hp: 1120,
    speed: -1,
    s3: "plop",
    m: [["D", "F"], Btn.HP, ["B", "F"], Btn.HP, ["D", "N", "D"], Btn.LP],
    fin: DROP("\u041F\u0430\u043B\u0435\u0442\u0430 \u0446\u0443\u043A\u0440\u0443", "pallet")
  },
  {
    id: "inspector",
    name: "\u041E\u0422\u041A",
    arch: "tricky",
    speed: 1,
    s3: "spike",
    m: [["D", "F"], Btn.LP, ["D", "B"], Btn.LK, ["D", "N", "D"], Btn.HK],
    fin: DROP("\u0428\u0442\u0430\u043C\u043F \xAB\u0411\u0420\u0410\u041A\xBB", "stamp", ["D", "F", "D"], Btn.LK)
  },
  {
    id: "cleaner",
    name: "\u041F\u0440\u0438\u0431\u0438\u0440\u0430\u043B\u044C\u043D\u0438\u0446\u044F",
    arch: "tricky",
    s3: "plop",
    m: [["D", "F"], Btn.HP, ["D", "B"], Btn.LK, ["D", "N", "D"], Btn.LP],
    fin: DROP("\u0412\u0456\u0434\u0440\u043E \u0437 \u0433\u0430\u043D\u0447\u0456\u0440\u043A\u043E\u044E", "bucket", ["F", "B", "F"], Btn.HP)
  },
  {
    id: "drone",
    name: "\u0414\u0440\u043E\u043D\u0449\u0438\u043A",
    arch: "zoner",
    speed: 1,
    s3: "rise",
    over: { special1: { startupFrames: 10, projectile: { speed: 1150, box: { x: 50, y: 150, w: 40, h: 26 }, lifetime: 110 } } },
    fin: DROP("\u0421\u043A\u0438\u0434 \u0437 \u0434\u0440\u043E\u043D\u0430", "grenade", ["B", "F", "D"], Btn.HP)
  },
  {
    id: "cook",
    name: "\u041A\u0443\u0445\u0430\u0440\u043A\u0430",
    arch: "grappler",
    s3: "plop",
    m: [["D", "F"], Btn.HP, ["B", "F"], Btn.HP, ["D", "N", "D"], Btn.LP],
    fin: DROP("\u041A\u0430\u0441\u0442\u0440\u0443\u043B\u044F \u0431\u043E\u0440\u0449\u0443", "pot")
  },
  {
    id: "guard",
    name: "\u0412\u0430\u0445\u0442\u0435\u0440",
    arch: "rush",
    hp: 1040,
    speed: -1,
    s3: "spike",
    m: [["D", "F"], Btn.HP, ["B", "F"], Btn.LK, ["D", "N", "D"], Btn.HK],
    fin: DROP("\u0422\u0443\u0440\u043D\u0456\u043A\u0435\u0442", "turnstile")
  }
];
for (const w of WORKERS) FIGHTERS[w.id] = worker(w);
var FIGHTER_IDS = Object.keys(FIGHTERS);

// ../shared/src/protocol.ts
var ROOM_CAPACITY = 8;
var RECONNECT_WINDOW_MS = 15e3;
var AVATAR_MAX_CHARS = 48e3;
var ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var BIN_INPUT = 1;
function decodeInputs(data) {
  const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (u8.byteLength < 8) return null;
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  if (dv.getUint8(0) !== BIN_INPUT) return null;
  const slot = dv.getUint8(1);
  if (slot !== 0 && slot !== 1) return null;
  const count = dv.getUint16(6, true);
  if (u8.byteLength < 8 + count * 2) return null;
  const bits = [];
  for (let i = 0; i < count; i++) bits.push(dv.getUint16(8 + i * 2, true));
  return { slot, start: dv.getUint32(2, true), bits };
}
function delayForRtt(rttMs) {
  return Math.max(2, Math.min(7, Math.ceil(rttMs / 2 / (1e3 / 60)) + 1));
}
function randomRoomCode(rand = Math.random) {
  let s = "";
  for (let i = 0; i < 4; i++) s += ROOM_CODE_ALPHABET[Math.floor(rand() * ROOM_CODE_ALPHABET.length)];
  return s;
}
function normalizeRoomCode(s) {
  const c = s.trim().toUpperCase();
  return /^[A-Z0-9]{4}$/.test(c) ? c : null;
}
function validAvatar(a) {
  if (typeof a !== "string" || a.length > AVATAR_MAX_CHARS) return null;
  return /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(a) ? a : null;
}

// src/room.ts
var defaultClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h),
  random: Math.random
};
var INTERMISSION_MS = 3500;
var Room = class {
  constructor(code, clock2 = defaultClock) {
    this.code = code;
    this.clock = clock2;
    this.lastActivity = clock2.now();
  }
  code;
  clock;
  members = /* @__PURE__ */ new Map();
  phase = "lobby";
  mode = "tournament";
  bracket = null;
  queue = [];
  champion = null;
  match = null;
  matchCounter = 0;
  timers = /* @__PURE__ */ new Set();
  forfeitTimer = null;
  lastActivity = 0;
  get empty() {
    return [...this.members.values()].every((m) => !m.conn);
  }
  // ───────────── connection lifecycle ─────────────
  /** Returns false if the hello was rejected. */
  join(conn, msg) {
    this.lastActivity = this.clock.now();
    const pid = String(msg.pid).slice(0, 40) || `p${Math.floor(this.clock.random() * 1e9)}`;
    let m = this.members.get(pid);
    if (!m) {
      const online = [...this.members.values()].filter((x) => x.conn || this.inCurrentMatch(x.id));
      if (online.length >= ROOM_CAPACITY) {
        this.prune();
        if ([...this.members.values()].filter((x) => x.conn || this.inCurrentMatch(x.id)).length >= ROOM_CAPACITY) {
          conn.sendText(JSON.stringify({ t: "error", code: "full", msg: "\u041A\u0456\u043C\u043D\u0430\u0442\u0430 \u0437\u0430\u043F\u043E\u0432\u043D\u0435\u043D\u0430 (8/8)" }));
          conn.close(4e3, "full");
          return false;
        }
      }
      m = {
        id: pid,
        name: cleanName(msg.name),
        char: validChar(msg.char),
        host: false,
        online: true,
        wins: 0,
        conn,
        rtt: 80,
        leftAt: 0,
        joinedAt: this.clock.now(),
        avatar: validAvatar(msg.avatar)
      };
      this.members.set(pid, m);
    } else {
      m.conn?.close(4001, "replaced");
      m.conn = conn;
      m.online = true;
      m.name = cleanName(msg.name) || m.name;
      if (msg.avatar !== void 0) m.avatar = validAvatar(msg.avatar);
    }
    this.ensureHost();
    this.send(m, { t: "welcome", you: m.id, room: this.snapshot() });
    for (const o of this.members.values()) if (o.avatar && o !== m) this.send(m, { t: "avatar", id: o.id, avatar: o.avatar });
    if (m.avatar) {
      for (const o of this.members.values()) if (o !== m) this.send(o, { t: "avatar", id: m.id, avatar: m.avatar });
    }
    if (this.match && this.phase === "match") {
      this.send(m, this.match.start);
      const { log } = this.match;
      for (const slot of [0, 1]) {
        for (let i = 0; i < log[slot].length; i += 600) {
          conn.sendBin(encodeLog(slot, i + 1, log[slot].slice(i, i + 600)));
        }
      }
      if (this.inCurrentMatch(m.id) && this.forfeitTimer) {
        this.clock.clearTimeout(this.forfeitTimer);
        this.forfeitTimer = null;
      }
    }
    this.broadcastRoom();
    return true;
  }
  leave(conn) {
    const m = this.memberByConn(conn);
    if (!m) return;
    m.conn = null;
    m.online = false;
    m.leftAt = this.clock.now();
    if (this.match && this.inCurrentMatch(m.id) && this.phase === "match") {
      this.broadcast({ t: "peer", id: m.id, online: false });
      this.forfeitTimer = this.later(() => this.forfeit(m.id), RECONNECT_WINDOW_MS);
    } else if (this.phase === "lobby" || this.phase === "results") {
      this.members.delete(m.id);
    }
    this.ensureHost();
    this.broadcastRoom();
  }
  onText(conn, raw) {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }
    if (!msg || typeof msg !== "object") return;
    this.lastActivity = this.clock.now();
    if (msg.t === "hello") {
      this.join(conn, msg);
      return;
    }
    const m = this.memberByConn(conn);
    if (!m) return;
    switch (msg.t) {
      case "ping":
        this.send(m, { t: "pong", c: msg.c });
        break;
      case "rtt":
        m.rtt = Math.max(1, Math.min(1e3, Number(msg.ms) || 80));
        break;
      case "pick":
        m.char = validChar(msg.char);
        this.broadcastRoom();
        break;
      case "name":
        m.name = cleanName(msg.name) || m.name;
        this.broadcastRoom();
        break;
      case "avatar": {
        m.avatar = msg.avatar === null ? null : validAvatar(msg.avatar);
        for (const o of this.members.values()) if (o !== m) this.send(o, { t: "avatar", id: m.id, avatar: m.avatar });
        break;
      }
      case "mode":
        if (m.host && this.phase === "lobby" && (msg.mode === "tournament" || msg.mode === "koth")) {
          this.mode = msg.mode;
          this.broadcastRoom();
        }
        break;
      case "start":
        if (m.host) this.startSession();
        break;
      case "toLobby":
        if (m.host && this.phase !== "match") this.resetToLobby();
        break;
      case "kick": {
        const target = this.members.get(msg.id);
        if (m.host && target && target.id !== m.id && !this.inCurrentMatch(target.id)) {
          this.send(target, { t: "error", code: "kicked", msg: "\u0422\u0435\u0431\u0435 \u0432\u0438\u0434\u0430\u043B\u0438\u043B\u0438 \u0437 \u043A\u0456\u043C\u043D\u0430\u0442\u0438" });
          target.conn?.close(4002, "kicked");
          this.members.delete(target.id);
          this.broadcastRoom();
        }
        break;
      }
      case "hash":
        this.onHash(m, msg);
        break;
      case "result":
        this.onResult(m, msg);
        break;
    }
  }
  onBinary(conn, data) {
    const m = this.memberByConn(conn);
    const lm = this.match;
    if (!m || !lm || this.phase !== "match") return;
    const slot = m.id === lm.p1 ? 0 : m.id === lm.p2 ? 1 : -1;
    const pkt = decodeInputs(data);
    if (slot === -1 || !pkt || pkt.slot !== slot) return;
    const log = lm.log[slot];
    const expected = log.length + 1;
    if (pkt.start > expected || pkt.start + pkt.bits.length <= expected) return;
    const fresh = pkt.bits.slice(expected - pkt.start);
    log.push(...fresh);
    if (log.length > 60 * 60 * 15) return;
    const out = encodeLog(slot, expected, fresh);
    for (const other of this.members.values()) if (other !== m && other.conn) other.conn.sendBin(out);
  }
  // ───────────── session flow ─────────────
  players() {
    return [...this.members.values()].filter((m) => m.conn).sort((a, b) => a.joinedAt - b.joinedAt);
  }
  startSession() {
    if (this.phase !== "lobby" && this.phase !== "results") return;
    const ps = this.players();
    if (ps.length < 2) return;
    this.champion = null;
    if (this.mode === "tournament") {
      this.bracket = buildBracket(shuffle(ps.map((p) => p.id), () => this.clock.random()));
      this.queue = [];
    } else {
      this.bracket = null;
      this.queue = ps.map((p) => p.id);
    }
    this.scheduleNext();
  }
  scheduleNext() {
    const next = this.nextPairing();
    if (!next) {
      this.phase = "results";
      this.match = null;
      this.broadcastRoom();
      return;
    }
    this.phase = "intermission";
    this.broadcastRoom();
    this.later(() => this.beginMatch(next.p1, next.p2, next.ref), INTERMISSION_MS);
  }
  nextPairing() {
    if (this.mode === "tournament" && this.bracket) {
      advanceByes(this.bracket, (id) => this.isPresent(id));
      for (let r = 0; r < this.bracket.length; r++) {
        const round = this.bracket[r];
        for (let i = 0; i < round.length; i++) {
          const bm = round[i];
          if (!bm.winner && bm.a && bm.b) return { p1: bm.a, p2: bm.b, ref: { round: r, idx: i } };
        }
      }
      const final = this.bracket[this.bracket.length - 1][0];
      this.champion = final.winner;
      return null;
    }
    this.queue = this.queue.filter((id) => this.isPresent(id));
    for (const p of this.players()) if (!this.queue.includes(p.id)) this.queue.push(p.id);
    if (this.queue.length < 2) {
      this.champion = this.queue[0] ?? null;
      return null;
    }
    return { p1: this.queue[0], p2: this.queue[1], ref: null };
  }
  beginMatch(p1, p2, ref) {
    const a = this.members.get(p1), b = this.members.get(p2);
    if (!a?.conn || !b?.conn) {
      const gone = !a?.conn ? p1 : p2;
      this.resolve(ref, p1, p2, gone === p1 ? p2 : p1);
      this.scheduleNext();
      return;
    }
    const id = ++this.matchCounter;
    const start = {
      t: "matchStart",
      matchId: id,
      p1,
      p2,
      chars: [a.char, b.char],
      seed: Math.floor(this.clock.random() * 2 ** 31),
      delay: delayForRtt(Math.max(a.rtt, b.rtt))
    };
    this.match = { id, p1, p2, start, log: [[], []], hashes: /* @__PURE__ */ new Map(), reported: /* @__PURE__ */ new Map(), bracketRef: ref };
    this.phase = "match";
    this.broadcastRoom();
    this.broadcast(start);
  }
  onHash(m, msg) {
    const lm = this.match;
    if (!lm || msg.matchId !== lm.id || m.id !== lm.p1 && m.id !== lm.p2) return;
    const key = msg.f;
    const prev = lm.hashes.get(key);
    if (prev === void 0) lm.hashes.set(key, msg.h);
    else {
      if (prev !== msg.h) this.broadcast({ t: "desync", matchId: lm.id, f: key });
      lm.hashes.delete(key);
    }
  }
  onResult(m, msg) {
    const lm = this.match;
    if (!lm || msg.matchId !== lm.id) return;
    if (m.id !== lm.p1 && m.id !== lm.p2) return;
    lm.reported.set(m.id, msg.winner);
    const other = m.id === lm.p1 ? lm.p2 : lm.p1;
    const otherOnline = !!this.members.get(other)?.conn;
    const agreed = lm.reported.size === 2 ? [...lm.reported.values()][0] === [...lm.reported.values()][1] : !otherOnline;
    if (lm.reported.size < 2 && otherOnline) return;
    const w = agreed ? msg.winner : lm.reported.get(lm.p1);
    const winnerId = w === "draw" ? null : w === 0 ? lm.p1 : lm.p2;
    this.finishMatch(winnerId, false);
  }
  forfeit(goneId) {
    const lm = this.match;
    this.forfeitTimer = null;
    if (!lm || this.phase !== "match") return;
    const winner = goneId === lm.p1 ? lm.p2 : lm.p1;
    this.finishMatch(winner, true);
    const gone = this.members.get(goneId);
    if (gone && !gone.conn) this.members.delete(goneId);
  }
  finishMatch(winnerId, forfeit) {
    const lm = this.match;
    if (this.forfeitTimer) {
      this.clock.clearTimeout(this.forfeitTimer);
      this.forfeitTimer = null;
    }
    if (winnerId) {
      const w = this.members.get(winnerId);
      if (w) w.wins++;
    }
    this.broadcast({ t: "matchEnd", matchId: lm.id, winner: winnerId, forfeit });
    if (winnerId) this.resolve(lm.bracketRef, lm.p1, lm.p2, winnerId);
    else if (this.mode === "koth") this.resolve(null, lm.p1, lm.p2, lm.p1);
    this.match = null;
    for (const m of [...this.members.values()]) if (!m.conn && m.id !== winnerId) this.members.delete(m.id);
    this.later(() => this.scheduleNext(), 2500);
  }
  resolve(ref, p1, p2, winner) {
    if (this.mode === "tournament" && this.bracket && ref) {
      const bm = this.bracket[ref.round][ref.idx];
      bm.winner = winner;
      const next = this.bracket[ref.round + 1];
      if (next) {
        const slot = next[ref.idx >> 1];
        if (ref.idx % 2 === 0) slot.a = winner;
        else slot.b = winner;
      }
    } else if (this.mode === "koth") {
      const loser = winner === p1 ? p2 : p1;
      this.queue = [winner, ...this.queue.filter((id) => id !== winner && id !== loser), loser];
    }
  }
  resetToLobby() {
    this.phase = "lobby";
    this.bracket = null;
    this.queue = [];
    this.match = null;
    this.champion = null;
    this.broadcastRoom();
  }
  // ───────────── helpers ─────────────
  isPresent(id) {
    return !!this.members.get(id)?.conn;
  }
  inCurrentMatch(id) {
    return !!this.match && (this.match.p1 === id || this.match.p2 === id);
  }
  memberByConn(conn) {
    for (const m of this.members.values()) if (m.conn === conn) return m;
    return void 0;
  }
  ensureHost() {
    const hasHost = [...this.members.values()].some((m) => m.host && m.conn);
    if (hasHost) return;
    for (const m of this.members.values()) m.host = false;
    const first = this.players()[0];
    if (first) first.host = true;
  }
  prune() {
    for (const m of [...this.members.values()]) if (!m.conn && !this.inCurrentMatch(m.id)) this.members.delete(m.id);
  }
  snapshot() {
    return {
      code: this.code,
      phase: this.phase,
      mode: this.mode,
      members: [...this.members.values()].sort((a, b) => a.joinedAt - b.joinedAt).map(({ id, name, char, host, online, wins }) => ({ id, name, char, host, online, wins })),
      bracket: this.bracket,
      queue: this.queue,
      current: this.match ? { p1: this.match.p1, p2: this.match.p2 } : null,
      champion: this.champion,
      matchNo: this.matchCounter
    };
  }
  send(m, msg) {
    m.conn?.sendText(JSON.stringify(msg));
  }
  broadcast(msg) {
    const s = JSON.stringify(msg);
    for (const m of this.members.values()) m.conn?.sendText(s);
  }
  broadcastRoom() {
    this.broadcast({ t: "room", room: this.snapshot() });
  }
  later(fn, ms) {
    const h = this.clock.setTimeout(() => {
      this.timers.delete(h);
      fn();
    }, ms);
    this.timers.add(h);
    return h;
  }
  dispose() {
    for (const h of this.timers) this.clock.clearTimeout(h);
    this.timers.clear();
  }
};
function buildBracket(ids) {
  let size = 2;
  while (size < ids.length) size *= 2;
  const first = [];
  const half = size / 2;
  for (let i = 0; i < half; i++) first.push({ a: ids[i] ?? null, b: ids[i + half] ?? null, winner: null });
  const rounds = [first];
  let n = half;
  while (n > 1) {
    n /= 2;
    rounds.push(Array.from({ length: n }, () => ({ a: null, b: null, winner: null })));
  }
  return rounds;
}
function advanceByes(br, present) {
  for (let r = 0; r < br.length; r++) {
    const prevDone = r === 0 || br[r - 1].every((m) => m.winner || !m.a && !m.b);
    br[r].forEach((m, i) => {
      if (m.winner) return;
      const aOk = m.a && present(m.a), bOk = m.b && present(m.b);
      let w = null;
      if (r === 0 || prevDone) {
        if (m.a && !m.b) w = m.a;
        else if (!m.a && m.b) w = m.b;
      }
      if (m.a && m.b && aOk && !bOk) w = m.a;
      if (m.a && m.b && !aOk && bOk) w = m.b;
      if (w) {
        m.winner = w;
        const next = br[r + 1];
        if (next) {
          const s = next[i >> 1];
          if (i % 2 === 0) s.a = w;
          else s.b = w;
        }
      }
    });
  }
}
function shuffle(a, rand) {
  const r = [...a];
  for (let i = r.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [r[i], r[j]] = [r[j], r[i]];
  }
  return r;
}
function cleanName(n) {
  return String(n ?? "").replace(/[<>\n\r\t]/g, "").trim().slice(0, 16) || "\u0413\u0440\u0430\u0432\u0435\u0446\u044C";
}
function validChar(c) {
  return FIGHTER_IDS.includes(String(c)) ? String(c) : FIGHTER_IDS[0];
}
function encodeLog(slot, start, bits) {
  const buf = new Uint8Array(8 + bits.length * 2);
  const dv = new DataView(buf.buffer);
  dv.setUint8(0, 1);
  dv.setUint8(1, slot);
  dv.setUint32(2, start, true);
  dv.setUint16(6, bits.length, true);
  bits.forEach((b, i) => dv.setUint16(8 + i * 2, b, true));
  return buf;
}

// src/track.js
var enc = new TextEncoder();
async function uhash(id) {
  if (!id) return "";
  const h = await crypto.subtle.digest("SHA-256", enc.encode("bona-events:" + id));
  return [...new Uint8Array(h)].slice(0, 8).map((b) => b.toString(16).padStart(2, "0")).join("");
}
var src = (s) => String(s || "").replace(/^(ref|duel|live)_.*$/i, "$1").replace(/\d{5,}/g, "").slice(0, 32);
async function track(env, app, event, o = {}) {
  try {
    if (!env.EVENTS) return;
    const blobs = [app, event, await uhash(o.user), o.platform, o.country, src(o.source), o.detail].map((s) => String(s ?? "").slice(0, 96));
    env.EVENTS.writeDataPoint({ indexes: [app], blobs, doubles: [Number(o.value) || 0, o.ok === true ? 1 : o.ok === false ? 0 : -1] });
  } catch (e) {
  }
}
function initUser(initData) {
  try {
    const p = new URLSearchParams(initData || "");
    const u = JSON.parse(p.get("user") || "null");
    return { id: u && u.id, sp: p.get("start_param") || "" };
  } catch (e) {
    return { id: null, sp: "" };
  }
}
function withTracking(app, handler2, map) {
  return {
    ...handler2,
    async fetch(req, env, ctx) {
      const path = new URL(req.url).pathname;
      const watch = req.method === "POST" && (path === "/bot" || path.startsWith("/api/"));
      const copy = watch ? req.clone() : null;
      const res = await handler2.fetch(req, env, ctx);
      if (copy && res.status < 400 && env.EVENTS && ctx) {
        ctx.waitUntil((async () => {
          try {
            const body = await copy.json().catch(() => null);
            const country = req.cf && req.cf.country || "";
            for (const [ev, o] of (map(path, body || {}, req) || []).slice(0, 40)) await track(env, app, ev, { country, ...o });
          } catch (e) {
          }
        })());
      }
      return res;
    }
  };
}
function botEvents(body) {
  const m = body.message || body.edited_message;
  if (body.pre_checkout_query) return [];
  if (m && m.successful_payment) return [["donate", { user: m.from && m.from.id, platform: "bot", value: m.successful_payment.total_amount, detail: m.successful_payment.currency }]];
  if (m && typeof m.text === "string" && m.text.startsWith("/")) {
    const [cmd, arg] = m.text.split(/\s+/);
    const c = cmd.split("@")[0].slice(1, 24);
    return [[c === "start" ? "bot_start" : "bot_cmd", { user: m.from && m.from.id, platform: "bot", source: c === "start" ? (arg || "").replace(/[0-9a-f]{6,}$/i, "").slice(0, 24) : "", detail: c }]];
  }
  if (m) return [["bot_msg", { user: m.from && m.from.id, platform: "bot" }]];
  if (body.my_chat_member) {
    const s = body.my_chat_member.new_chat_member && body.my_chat_member.new_chat_member.status;
    return [[s === "kicked" ? "bot_blocked" : "bot_member", { user: body.my_chat_member.from && body.my_chat_member.from.id, platform: "bot", detail: s }]];
  }
  return [];
}

// src/worker.ts
var VERSION = "fight-1.0.0";
var enc2 = new TextEncoder();
var hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
var json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8" } });
var tg = async (env, method, body) => (await fetch(`${env.TG_API ?? "https://api.telegram.org"}/bot${env.BOT_TOKEN}/${method}`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify(body)
})).json();
var whSecret = async (env) => hex(await crypto.subtle.digest("SHA-256", enc2.encode("fight-webhook:" + env.BOT_TOKEN))).slice(0, 48);
var setupDone = null;
async function setup(env) {
  if (!env.BOT_TOKEN) return "";
  const me = await tg(env, "getMe", {});
  const wh = await tg(env, "setWebhook", {
    url: `${env.APP_URL}/bot`,
    secret_token: await whSecret(env),
    allowed_updates: ["message", "my_chat_member"]
  });
  if (!me.ok || !wh.ok) throw new Error("telegram setup failed: " + (wh.description ?? me.description));
  await tg(env, "setMyCommands", { commands: [
    { command: "start", description: "\u0412\u0456\u0434\u043A\u0440\u0438\u0442\u0438 \u0433\u0440\u0443" },
    { command: "room", description: "\u0421\u0442\u0432\u043E\u0440\u0438\u0442\u0438 \u043A\u0456\u043C\u043D\u0430\u0442\u0443 \u0434\u043B\u044F \u0434\u0440\u0443\u0437\u0456\u0432" },
    { command: "help", description: "\u042F\u043A \u0433\u0440\u0430\u0442\u0438" }
  ] });
  await tg(env, "setChatMenuButton", { menu_button: { type: "web_app", text: "\u0413\u0440\u0430\u0442\u0438", web_app: { url: env.APP_URL } } });
  await tg(env, "setMyShortDescription", { short_description: "\u0410\u0440\u043A\u0430\u0434\u043D\u0438\u0439 \u0444\u0430\u0439\u0442\u0438\u043D\u0433 1 \u043D\u0430 1 \u0443 \u0441\u0442\u0438\u043B\u0456 16-\u0431\u0456\u0442. \u0422\u0443\u0440\u043D\u0456\u0440\u0438 \u0434\u043E 8 \u0434\u0440\u0443\u0437\u0456\u0432." });
  await tg(env, "setMyDescription", { description: "Arena Rumble \u2014 \u043F\u0456\u043A\u0441\u0435\u043B\u044C\u043D\u0438\u0439 \u0444\u0430\u0439\u0442\u0438\u043D\u0433 \u043F\u0440\u043E\u0441\u0442\u043E \u0432 Telegram.\n\n\u2022 \u0431\u0456\u0439 \u043F\u0440\u043E\u0442\u0438 \u043A\u043E\u043C\u043F\u2019\u044E\u0442\u0435\u0440\u0430 (3 \u0440\u0456\u0432\u043D\u0456)\n\u2022 \u043A\u0456\u043C\u043D\u0430\u0442\u0438 \u0434\u043E 8 \u043B\u044E\u0434\u0435\u0439: \u0442\u0443\u0440\u043D\u0456\u0440 \u0430\u0431\u043E \xAB\u043F\u0435\u0440\u0435\u043C\u043E\u0436\u0435\u0446\u044C \u043B\u0438\u0448\u0430\u0454\u0442\u044C\u0441\u044F\xBB\n\u2022 \u0433\u043B\u044F\u0434\u0430\u0447\u0456 \u0431\u0430\u0447\u0430\u0442\u044C \u0431\u0456\u0439 \u043D\u0430\u0436\u0438\u0432\u043E\n\n\u041D\u0430\u0442\u0438\u0441\u043D\u0438 \xAB\u0413\u0440\u0430\u0442\u0438\xBB." });
  try {
    const photos = await tg(env, "getUserProfilePhotos", { user_id: me.result.id, limit: 1 });
    if (photos.ok && photos.result.total_count === 0 && env.ASSETS) {
      const img = await env.ASSETS.fetch(new Request(`${env.APP_URL}/assets/bot/avatar.jpg`));
      if (img.ok) {
        const form = new FormData();
        form.append("photo", JSON.stringify({ type: "static", photo: "attach://avatar" }));
        form.append("avatar", new Blob([await img.arrayBuffer()], { type: "image/jpeg" }), "avatar.jpg");
        await fetch(`${env.TG_API ?? "https://api.telegram.org"}/bot${env.BOT_TOKEN}/setMyProfilePhoto`, { method: "POST", body: form });
      }
    }
  } catch {
  }
  return me.result.username;
}
var boot = (env) => setupDone ?? (setupDone = setup(env).catch((e) => {
  setupDone = null;
  throw e;
}));
function playKeyboard(env, room, ref) {
  const q = new URLSearchParams();
  if (room) q.set("room", room);
  if (ref) q.set("ref", ref);
  const url = `${env.APP_URL}/${q.toString() ? `?${q}` : ""}`;
  return { inline_keyboard: [[{ text: room ? `\u2694\uFE0F \u0423\u0432\u0456\u0439\u0442\u0438 \u0432 \u043A\u0456\u043C\u043D\u0430\u0442\u0443 ${room}` : "\u2694\uFE0F \u0413\u0440\u0430\u0442\u0438", web_app: { url } }]] };
}
async function botUpdate(env, u, bot) {
  const m = u.message;
  if (!m?.text || !m.chat) return;
  const [cmdRaw, arg = ""] = String(m.text).trim().split(/\s+/);
  const cmd = cmdRaw.split("@")[0];
  const chat_id = m.chat.id;
  if (cmd === "/start") {
    const room = normalizeRoomCode(arg.slice(0, 4)) ?? void 0;
    await tg(env, "sendMessage", {
      chat_id,
      parse_mode: "HTML",
      text: room ? `\u0422\u0435\u0431\u0435 \u0437\u0430\u043F\u0440\u043E\u0441\u0438\u043B\u0438 \u0432 \u043A\u0456\u043C\u043D\u0430\u0442\u0443 <b>${room}</b>.` : "<b>Arena Rumble</b> \u2014 \u0430\u0440\u043A\u0430\u0434\u043D\u0438\u0439 \u0444\u0430\u0439\u0442\u0438\u043D\u0433 1 \u043D\u0430 1.\n\u0413\u0440\u0430\u0439 \u0437 \u043A\u043E\u043C\u043F\u2019\u044E\u0442\u0435\u0440\u043E\u043C \u0430\u0431\u043E \u0441\u0442\u0432\u043E\u0440\u0438 \u043A\u0456\u043C\u043D\u0430\u0442\u0443 \u0434\u043B\u044F \u0434\u0440\u0443\u0437\u0456\u0432 (/room).",
      reply_markup: playKeyboard(env, room, room ? void 0 : arg || void 0)
    });
  } else if (cmd === "/room") {
    const code = randomRoomCode();
    const share = `https://t.me/${bot}?startapp=${code}`;
    await tg(env, "sendMessage", {
      chat_id,
      parse_mode: "HTML",
      text: `\u041A\u0456\u043C\u043D\u0430\u0442\u0430 <b>${code}</b> (\u0434\u043E 8 \u043B\u044E\u0434\u0435\u0439).
\u041F\u0435\u0440\u0435\u0448\u043B\u0438 \u0434\u0440\u0443\u0437\u044F\u043C \u043F\u043E\u0441\u0438\u043B\u0430\u043D\u043D\u044F:
${share}

\u0430\u0431\u043E \u0441\u0430\u0439\u0442: ${env.APP_URL}/?room=${code}`,
      reply_markup: playKeyboard(env, code)
    });
  } else if (cmd === "/help") {
    await tg(env, "sendMessage", {
      chat_id,
      text: "\u041A\u0435\u0440\u0443\u0432\u0430\u043D\u043D\u044F: \u043B\u0456\u0432\u043E\u0440\u0443\u0447 \u0434\u0436\u043E\u0439\u0441\u0442\u0438\u043A, \u043F\u0440\u0430\u0432\u043E\u0440\u0443\u0447 HP/LP/HK/LK (\u0443\u0434\u0430\u0440\u0438), BLK (\u0431\u043B\u043E\u043A), SP (\u0441\u043F\u0435\u0446\u043F\u0440\u0438\u0439\u043E\u043C).\n\u0421\u043F\u0435\u0446\u043F\u0440\u0438\u0439\u043E\u043C\u0438 \u043A\u043B\u0430\u0441\u0438\u0447\u043D\u043E: \u0432\u043D\u0438\u0437\u2192\u0432\u043F\u0435\u0440\u0435\u0434 + \u0443\u0434\u0430\u0440.\n\u041D\u0438\u0437\u044C\u043A\u0456 \u0443\u0434\u0430\u0440\u0438 \u0431\u043B\u043E\u043A\u0443\u0439 \u043F\u0440\u0438\u0441\u0456\u0432\u0448\u0438 (BLK + \u0432\u043D\u0438\u0437).",
      reply_markup: playKeyboard(env)
    });
  }
}
var handler = {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const path = url.pathname;
    env = { ...env, APP_URL: env.APP_URL ?? url.origin };
    if (path === "/ws") {
      const code = normalizeRoomCode(url.searchParams.get("room") ?? "");
      if (!code) return new Response("bad room", { status: 400 });
      if (req.headers.get("Upgrade") !== "websocket") return new Response("expected websocket", { status: 426 });
      return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
    }
    if (path === "/health") {
      let bot = "", err = "";
      try {
        bot = await boot(env);
      } catch (e) {
        err = String(e);
      }
      return json({ ok: !err, version: VERSION, token: !!env.BOT_TOKEN, bot, error: err || void 0 });
    }
    if (path === "/bot" && req.method === "POST") {
      if (!env.BOT_TOKEN) return new Response("no token", { status: 503 });
      if ((req.headers.get("x-telegram-bot-api-secret-token") ?? "") !== await whSecret(env)) return new Response("forbidden", { status: 403 });
      const bot = await boot(env).catch(() => "mkfight_bot");
      await botUpdate(env, await req.json().catch(() => ({})), bot);
      return json({ ok: true });
    }
    if (path === "/api/events" && req.method === "POST") return json({ ok: true });
    if (env.BOT_TOKEN && !setupDone) ctx.waitUntil(boot(env).catch(() => {
    }));
    return env.ASSETS.fetch(req);
  }
};
var EVENT_WHITELIST = /* @__PURE__ */ new Set(["open", "match_ai", "match_ai_end", "room_join", "match_net", "match_net_end"]);
var mapFight = (path, b) => {
  if (path === "/bot") return botEvents(b);
  if (path !== "/api/events" || !Array.isArray(b.events)) return [];
  const u = initUser(String(b.initData ?? ""));
  const base = { user: u.id ?? b.uid, platform: b.initData ? "telegram" : "web", source: String(u.sp || b.ref || "").replace(/^[A-Z0-9]{4}_?/, "").slice(0, 24) };
  return b.events.slice(0, 20).filter((e) => EVENT_WHITELIST.has(e?.e)).map((e) => {
    const d = e.d ?? {};
    const detail = [d.char, d.diff, d.role].filter(Boolean).join(":");
    return [e.e, { ...base, detail, value: Number(d.win ?? d.finisher ?? 0) || 0, ok: e.e === "match_ai_end" ? d.win === 1 : void 0 }];
  });
};
var worker_default = withTracking("fight", handler, mapFight);
var clock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h),
  random: Math.random
};
var RoomDO = class {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }
  state;
  env;
  room = null;
  async fetch(req) {
    const url = new URL(req.url);
    const code = normalizeRoomCode(url.searchParams.get("room") ?? "") ?? "XXXX";
    if (!this.room) this.room = new Room(code, clock);
    const room = this.room;
    const pair = new WebSocketPair();
    const client = pair[0], server = pair[1];
    server.accept();
    const conn = {
      sendText: (s) => {
        try {
          server.send(s);
        } catch {
        }
      },
      sendBin: (b) => {
        try {
          server.send(b);
        } catch {
        }
      },
      close: (c, r) => {
        try {
          server.close(c ?? 1e3, r ?? "");
        } catch {
        }
      }
    };
    server.addEventListener("message", (ev) => {
      const d = ev.data;
      if (typeof d === "string") room.onText(conn, d);
      else room.onBinary(conn, new Uint8Array(d));
    });
    let left = false;
    const gone = () => {
      if (left) return;
      left = true;
      room.leave(conn);
      if (room.empty) setTimeout(() => {
        if (this.room === room && room.empty) {
          room.dispose();
          this.room = null;
        }
      }, 3e4);
    };
    server.addEventListener("close", gone);
    server.addEventListener("error", gone);
    return new Response(null, { status: 101, webSocket: client });
  }
};
export {
  RoomDO,
  worker_default as default
};
