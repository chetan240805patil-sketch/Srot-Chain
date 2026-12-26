export function evaluateReceipt(declared, received, thresholdPct = 5) {
  const expected = Number(declared);
  const actual = Number(received);
  if (!Number.isFinite(expected) || expected <= 0 || !Number.isFinite(actual) || actual < 0) {
    throw new TypeError('Declared and received quantities must be valid numbers.');
  }
  const diffPct = ((actual - expected) / expected) * 100;
  return {
    diffPct,
    mismatch: Math.abs(diffPct) > thresholdPct,
    direction: diffPct > 0 ? 'over' : diffPct < 0 ? 'under' : 'within',
  };
}

const gradeRank = { A: 0, B: 1, C: 2 };

export function isGradeDowngrade(declaredGrade, receivedGrade) {
  return (
    (gradeRank[String(receivedGrade || '').toUpperCase()] ?? -1) >
    (gradeRank[String(declaredGrade || '').toUpperCase()] ?? -1)
  );
}

export function receiptMismatchReason(
  declared,
  received,
  declaredGrade,
  receivedGrade,
  evaluation = evaluateReceipt(declared, received),
) {
  const details = [];
  if (evaluation.mismatch) {
    const direction = evaluation.direction === 'under' ? 'below' : 'above';
    details.push(
      `Received quantity is ${Math.abs(evaluation.diffPct).toFixed(2)}% ${direction} the declared quantity (5% tolerance).`,
    );
  }
  if (isGradeDowngrade(declaredGrade, receivedGrade)) {
    details.push(`Received grade ${receivedGrade} is lower than declared grade ${declaredGrade}.`);
  }
  return details.join(' ') || 'Receipt details require review.';
}
