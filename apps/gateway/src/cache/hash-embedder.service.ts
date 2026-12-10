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

function fnv1a32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  hash ^= hash >>> 16;
  hash = Math.imul(hash, 0x85ebca6b);
  hash ^= hash >>> 13;
  hash = Math.imul(hash, 0xc2b2ae35);
  return (hash ^ (hash >>> 16)) >>> 0;
}

function addHashedFeature(vector: number[], feature: string, weight: number): void {
  const bucketIndex = fnv1a32(feature, 0x811c9dc5) % EMBEDDING_DIMENSIONS;
  const sign = (fnv1a32(feature, 0x9e3779b9) & 1) === 0 ? 1 : -1;
  vector[bucketIndex] = (vector[bucketIndex] ?? 0) + sign * weight;
}

function addTextFeatures(vector: number[], normalized: string): void {
  const words = normalized.split(' ').filter(Boolean).map(stemToken);
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i] ?? '';
    addHashedFeature(vector, `w:${w}`, 2.2);
    if (i < words.length - 1) {
      addHashedFeature(vector, `b:${w}_${words[i + 1] ?? ''}`, 1.4);
    }
  }
  const padded = ` ${normalized} `;
  for (let i = 0; i <= padded.length - 3; i += 1) {
    addHashedFeature(vector, `c3:${padded.slice(i, i + 3)}`, 0.9);
  }
}

@Injectable()
export class HashEmbedder implements Embedder {
  readonly modelName = 'hash-ngram-768-v2';
  readonly dimensions = EMBEDDING_DIMENSIONS;

  async embed(text: string): Promise<number[]> {
    const vector = new Array<number>(this.dimensions).fill(0);
    const normalized = normalizeText(text);
    if (normalized.length > 0) {
      addTextFeatures(vector, normalized);
    }
    return l2NormalizeVector(vector);
  }
}
