import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";

// The parts of `antt report`'s JSON this extension reads.
export interface Span {
  file: string;
  start: [number, number]; // 1-based line, column
  end: [number, number];
}
export interface ReportError {
  kind: string;
  message: string;
  summary?: string;
  span?: Span;
}
export interface Declaration {
  name: string;
  kind: string;
  status: "admitted" | "has-holes" | "rejected" | string;
  goal_count: number;
  span?: Span;
  errors: ReportError[];
  depends_on_unadmitted: string[];
}
export interface Module {
  name: string;
  library: string;
  file: string;
  verdict: string;
  declaration_reports: Declaration[];
}
export interface Report {
  /** module → names it declares (from --declared) */
  declared?: Record<string, string[]>;
  verdict: string;
  exit_status: number;
  seconds: number;
  modules: Module[];
}

export interface Project {
  dir: string;
  name: string;
  src: string;
}

/** The project whose antt-project.json is nearest above `file`. */
export function projectOf(file: string): Project | undefined {
  let dir = path.dirname(file);
  for (;;) {
    const p = readProject(dir);
    if (p) return p;
    const parent = path.dirname(dir);
    if (parent === dir) return undefined;
    dir = parent;
  }
}

export function readProject(dir: string): Project | undefined {
  try {
    const json = JSON.parse(fs.readFileSync(path.join(dir, "antt-project.json"), "utf8"));
    if (typeof json.name !== "string") return undefined;
    return { dir, name: json.name, src: path.resolve(dir, typeof json.src === "string" ? json.src : "src") };
  } catch {
    return undefined;
  }
}

export interface Run {
  done: Promise<Report>;
  cancel(): void;
}

/** Runs `antt report --allow-holes SRC`: the project's library and what it reaches of its mounts. */
export function runReport(antt: string, project: Project): Run {
  const child = spawn(antt, ["report", "--allow-holes", "--declared", project.src], {
    cwd: project.dir,
    env: { ...process.env, TERM: "dumb" },
  });
  let out = "";
  let err = "";
  child.stdout.setEncoding("utf8").on("data", (d) => (out += d));
  child.stderr.setEncoding("utf8").on("data", (d) => (err += d));
  const done = new Promise<Report>((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code, signal) => {
      if (signal) return reject(new Error("cancelled"));
      try {
        const report = JSON.parse(out) as Report;
        for (const m of report.modules) {
          m.file = path.resolve(project.dir, m.file);
          for (const d of m.declaration_reports) {
            if (d.span) d.span.file = path.resolve(project.dir, d.span.file);
            for (const e of d.errors) if (e.span) e.span.file = path.resolve(project.dir, e.span.file);
          }
        }
        for (const m of report.modules) {
          if (m.library === project.name) m.declaration_reports = withAdmitted(m, report.declared?.[m.name] ?? []);
        }
        resolve(report);
      } catch {
        reject(new Error(`antt report exited with ${code}: ${err.trim() || "no report"}`));
      }
    });
  });
  return { done, cancel: () => child.kill() };
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * The report lists only declarations with something to say. The rest are admitted: add them,
 * placed by their signature (or data/record line) in the module's text.
 */
function withAdmitted(m: Module, names: string[]): Declaration[] {
  const reported = new Map(m.declaration_reports.map((d) => [d.name, d]));
  let lines: string[] = [];
  try {
    lines = fs.readFileSync(m.file, "utf8").split("\n");
  } catch {}
  const find = (name: string): { span?: Span; kind: string } => {
    const short = escape(name.split(".").pop()!);
    const sig = new RegExp(`^\\s*(?:(?:instance|pattern|unfoldable|abbrev|axiom|pub)\\s+)*${short}(?:\\s+\\{[^}]*\\})?\\s*:`);
    const typ = new RegExp(`^\\s*(?:pub\\s+)?(data|record)\\s+${short}(?:\\s|$)`);
    for (let i = 0; i < lines.length; i++) {
      const t = typ.exec(lines[i]);
      if (t || sig.test(lines[i])) {
        const col = lines[i].search(/\S/) + 1;
        return { span: { file: m.file, start: [i + 1, col], end: [i + 1, lines[i].length + 1] }, kind: t ? t[1] : "definition" };
      }
    }
    return { kind: "definition" };
  };
  const all: Declaration[] = names.map(
    (name) =>
      reported.get(name) ?? { name, status: "admitted", goal_count: 0, errors: [], depends_on_unadmitted: [], ...find(name) },
  );
  // Constructors and fields (`Two.yes`) are part of their type's entry.
  const types = new Set(all.filter((d) => d.kind === "data" || d.kind === "record").map((d) => d.name));
  const shown = all.filter((d) => reported.has(d.name) || !types.has(d.name.slice(0, d.name.lastIndexOf("."))));
  for (const d of m.declaration_reports) if (!names.includes(d.name)) shown.push(d);
  const line = (d: Declaration) => d.span?.start[0] ?? Infinity;
  return shown.sort((a, b) => line(a) - line(b));
}
