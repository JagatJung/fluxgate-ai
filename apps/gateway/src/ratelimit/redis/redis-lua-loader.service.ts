import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Inject, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { REDIS_CLIENT_TOKEN } from '../ratelimit.interface.js';

export interface RedisEvalClient {
  script(subcommand: 'LOAD', scriptText: string): Promise<unknown>;
  evalsha(sha1: string, numkeys: number, ...args: (string | number)[]): Promise<unknown>;
}

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const FALLBACK_SCRIPT_DIR = join(process.cwd(), 'src', 'ratelimit', 'redis');
const PRELOAD_SCRIPTS = ['gcra.lua', 'reconcile.lua'] as const;

function isNoScriptError(error: unknown): boolean {
  return error instanceof Error && error.message.includes('NOSCRIPT');
}

function isEnoentError(error: unknown): boolean {
  return error instanceof Error && 'code' in error && error.code === 'ENOENT';
}

@Injectable()
export class RedisLuaScriptLoader implements OnModuleInit {
  private readonly logger = new Logger(RedisLuaScriptLoader.name);
  private readonly shaCache = new Map<string, string>();
  private readonly sourceCache = new Map<string, string>();
  private readonly inFlightLoads = new Map<string, Promise<string>>();

  constructor(@Inject(REDIS_CLIENT_TOKEN) private readonly redis: RedisEvalClient) {}

  async onModuleInit(): Promise<void> {
    await Promise.all(
      PRELOAD_SCRIPTS.map((name) =>
        this.reloadSha(name).catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : String(err);
          this.logger.debug(`Deferred Lua preload for ${name}: ${msg}`);
        }),
      ),
    );
  }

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

  private reloadSha(scriptName: string): Promise<string> {
    const inFlight = this.inFlightLoads.get(scriptName);
    if (inFlight !== undefined) {
      return inFlight;
    }
    const promise = this.loadAndRegister(scriptName).finally(() => {
      this.inFlightLoads.delete(scriptName);
    });
    this.inFlightLoads.set(scriptName, promise);
    return promise;
  }

  private async loadAndRegister(scriptName: string): Promise<string> {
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
