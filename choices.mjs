const conversions = new Map([
  ["kg", ["g", 1000]], ["l", ["ml", 1000]],
]);
export const DEFAULT_PEOPLE = 4;
export const MAX_PEOPLE = 24;
export const scaleAmount = (amount, people, servings) => amount * people / (servings ?? DEFAULT_PEOPLE);

export function readChoices(encoded, recipes) {
  const result = new Map();
  for (const entry of encoded.split(",").slice(0, recipes.size)) {
    const [id, count, extra] = entry.split(":");
    const servings = Number(count);
    if (!extra && recipes.has(id) && /^\d{1,2}$/.test(count ?? "") && servings >= 1 && servings <= MAX_PEOPLE) {
      result.set(id, servings);
    }
  }
  return result;
}
export const encodeChoices = choices => [...choices].map(([id, count]) => `${id}:${count}`).join(",");
export function shoppingList(choices, recipes) {
  const totals = new Map();
  for (const [id, servings] of choices) {
    const recipe = recipes.get(id);
    if (!recipe) continue;
    for (const item of recipe.ingredients) {
      const unitName = item.unit.trim().toLowerCase();
      const [unit, factor] = conversions.get(unitName) ?? [unitName, 1];
      const key = item.name.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR") + "|" + unit;
      const row = totals.get(key) ?? {name: item.name, unit, amount: 0};
      row.amount += scaleAmount(item.amount * factor, servings, recipe.servings);
      totals.set(key, row);
    }
  }
  return [...totals.values()].sort((a,b) => a.name.localeCompare(b.name,"pt-BR") || a.unit.localeCompare(b.unit));
}
