import * as vscode from "vscode";
import { ABBREVIATIONS } from "./abbreviations";

const ENTRIES = Object.entries(ABBREVIATIONS);
// Every character an abbreviation can hold, so typing any of them keeps the list open.
const TRIGGERS = [...new Set(["\\", ...ENTRIES.flatMap(([name]) => [...name])])];

/** The `\…` being typed just before `pos`, if any: from the backslash, with no space in between. */
function pending(doc: vscode.TextDocument, pos: vscode.Position): vscode.Range | undefined {
  const before = doc.lineAt(pos.line).text.slice(0, pos.character);
  const at = before.lastIndexOf("\\");
  if (at < 0 || /\s/.test(before.slice(at))) return undefined;
  return new vscode.Range(pos.line, at, pos.line, pos.character);
}

class Provider implements vscode.CompletionItemProvider {
  provideCompletionItems(doc: vscode.TextDocument, pos: vscode.Position): vscode.CompletionList | undefined {
    const range = pending(doc, pos);
    if (!range) return undefined;
    const typed = doc.getText(range).slice(1);
    const items = ENTRIES.filter(([name]) => name.startsWith(typed))
      .sort(([a], [b]) => a.length - b.length || a.localeCompare(b))
      .map(([name, symbol], i) => {
        const item = new vscode.CompletionItem({ label: `\\${name}`, description: symbol }, vscode.CompletionItemKind.Text);
        item.insertText = symbol;
        item.filterText = `\\${name}`;
        item.sortText = String(i).padStart(4, "0");
        item.range = range;
        item.preselect = i === 0;
        return item;
      });
    // Incomplete, so VS Code asks again as the name grows past characters it would not filter on.
    return new vscode.CompletionList(items, true);
  }
}

export function registerUnicodeInput(): vscode.Disposable {
  return vscode.languages.registerCompletionItemProvider({ language: "antt" }, new Provider(), ...TRIGGERS);
}
