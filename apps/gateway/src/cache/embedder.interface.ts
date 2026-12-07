export { EMBEDDING_DIMENSIONS } from '../common/vector-sql.helper.js';

export const EMBEDDER_TOKEN = Symbol('EMBEDDER_TOKEN');

export interface Embedder {
  readonly modelName: string;
  readonly dimensions: number;
  embed(text: string, signal?: AbortSignal): Promise<number[]>;
}
