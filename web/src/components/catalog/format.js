// Formatting for prices, units and quantities (spec 12.3 "Price formats Rs").
// The API sends DECIMAL values as strings ("350.00"); these helpers turn them into text.

const number = new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2 });

const money = new Intl.NumberFormat('en-PK', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

// "1200.00" -> "Rs 1,200", "87.50" -> "Rs 87.50" (paisa shown only when there are some).
export function formatRs(value) {
  const n = Number(value);
  return `Rs ${Number.isInteger(n) ? number.format(n) : money.format(n)}`;
}

const UNIT_LABEL = { KG: 'kg', DOZEN: 'dozen', PIECE: 'piece' };

// "per unit" label: "kg", "dozen", "piece".
export const unitLabel = (unit) => UNIT_LABEL[unit] ?? unit.toLowerCase();

// A quantity with its unit: "2.5 kg", "1 dozen", "3 pieces".
export function formatQty(qty, unit) {
  const n = Number(qty);
  const label = unit === 'PIECE' && n !== 1 ? 'pieces' : unitLabel(unit);
  return `${number.format(n)} ${label}`;
}

// The quantity stepper's step and minimum (F14): KG in steps of 0.25, others in whole units.
export const stepFor = (unit) => (unit === 'KG' ? 0.25 : 1);
