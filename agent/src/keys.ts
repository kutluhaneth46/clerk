import { readFileSync, statSync } from "node:fs";
import type { Hex } from "viem";

/** Loads a key file without ever echoing it. Refuses files other users can read. */
export function loadKey(path: string): Hex {
  const mode = statSync(path).mode & 0o077;
  if (mode !== 0) throw new Error(`key file ${path} is readable by others, fix permissions first`);
  const key = readFileSync(path, "utf8").trim();
  if (!/^0x[0-9a-fA-F]{64}$/.test(key)) throw new Error(`key file ${path} is not a private key`);
  return key as Hex;
}
