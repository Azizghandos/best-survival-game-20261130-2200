// Inventory and crafting for Emberfall Vale. The inventory is deliberately
// small — five slots — so every choice about what to carry and what to build
// is visible in the HUD.
import { RECIPES, RECIPE_ORDER, FOOD } from './config.js';

export const ITEM_DEFS = {
  wood: { name: 'Wood', icon: '🪵', color: '#b07a3e' },
  stone: { name: 'Stone', icon: '🪨', color: '#9a9a92' },
  berry: { name: 'Berry', icon: '🫐', color: '#7a5fd0' },
  fiber: { name: 'Fiber', icon: '🌾', color: '#d8c25a' },
  meat: { name: 'Ember-meat', icon: '🍖', color: '#c25a3e' },
  cooked: { name: 'Roast', icon: '🍗', color: '#e08a3c' },
};
export const ITEM_ORDER = ['wood', 'stone', 'berry', 'fiber', 'meat', 'cooked'];

export function emptyInventory() {
  return { wood: 0, stone: 0, berry: 0, fiber: 0, meat: 0, cooked: 0 };
}

/** Can the inventory pay this recipe's cost? */
export function canAfford(inv, recipe) {
  return (inv.wood >= (recipe.wood || 0)) && (inv.stone >= (recipe.stone || 0)) && (inv.fiber >= (recipe.fiber || 0));
}

/** Pay a recipe's cost. Call only after canAfford. */
export function payRecipe(inv, recipe) {
  inv.wood -= recipe.wood || 0;
  inv.stone -= recipe.stone || 0;
  inv.fiber -= recipe.fiber || 0;
}

/** Recipe list in build-bar order, each with its affordability. */
export function buildList(inv) {
  return RECIPE_ORDER.map((key) => ({ key, ...RECIPES[key], afford: canAfford(inv, RECIPES[key]) }));
}

/** Eating: returns a message, or null when there is nothing to eat. */
export function eatBest(inv) {
  if (inv.cooked > 0) {
    inv.cooked -= 1;
    return { kind: 'cooked', ...FOOD.cooked };
  }
  if (inv.berry > 0) {
    inv.berry -= 1;
    return { kind: 'berry', ...FOOD.berry };
  }
  if (inv.meat > 0) {
    inv.meat -= 1;
    return { kind: 'meat', ...FOOD.meat };
  }
  return null;
}
