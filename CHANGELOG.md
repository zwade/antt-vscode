# Changelog

## 0.2.0

- Language client for `antt lsp`: diagnostics and goals, semantic highlighting, hover, go-to-definition and formatting.
- TextMate grammar and editor settings: comments, brackets, `⦃⦄`.
- **AnTT: New Project…** writes `antt-project.json` and a starter `src/Lib.antt`, and can mount `std`.
- **AnTT: Check Project** runs `antt report`. Results appear in a Declarations panel, in the status bar and in the Problems panel. It also runs on save (`antt.checkOnSave`).
- `\name` completions for Unicode, for example `\to` → `→` and `\N` → `ℕ`.
- Settings `antt.path` and `antt.libPath`, with file pickers when `antt` is missing.
- Icon for `.antt` files and an extension icon.
