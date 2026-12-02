export function computeCostUsd(
  inputTokens: number,
  outputTokens: number,
  inputPricePerMtok: number,
  outputPricePerMtok: number,
): number {
  const inCost = (Math.max(0, inputTokens) / 1_000_000) * Math.max(0, inputPricePerMtok);
  const outCost = (Math.max(0, outputTokens) / 1_000_000) * Math.max(0, outputPricePerMtok);
  return Math.round((inCost + outCost) * 1_000_000) / 1_000_000;
}
