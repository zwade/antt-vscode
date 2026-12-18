import * as vscode from "vscode";
import { LanguageClient, LanguageClientOptions, ServerOptions, TransportKind } from "vscode-languageclient/node";
import { BinaryNotFound, findAntt } from "./binary";
import { Checker } from "./checker";
import { configuredLib, isStd, newProject } from "./newProject";
import { configuredAntt, pickAntt } from "./pick";
import { registerUnicodeInput } from "./unicode";

let client: LanguageClient | undefined;
let output: vscode.LogOutputChannel;

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  output = vscode.window.createOutputChannel("AnTT", { log: true });
  context.subscriptions.push(
    output,
    vscode.commands.registerCommand("antt.restartServer", restart),
    vscode.commands.registerCommand("antt.newProject", newProject),
    registerUnicodeInput(),
    new Checker(output),
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("antt.path")) void restart();
      if (e.affectsConfiguration("antt.libPath")) checkLib();
    }),
  );
  checkLib();
  await start();
}

export function deactivate(): Thenable<void> | undefined {
  return client?.stop();
}

async function start(): Promise<void> {
  const configured = configuredAntt();
  let command: string;
  try {
    command = findAntt(configured);
  } catch (e) {
    if (e instanceof BinaryNotFound) return reportMissing(e);
    throw e;
  }
  output.info(`Using ${command}`);

  // The server falls back to its working directory to find antt-project.json. The client appends --stdio.
  const cwd = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
  const run = { command, args: ["lsp"], transport: TransportKind.stdio, options: { cwd } };
  const serverOptions: ServerOptions = { run, debug: run };
  const clientOptions: LanguageClientOptions = {
    documentSelector: [{ scheme: "file", language: "antt" }],
    outputChannel: output,
  };

  client = new LanguageClient("antt", "AnTT", serverOptions, clientOptions);
  try {
    await client.start();
  } catch (e) {
    output.error(`Failed to start: ${e}`);
    void vscode.window.showErrorMessage(`AnTT language server failed to start: ${e}`, "Show Output").then((pick) => {
      if (pick) output.show();
    });
    client = undefined;
  }
}

function checkLib(): void {
  const lib = configuredLib();
  if (lib && !isStd(lib)) {
    const msg = `AnTT: antt.libPath is "${lib}", which has no antt-project.json naming std.`;
    output.warn(msg);
    void vscode.window.showWarningMessage(msg, "Set antt.libPath").then((pick) => {
      if (pick) void vscode.commands.executeCommand("workbench.action.openSettings", "antt.libPath");
    });
  }
}

async function restart(): Promise<void> {
  const old = client;
  client = undefined;
  await old?.stop().catch(() => undefined);
  await start();
}

async function reportMissing(e: BinaryNotFound): Promise<void> {
  const msg = e.configured
    ? `AnTT: antt.path is set to "${e.configured}", which is not an executable.`
    : "AnTT: no `antt` binary on PATH. Build it from the AnTT repo with `cargo build --release -p antt` " +
      "(in antt/), then add antt/target/release to PATH or set antt.path.";
  output.error(msg);
  const pick = await vscode.window.showErrorMessage(msg, "Select Binary…", "Open Settings", "Retry");
  if (pick === "Select Binary…") {
    await pickAntt(); // the setting's change restarts the server
  } else if (pick === "Open Settings") {
    await vscode.commands.executeCommand("workbench.action.openSettings", "antt.path");
  } else if (pick === "Retry") {
    await restart();
  }
}
