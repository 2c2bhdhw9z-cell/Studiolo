// Unit tables for Reckoner's converter. Each unit: [id, name, factor to the base unit, kind?].
// Temperature uses formulas instead of factors. Pure module.
export const CATEGORIES = [
  { id: 'length', label: 'Length', units: [
    ['mm', 'millimetres', 0.001], ['cm', 'centimetres', 0.01], ['m', 'metres', 1], ['km', 'kilometres', 1000],
    ['in', 'inches', 0.0254], ['ft', 'feet', 0.3048], ['yd', 'yards', 0.9144], ['mi', 'miles', 1609.344], ['nmi', 'nautical miles', 1852],
  ] },
  { id: 'mass', label: 'Mass', units: [
    ['mg', 'milligrams', 1e-6], ['g', 'grams', 0.001], ['kg', 'kilograms', 1], ['t', 'tonnes', 1000],
    ['oz', 'ounces', 0.028349523125], ['lb', 'pounds', 0.45359237], ['st', 'stone', 6.35029318],
  ] },
  { id: 'volume', label: 'Volume', units: [
    ['ml', 'millilitres', 0.001], ['l', 'litres', 1], ['m3', 'cubic metres', 1000],
    ['tsp', 'US teaspoons', 0.00492892159375], ['tbsp', 'US tablespoons', 0.01478676478125], ['floz', 'US fluid ounces', 0.0295735295625],
    ['cup', 'US cups', 0.2365882365], ['gal', 'US gallons', 3.785411784], ['pt', 'imperial pints', 0.56826125], ['impgal', 'imperial gallons', 4.54609],
  ] },
  { id: 'temperature', label: 'Temperature', units: [['C', 'degrees Celsius', null], ['F', 'degrees Fahrenheit', null], ['K', 'kelvins', null]] },
  { id: 'area', label: 'Area', units: [
    ['mm2', 'square millimetres', 1e-6], ['cm2', 'square centimetres', 1e-4], ['m2', 'square metres', 1], ['ha', 'hectares', 1e4], ['km2', 'square kilometres', 1e6],
    ['in2', 'square inches', 0.00064516], ['ft2', 'square feet', 0.09290304], ['ac', 'acres', 4046.8564224], ['mi2', 'square miles', 2589988.110336],
  ] },
  { id: 'speed', label: 'Speed', units: [
    ['ms', 'metres per second', 1], ['kmh', 'kilometres per hour', 1 / 3.6], ['mph', 'miles per hour', 0.44704], ['kn', 'knots', 1852 / 3600], ['fts', 'feet per second', 0.3048],
  ] },
  // Florentine measures, as given in the 19th-century metric conversion tables of Tuscany.
  { id: 'renaissance', label: 'Renaissance', units: [
    ['braccio', 'braccia fiorentine a panno', 0.583626, 'length', 'The Florentine cloth ell, the measure of the wool and silk guilds and of Florentine painters and architects: 0.5836 m.'],
    ['bracciot', 'braccia da terra', 0.5512, 'length', 'The land ell, for fields and roads: 0.5512 m.'],
    ['miglio', 'miglia fiorentine', 1653.6, 'length', 'The Tuscan mile of 3000 braccia da terra: 1.6536 km.'],
    ['m', 'metres', 1, 'length', ''],
    ['libbra', 'libbre fiorentine', 0.339542, 'mass', 'The Florentine pound of 12 once: 339.5 g.'],
    ['oncia', 'once', 0.339542 / 12, 'mass', 'One twelfth of a libbra: 28.30 g.'],
    ['denaro', 'denari', 0.339542 / 288, 'mass', 'One twenty-fourth of an oncia: 1.179 g.'],
    ['kg', 'kilograms', 1, 'mass', ''],
    ['staio', 'staia', 24.362, 'volume', 'The staio, the dry measure for grain: 24.36 litres.'],
    ['barile', 'barili da vino', 45.584, 'volume', 'The wine barrel of 20 fiaschi: 45.58 litres.'],
    ['fiasco', 'fiaschi', 45.584 / 20, 'volume', 'One twentieth of a barile: 2.28 litres.'],
    ['l', 'litres', 1, 'volume', ''],
  ] },
].map((c) => ({ ...c, units: c.units.map(([id, name, factor, kind, note]) => ({ id, name, factor, kind: kind || c.id, note: note || '' })) }));

export const category = (id) => CATEGORIES.find((c) => c.id === id) || CATEGORIES[0];
export const unitOf = (cat, id) => category(cat).units.find((u) => u.id === id) || null;

const TO_C = { C: (v) => v, F: (v) => ((v - 32) * 5) / 9, K: (v) => v - 273.15 };
const FROM_C = { C: (v) => v, F: (v) => (v * 9) / 5 + 32, K: (v) => v + 273.15 };

// convert(12, 'length', 'm', 'ft') -> 39.37...; null when the units do not measure the same kind.
export function convert(value, cat, from, to) {
  const a = unitOf(cat, from);
  const b = unitOf(cat, to);
  if (!a || !b || a.kind !== b.kind) return null;
  if (cat === 'temperature') return FROM_C[b.id](TO_C[a.id](value));
  return (value * a.factor) / b.factor;
}

export function formula(cat, from, to) {
  if (cat !== 'temperature') return null;
  const f = { 'C>F': '°F = °C × 9/5 + 32', 'F>C': '°C = (°F − 32) × 5/9', 'C>K': 'K = °C + 273.15', 'K>C': '°C = K − 273.15', 'F>K': 'K = (°F − 32) × 5/9 + 273.15', 'K>F': '°F = (K − 273.15) × 9/5 + 32' };
  return f[`${from}>${to}`] || 'Same unit';
}

// Absolute temperatures below zero kelvin do not exist.
export function belowAbsoluteZero(value, cat, unit) {
  return cat === 'temperature' && TO_C[unit](value) < -273.15 - 1e-9;
}
