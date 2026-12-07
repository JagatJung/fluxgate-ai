import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { REDIS_CLIENT_TOKEN } from '../ratelimit.interface.js';

export interface RedisEvalClient {
  script(subcommand: 'LOAD', scriptText: string): Promise<unknown>;
  evalsha(sha1: string, numkeys: number, ...args: (string | number)[]): Promise<unknown>;
}

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const FALLBACK_SCRIPT_DIR = join(process.cwd(), 'src', 'ratelimit', 'redis');

function isNoScriptError(error: unknown): boolean {
  return error instanceof Error && error.message.includes('NOSCRIPT');
}

function isEnoentError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

@Injectable()
export class RedisLuaScriptLoader {
  private readonly logger = new Logger(RedisLuaScriptLoader.name);
  private readonly shaCache = new Map<string, string>();
  private readonly sourceCache = new Map<string, string>();

  constructor(@Inject(REDIS_CLIENT_TOKEN) private readonly redis: RedisEvalClient) {}

  async executeScript(
    scriptName: string,
    keys: readonly string[],
    args: readonly (string | number)[],
  ): Promise<unknown> {
    const sha = await this.getOrLoadSha(scriptName);
    try {
      return await this.redis.evalsha(sha, keys.length, ...keys, ...args);
    } catch (error: unknown) {
      if (!isNoScriptError(error)) {
        throw error;
      }
      this.logger.debug(`NOSCRIPT miss for ${scriptName}; reloading into Redis`);
      const reloadedSha = await this.reloadSha(scriptName);
      return await this.redis.evalsha(reloadedSha, keys.length, ...keys, ...args);
    }
  }

  private async getOrLoadSha(scriptName: string): Promise<string> {
    const cached = this.shaCache.get(scriptName);
    return cached ?? this.reloadSha(scriptName);
  }

  private async reloadSha(scriptName: string): Promise<string> {
    const source = await this.readScriptSource(scriptName);
    const loaded = await this.redis.script('LOAD', source);
    if (typeof loaded !== 'string' || loaded.length === 0) {
      throw new Error(`Failed to load Lua script ${scriptName}: invalid SHA1 returned`);
    }
    this.shaCache.set(scriptName, loaded);
    return loaded;
  }

  private async readScriptSource(scriptName: string): Promise<string> {
    const cached = this.sourceCache.get(scriptName);
    if (cached !== undefined) {
      return cached;
    }
    const content = await this.loadScriptFile(scriptName);
    this.sourceCache.set(scriptName, content);
    return content;
  }

  private async loadScriptFile(scriptName: string): Promise<string> {
    try {
      return await readFile(join(SCRIPT_DIR, scriptName), 'utf8');
    } catch (error: unknown) {
      if (!isEnoentError(error)) {
        throw error;
      }
      return await readFile(join(FALLBACK_SCRIPT_DIR, scriptName), 'utf8');
    }
  }
}
