import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";

export class BinaryNotFound extends Error {
  constructor(readonly configured: string | undefined) {
    super(configured ? `antt.path does not point to an executable: ${configured}` : "antt not found on PATH");
  }
}

export function isExecutable(file: string): boolean {
  try {
    if (!fs.statSync(file).isFile()) return false;
    if (process.platform !== "win32") fs.accessSync(file, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function onPath(name: string): string | undefined {
  const exts = process.platform === "win32" ? (process.env.PATHEXT ?? ".EXE").split(";") : [""];
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    if (!dir) continue;
    for (const ext of exts) {
      const file = path.join(dir, name + ext);
      if (isExecutable(file)) return file;
    }
  }
  return undefined;
}

export function expandHome(file: string): string {
  return file === "~" || file.startsWith("~/") ? path.join(os.homedir(), file.slice(1)) : file;
}

/** Finds `antt`: the `antt.path` setting, else PATH. A download step can slot in before the throw. */
export function findAntt(configured: string | undefined): string {
  if (configured) {
    const file = expandHome(configured);
    if (isExecutable(file)) return file;
    throw new BinaryNotFound(configured);
  }
  const found = onPath("antt");
  if (found) return found;
  throw new BinaryNotFound(undefined);
}
