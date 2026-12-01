// Emberfall Vale — configuration. One place for every number the game runs on,
// so tuning never means hunting through the other files.
export const TILE = 32;
export const WORLD_W = 56; // tiles
export const WORLD_H = 40; // tiles

export const PLAYER_SPEED = 165; // px per second
export const PLAYER_RADIUS = 12;
export const GATHER_RANGE = 58; // px from player centre to a resource
export const GATHER_COOLDOWN = 0.35; // seconds between gather hits
export const BUILD_RANGE = 110; // px from player centre to place a building
export const SPEAR_RANGE = 78;
export const SPEAR_ARC = 1.9; // radians, about 109 degrees
export const SPEAR_DAMAGE = 15;
export const SPEAR_COOLDOWN = 0.45;

// Day cycle: one full day is DAY_SECONDS seconds of real time.
export const DAY_SECONDS = 96;
export const DUSK_SECONDS = 12;
export const NIGHT_SECONDS = 54;
export const CYCLE_SECONDS = DAY_SECONDS + DUSK_SECONDS + NIGHT_SECONDS;

export const HUNGER_DRAIN = 100 / 260; // hunger points per second
export const STARVE_DAMAGE = 2.2; // hp per second while hunger is 0
export const HEAL_WHEN_FED = 0.9; // hp per second while hunger is above 70

export const WOLF_SPEED = 98;
export const WOLF_HP = 30;
export const WOLF_BITE = 8;
export const WOLF_BITE_COOLDOWN = 1.0;
export const WOLF_COUNT_BASE = 2; // wolves on night 1, +1 each later night, capped
export const WOLF_COUNT_CAP = 6;
export const FIRE_KEEP_OUT = 168; // wolves will not step inside a campfire's light

export const FIRE_LIGHT_RADIUS = 175;
export const TORCH_LIGHT_RADIUS = 95;
export const PLAYER_LIGHT_RADIUS = 46; // faint glow the player carries at night

export const RECIPES = {
  campfire: { name: 'Campfire', key: '1', wood: 5, stone: 3, fiber: 0, light: FIRE_LIGHT_RADIUS },
  fence: { name: 'Spike Fence', key: '2', wood: 4, stone: 0, fiber: 2, hp: 30 },
  torch: { name: 'Torch', key: '3', wood: 2, stone: 0, fiber: 1, light: TORCH_LIGHT_RADIUS },
};
export const RECIPE_ORDER = ['campfire', 'fence', 'torch'];

export const FOOD = {
  berry: { hunger: 18, hp: 4 },
  meat: { hunger: 12, hp: -5 }, // raw ember-meat: filling but rough
  cooked: { hunger: 45, hp: 8 }, // cooked at a campfire with C
};

// Tile ids used by world.js.
export const T = {
  GRASS: 0,
  GRASS2: 1,
  WATER: 2,
  FLOWER: 3,
  CLEARING: 4,
};

export const RESOURCE_KINDS = {
  tree: { hp: 3, yields: { wood: 2 }, name: 'Pine' },
  oak: { hp: 3, yields: { wood: 2, fiber: 1 }, name: 'Oak' },
  rock: { hp: 3, yields: { stone: 2 }, name: 'Rock' },
  bush: { hp: 2, yields: { berry: 3 }, name: 'Berry Bush' },
  tuft: { hp: 1, yields: { fiber: 1 }, name: 'Flax Tuft' },
};
