export const EMBEDDING_DIMENSIONS = 768;

export function l2NormalizeVector(vector: readonly number[]): number[] {
  let squaredNorm = 0;
  for (let i = 0; i < vector.length; i += 1) {
    const val = vector[i] ?? 0;
    squaredNorm += val * val;
  }
  const norm = Math.sqrt(squaredNorm);
  const out = new Array<number>(vector.length);
  if (norm === 0) {
    out.fill(0);
    return out;
  }
  const invNorm = 1 / norm;
  for (let i = 0; i < vector.length; i += 1) {
    out[i] = Math.round((vector[i] ?? 0) * invNorm * 1_000_000) / 1_000_000;
  }
  return out;
}

export function cosineSimilarity(left: readonly number[], right: readonly number[]): number {
  let dotProduct = 0;
  let leftNormSq = 0;
  let rightNormSq = 0;
  const length = Math.min(left.length, right.length);
  for (let i = 0; i < length; i += 1) {
    const leftVal = left[i] ?? 0;
    const rightVal = right[i] ?? 0;
    dotProduct += leftVal * rightVal;
    leftNormSq += leftVal * leftVal;
    rightNormSq += rightVal * rightVal;
  }
  const denominator = Math.sqrt(leftNormSq) * Math.sqrt(rightNormSq);
  return denominator === 0 ? 0 : dotProduct / denominator;
}

export function toPgVectorLiteral(vector: readonly number[]): string {
  return `[${vector.join(',')}]`;
}
