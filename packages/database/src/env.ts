import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import dotenv from 'dotenv';

let loaded = false;

/**
 * Load environment variables from the nearest `.env` files (cwd, workspace root,
 * repository root) without overriding variables already present in the process.
 * In containers the variables come from the environment directly.
 */
export function loadRootEnv(): void {
  if (loaded) return;
  loaded = true;
  const candidates = [
    resolve(process.cwd(), '.env'),
    resolve(process.cwd(), '../../.env'),
    resolve(process.cwd(), '../../../.env'),
    resolve(__dirname, '../../../../.env'),
    resolve(__dirname, '../../../.env'),
  ];
  const seen = new Set<string>();
  for (const file of candidates) {
    if (seen.has(file)) continue;
    seen.add(file);
    if (existsSync(file)) {
      dotenv.config({ path: file, override: false });
    }
  }
}
