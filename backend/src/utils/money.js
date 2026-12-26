export function toPaise(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0) throw new TypeError('Amount must be a non-negative number.');
  return Math.round(value * 100);
}

export const fromPaise = (paise) => paise / 100;
