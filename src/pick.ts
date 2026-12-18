import * as vscode from "vscode";
import { findAntt, isExecutable } from "./binary";

export function configuredAntt(): string | undefined {
  return vscode.workspace.getConfiguration("antt").get<string>("path")?.trim() || undefined;
}

/** `antt` from settings or PATH, or undefined. */
export function tryFindAntt(): string | undefined {
  try {
    return findAntt(configuredAntt());
  } catch {
    return undefined;
  }
}

/** Asks for the `antt` binary and saves it as the user's `antt.path`, which restarts the server. */
export async function pickAntt(): Promise<string | undefined> {
  const file = (
    await vscode.window.showOpenDialog({ canSelectFiles: true, canSelectFolders: false, openLabel: "Use as antt", title: "Select the antt binary" })
  )?.[0]?.fsPath;
  if (!file) return undefined;
  if (!isExecutable(file)) {
    void vscode.window.showErrorMessage(`${file} is not an executable.`);
    return undefined;
  }
  await vscode.workspace.getConfiguration("antt").update("path", file, vscode.ConfigurationTarget.Global);
  return file;
}
