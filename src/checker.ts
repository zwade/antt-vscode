import * as path from "node:path";
import * as vscode from "vscode";
import { tryFindAntt } from "./pick";
import { Declaration, Module, Project, Report, Run, Span, projectOf, readProject, runReport } from "./report";

interface State {
  project: Project;
  report?: Report;
  error?: string;
  run?: Run;
}

type Node =
  | { type: "project"; state: State }
  | { type: "module"; state: State; module: Module }
  | { type: "decl"; module: Module; decl: Declaration };

const toRange = (s: Span) => new vscode.Range(s.start[0] - 1, s.start[1] - 1, s.end[0] - 1, s.end[1] - 1);

function ownModules(state: State): Module[] {
  return (state.report?.modules ?? []).filter((m) => m.library === state.project.name);
}

function declIcon(d: Declaration): vscode.ThemeIcon {
  if (d.status === "rejected") return new vscode.ThemeIcon("error", new vscode.ThemeColor("testing.iconFailed"));
  if (d.status === "has-holes") return new vscode.ThemeIcon("circle-large-outline", new vscode.ThemeColor("testing.iconQueued"));
  if (d.depends_on_unadmitted.length) return new vscode.ThemeIcon("debug-pause", new vscode.ThemeColor("testing.iconSkipped"));
  return new vscode.ThemeIcon("pass", new vscode.ThemeColor("testing.iconPassed"));
}

const unfinished = (d: Declaration) => d.status !== "admitted" || d.depends_on_unadmitted.length > 0;

function counts(modules: Module[]) {
  const c = { ok: 0, holes: 0, bad: 0 };
  for (const d of modules.flatMap((m) => m.declaration_reports)) {
    if (d.status === "rejected") c.bad++;
    else if (d.status === "has-holes") c.holes++;
    else c.ok++;
  }
  return c;
}

function moduleIcon(m: Module): vscode.ThemeIcon {
  const c = counts([m]);
  if (c.bad) return new vscode.ThemeIcon("error", new vscode.ThemeColor("testing.iconFailed"));
  if (c.holes) return new vscode.ThemeIcon("circle-large-outline", new vscode.ThemeColor("testing.iconQueued"));
  return new vscode.ThemeIcon("pass", new vscode.ThemeColor("testing.iconPassed"));
}

export class Checker implements vscode.TreeDataProvider<Node>, vscode.Disposable {
  private states = new Map<string, State>();
  private timers = new Map<string, NodeJS.Timeout>();
  private onlyUnfinished = false;
  private readonly changed = new vscode.EventEmitter<Node | undefined>();
  readonly onDidChangeTreeData = this.changed.event;
  private readonly diagnostics = vscode.languages.createDiagnosticCollection("antt-project");
  private readonly status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  private readonly disposables: vscode.Disposable[] = [];

  constructor(private readonly output: vscode.LogOutputChannel) {
    this.status.command = "anttDeclarations.focus";
    this.disposables.push(
      this.changed,
      this.diagnostics,
      this.status,
      vscode.window.registerTreeDataProvider("anttDeclarations", this),
      vscode.commands.registerCommand("antt.checkProject", () => this.checkActive()),
      vscode.commands.registerCommand("antt.showUnfinished", () => this.setFilter(true)),
      vscode.commands.registerCommand("antt.showAll", () => this.setFilter(false)),
      vscode.commands.registerCommand("antt.reveal", (file: string, span?: Span) => this.reveal(file, span)),
      vscode.workspace.onDidSaveTextDocument((doc) => {
        if (doc.languageId === "antt" && vscode.workspace.getConfiguration("antt").get("checkOnSave", true)) {
          const p = projectOf(doc.uri.fsPath);
          if (p) this.schedule(p);
        }
      }),
      // The language server covers open files; this covers the rest.
      vscode.workspace.onDidOpenTextDocument(() => this.publish()),
      vscode.workspace.onDidCloseTextDocument(() => this.publish()),
    );
    void vscode.commands.executeCommand("setContext", "antt.onlyUnfinished", false);
    if (vscode.workspace.getConfiguration("antt").get("checkOnSave", true)) {
      for (const f of vscode.workspace.workspaceFolders ?? []) {
        const p = readProject(f.uri.fsPath);
        if (p) this.schedule(p);
      }
    }
  }

  dispose(): void {
    for (const s of this.states.values()) s.run?.cancel();
    for (const t of this.timers.values()) clearTimeout(t);
    this.disposables.forEach((d) => d.dispose());
  }

  private async checkActive(): Promise<void> {
    const file = vscode.window.activeTextEditor?.document.uri.fsPath;
    const p =
      (file && projectOf(file)) ||
      (vscode.workspace.workspaceFolders ?? []).map((f) => readProject(f.uri.fsPath)).find((x) => x);
    if (!p) {
      void vscode.window.showErrorMessage("AnTT: no antt-project.json above the current file or in the workspace.");
      return;
    }
    await this.check(p);
  }

  private schedule(p: Project): void {
    clearTimeout(this.timers.get(p.dir));
    this.timers.set(p.dir, setTimeout(() => void this.check(p), 300));
  }

  async check(project: Project): Promise<void> {
    const antt = tryFindAntt();
    if (!antt) {
      void vscode.window.showErrorMessage("AnTT: no antt binary; set antt.path.");
      return;
    }
    const state = this.states.get(project.dir) ?? { project };
    state.project = project;
    this.states.set(project.dir, state);
    state.run?.cancel();
    const run = runReport(antt, project);
    state.run = run;
    this.render();
    try {
      state.report = await run.done;
      state.error = undefined;
      this.output.info(`${project.name}: ${state.report.verdict} in ${state.report.seconds.toFixed(2)} s`);
    } catch (e) {
      if (state.run !== run) return; // superseded
      state.error = e instanceof Error ? e.message : String(e);
      this.output.error(`${project.name}: ${state.error}`);
    } finally {
      if (state.run === run) state.run = undefined;
    }
    this.render();
    this.publish();
  }

  private setFilter(only: boolean): void {
    this.onlyUnfinished = only;
    void vscode.commands.executeCommand("setContext", "antt.onlyUnfinished", only);
    this.changed.fire(undefined);
  }

  private async reveal(file: string, span?: Span): Promise<void> {
    const editor = await vscode.window.showTextDocument(vscode.Uri.file(file), { preview: true });
    if (span) {
      const r = toRange(span);
      editor.selection = new vscode.Selection(r.start, r.start);
      editor.revealRange(r, vscode.TextEditorRevealType.InCenterIfOutsideViewport);
    }
  }

  private render(): void {
    this.changed.fire(undefined);
    const states = [...this.states.values()];
    if (states.some((s) => s.run)) {
      this.status.text = "$(sync~spin) AnTT: checking…";
      this.status.tooltip = undefined;
    } else if (states.some((s) => s.error)) {
      this.status.text = "$(warning) AnTT: check failed";
      this.status.tooltip = states.map((s) => s.error).filter(Boolean).join("\n");
    } else {
      const c = counts(states.flatMap(ownModules));
      this.status.text = `$(pass) ${c.ok}  $(circle-large-outline) ${c.holes}  $(error) ${c.bad}`;
      this.status.tooltip = "AnTT: admitted, with holes, rejected";
    }
    if (states.length) this.status.show();
  }

  /** Errors and holes as problems, in files the language server is not already covering. */
  private publish(): void {
    this.diagnostics.clear();
    const open = new Set(vscode.workspace.textDocuments.map((d) => d.uri.fsPath));
    const byFile = new Map<string, vscode.Diagnostic[]>();
    const add = (file: string, d: vscode.Diagnostic) => {
      if (open.has(file)) return;
      byFile.set(file, [...(byFile.get(file) ?? []), d]);
    };
    for (const m of [...this.states.values()].flatMap(ownModules)) {
      for (const decl of m.declaration_reports) {
        for (const e of decl.errors) {
          const span = e.span ?? decl.span;
          if (!span) continue;
          const d = new vscode.Diagnostic(toRange(span), e.message, vscode.DiagnosticSeverity.Error);
          d.source = "antt";
          d.code = e.kind;
          add(span.file, d);
        }
        if (decl.status === "has-holes" && decl.span) {
          const n = decl.goal_count;
          const d = new vscode.Diagnostic(toRange(decl.span), `${decl.name}: ${n} open goal${n === 1 ? "" : "s"}`, vscode.DiagnosticSeverity.Information);
          d.source = "antt";
          add(decl.span.file, d);
        }
      }
    }
    for (const [file, ds] of byFile) this.diagnostics.set(vscode.Uri.file(file), ds);
  }

  getChildren(node?: Node): Node[] {
    if (!node) {
      const states = [...this.states.values()];
      if (states.length === 1) return this.getChildren({ type: "project", state: states[0] });
      return states.map((state) => ({ type: "project", state }));
    }
    if (node.type === "project") {
      return ownModules(node.state)
        .filter((m) => !this.onlyUnfinished || m.declaration_reports.some(unfinished))
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((module) => ({ type: "module", state: node.state, module }));
    }
    if (node.type === "module") {
      return node.module.declaration_reports
        .filter((d) => !this.onlyUnfinished || unfinished(d))
        .map((decl) => ({ type: "decl", module: node.module, decl }));
    }
    return [];
  }

  getTreeItem(node: Node): vscode.TreeItem {
    if (node.type === "project") {
      const s = node.state;
      const item = new vscode.TreeItem(s.project.name, vscode.TreeItemCollapsibleState.Expanded);
      item.description = s.run ? "checking…" : s.error ? "failed" : s.report?.verdict;
      item.tooltip = s.error ?? s.project.dir;
      item.iconPath = new vscode.ThemeIcon(s.run ? "sync~spin" : "package");
      return item;
    }
    if (node.type === "module") {
      const m = node.module;
      const item = new vscode.TreeItem(m.name, vscode.TreeItemCollapsibleState.Expanded);
      const c = counts([m]);
      item.description = [c.holes && `${c.holes} with holes`, c.bad && `${c.bad} rejected`].filter(Boolean).join(", ") || undefined;
      item.tooltip = `${path.relative(node.state.project.dir, m.file)}: ${m.verdict}`;
      item.iconPath = moduleIcon(m);
      item.resourceUri = vscode.Uri.file(m.file);
      item.command = { command: "antt.reveal", title: "Open", arguments: [m.file] };
      return item;
    }
    const d = node.decl;
    const item = new vscode.TreeItem(d.name, vscode.TreeItemCollapsibleState.None);
    const parts = [d.kind === "definition" ? undefined : d.kind];
    if (d.status === "has-holes") parts.push(`${d.goal_count} goal${d.goal_count === 1 ? "" : "s"}`);
    if (d.status === "rejected") parts.push(d.errors[0]?.kind ?? "rejected");
    if (d.depends_on_unadmitted.length) parts.push(`waits on ${d.depends_on_unadmitted.join(", ")}`);
    item.description = parts.filter(Boolean).join(" · ") || undefined;
    item.tooltip = new vscode.MarkdownString().appendCodeblock(d.errors.map((e) => e.message).join("\n\n") || d.status, "text");
    item.iconPath = declIcon(d);
    item.command = { command: "antt.reveal", title: "Go to", arguments: [d.span?.file ?? node.module.file, d.span] };
    return item;
  }
}

