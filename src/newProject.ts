import * as fs from "node:fs";
import * as path from "node:path";
import * as vscode from "vscode";
import { expandHome } from "./binary";
import { pickAntt, tryFindAntt } from "./pick";

const PROJECT_FILE = "antt-project.json";
// A library name is one segment: no dots, spaces or AnTT delimiters.
const NAME = /^[^\s."(),;@{}«»⦃⦄/\\]+$/;

function readProject(dir: string): { name?: string } | undefined {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, PROJECT_FILE), "utf8"));
  } catch {
    return undefined;
  }
}

export function isStd(dir: string): boolean {
  return readProject(dir)?.name === "std";
}

/** The `antt.libPath` setting, expanded; undefined when empty. */
export function configuredLib(): string | undefined {
  const lib = vscode.workspace.getConfiguration("antt").get<string>("libPath")?.trim();
  return lib ? expandHome(lib) : undefined;
}

/** Looks for AnTT's `lib/` (the std library) above the resolved `antt` binary, as in a repo build. */
function detectStd(): string | undefined {
  const antt = tryFindAntt();
  if (!antt) return undefined;
  let dir = path.dirname(fs.realpathSync(antt));
  for (;;) {
    for (const candidate of [path.join(dir, "lib"), path.join(dir, "antt", "lib")]) {
      if (isStd(candidate)) return candidate;
    }
    const parent = path.dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

async function pickFolder(): Promise<string | undefined> {
  const ws = vscode.workspace.workspaceFolders?.[0]?.uri;
  const picked = await vscode.window.showOpenDialog({
    canSelectFolders: true,
    canSelectFiles: false,
    canSelectMany: false,
    defaultUri: ws,
    openLabel: "Create AnTT Project Here",
  });
  return picked?.[0]?.fsPath;
}

async function pickStd(): Promise<string | null | undefined> {
  type Item = vscode.QuickPickItem & { dir?: string | null };
  const items: Item[] = [];
  const seen = new Set<string>();
  const add = (dir: string | undefined, label: string) => {
    if (dir && !seen.has(dir) && isStd(dir)) {
      seen.add(dir);
      items.push({ label, description: dir, dir });
    }
  };
  add(configuredLib(), "$(library) std (antt.libPath)");
  add(detectStd(), "$(library) std (found beside antt)");
  items.push({ label: "$(folder-opened) Choose std folder…", detail: "AnTT's lib/ folder, which holds an antt-project.json named std", dir: undefined });
  items.push({ label: "$(circle-slash) No std", detail: "Only the built-in Prim modules", dir: null });

  const pick = await vscode.window.showQuickPick(items, { title: "Mount the AnTT standard library?", ignoreFocusOut: true });
  if (!pick) return undefined;
  if (pick.dir !== undefined) return pick.dir;

  const chosen = (await vscode.window.showOpenDialog({ canSelectFolders: true, canSelectFiles: false, openLabel: "Use as std" }))?.[0]?.fsPath;
  if (!chosen) return undefined;
  if (!isStd(chosen)) {
    void vscode.window.showErrorMessage(`${chosen} has no ${PROJECT_FILE} with "name": "std".`);
    return undefined;
  }
  return chosen;
}

function libSource(withStd: boolean): string {
  return withStd
    ? `from std.Nat use suc, zero, ℕ
from std.Path use refl, ◌≡◌

double : ℕ → ℕ
double zero = zero
double (suc n) = suc (suc (double n))

double_two : double (suc zero) ≡ suc (suc zero)
unfolding double
double_two = refl
`
    : `data Two : Type 0 where
  yes no : Two

flip : Two → Two
flip yes = no
flip no = yes
`;
}

export async function newProject(): Promise<void> {
  if (!tryFindAntt()) {
    const pick = await vscode.window.showWarningMessage(
      "No antt binary found on PATH or in antt.path. Select one? Without it the project gets no checking and std is not found automatically.",
      { modal: true },
      "Select antt Binary…",
      "Continue Without",
    );
    if (!pick) return;
    if (pick !== "Continue Without" && !(await pickAntt())) return;
  }
  const dir = await pickFolder();
  if (!dir) return;
  if (fs.existsSync(path.join(dir, PROJECT_FILE))) {
    void vscode.window.showErrorMessage(`${dir} already has an ${PROJECT_FILE}.`);
    return;
  }

  const fallback = path.basename(dir).replace(/[^A-Za-z0-9_-]/g, "_") || "main";
  const name = await vscode.window.showInputBox({
    title: "Library name",
    value: fallback,
    ignoreFocusOut: true,
    validateInput: (v) => (NAME.test(v) ? undefined : "One segment: no dots, spaces, slashes or brackets."),
  });
  if (!name) return;

  const std = await pickStd();
  if (std === undefined) return;

  const project: Record<string, unknown> = { name };
  if (std) project.mounts = { std: path.relative(dir, std) || "." };

  const lib = path.join(dir, "src", "Lib.antt");
  fs.mkdirSync(path.dirname(lib), { recursive: true });
  fs.writeFileSync(path.join(dir, PROJECT_FILE), JSON.stringify(project, null, 2) + "\n");
  if (!fs.existsSync(lib)) fs.writeFileSync(lib, libSource(!!std));

  const inWorkspace = vscode.workspace.getWorkspaceFolder(vscode.Uri.file(dir)) !== undefined;
  await vscode.window.showTextDocument(vscode.Uri.file(lib));
  if (!inWorkspace) {
    const pick = await vscode.window.showInformationMessage(`Created AnTT project "${name}".`, "Open Folder");
    if (pick) await vscode.commands.executeCommand("vscode.openFolder", vscode.Uri.file(dir));
  }
}
