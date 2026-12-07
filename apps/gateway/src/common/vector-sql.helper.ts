export const EMBEDDING_DIMENSIONS = 768;

export function l2NormalizeVector(vector: readonly number[]): number[] {
  let squaredNorm = 0;
  for (const component of vector) {
    squaredNorm += component * component;
  }
  const norm = Math.sqrt(squaredNorm);
  if (norm === 0) {
    return vector.map(() => 0);
  }
  return vector.map((component) => Number((component / norm).toFixed(6)));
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
