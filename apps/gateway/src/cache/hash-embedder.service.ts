import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import {
  cosineSimilarity,
  EMBEDDING_DIMENSIONS,
  l2NormalizeVector,
} from '../common/vector-sql.helper.js';
import type { Embedder } from './embedder.interface.js';

export { cosineSimilarity };

function normalizeText(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stemToken(token: string): string {
  if (token.length > 5 && token.endsWith('ing')) return token.slice(0, -3);
  if (token.length > 4 && token.endsWith('ed')) return token.slice(0, -2);
  if (token.length > 3 && token.endsWith('s')) return token.slice(0, -1);
  return token;
}

function addHashedFeature(vector: number[], feature: string, weight: number): void {
  const digest = createHash('sha256').update(feature).digest();
  const bucketIndex = digest.readUInt32BE(0) % EMBEDDING_DIMENSIONS;
  const sign = ((digest[4] ?? 0) & 1) === 0 ? 1 : -1;
  vector[bucketIndex] = (vector[bucketIndex] ?? 0) + sign * weight;
}

function extractFeatures(normalized: string): Array<[string, number]> {
  const features: Array<[string, number]> = [];
  const words = normalized.split(' ').filter(Boolean).map(stemToken);
  for (const word of words) {
    features.push([`w:${word}`, 2.2]);
  }
  for (let i = 0; i < words.length - 1; i += 1) {
    features.push([`b:${words[i] ?? ''}_${words[i + 1] ?? ''}`, 1.4]);
  }
  const padded = ` ${normalized} `;
  for (let i = 0; i <= padded.length - 3; i += 1) {
    features.push([`c3:${padded.slice(i, i + 3)}`, 0.9]);
  }
  return features;
}

@Injectable()
export class HashEmbedder implements Embedder {
  readonly modelName = 'hash-ngram-768-v1';
  readonly dimensions = EMBEDDING_DIMENSIONS;

  async embed(text: string): Promise<number[]> {
    const vector = new Array<number>(this.dimensions).fill(0);
    const normalized = normalizeText(text);
    for (const [feature, weight] of extractFeatures(normalized)) {
      addHashedFeature(vector, feature, weight);
    }
    return l2NormalizeVector(vector);
  }
}
