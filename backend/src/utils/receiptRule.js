export function evaluateReceipt(declaredValue, receivedValue) {
  const declared = Number(declaredValue);
  const received = Number(receivedValue);
  if (!Number.isFinite(declared) || declared <= 0 || !Number.isFinite(received) || received < 0) {
    throw new TypeError('Declared and received quantities must be valid numbers.');
  }
  const difference = received - declared;
  const diffPct = (difference / declared) * 100;
  return {
    diffPct,
    mismatch: Math.abs(difference) * 100 > declared * 5,
    direction: difference > 0 ? 'over' : difference < 0 ? 'under' : 'within',
  };
}
