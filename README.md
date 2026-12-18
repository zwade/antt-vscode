# AnTT for VS Code (unofficial)

This is a community extension, not affiliated with or endorsed by Anthropic. AnTT itself is an unmaintained research preview from Anthropic.

![The Declarations panel beside an AnTT file](images/screenshot.png)

A thin client for `antt lsp`. It provides:

- Diagnostics: errors, goals and warnings.
- Semantic highlighting, plus a TextMate grammar as a fallback.
- Hover types.
- Go-to-definition.
- Formatting, via `antt fmt`.

## Requirements

`antt` must be on `PATH`, or set `antt.path`. To build it, run this in the AnTT repo:

```sh
cargo build --release -p antt
export PATH="$PWD/target/release:$PATH"
```

The server looks for the nearest `antt-project.json` above each file. If it finds none, it falls back to the first workspace folder.

## New project

**AnTT: New Project…** asks for a folder, a library name and whether to mount `std`. It then writes `antt-project.json` and a starter `src/Lib.antt`.

## Develop

```sh
npm install
npm run build      # or: npm run watch
```

Press F5 to start an Extension Development Host.

## Install locally

```sh
npm run package
code --install-extension antt-0.2.0.vsix
```

## Settings

- `antt.path`: path to the binary. If empty, the extension searches `PATH`.
- `antt.libPath`: AnTT's `lib/` folder, the one whose `antt-project.json` names `std`. **AnTT: New Project** mounts it as `std`. If empty, the extension looks above the `antt` binary, as in a repo build.
- `antt.trace.server`: `off`, `messages` or `verbose`.

## License

MIT (see [LICENSE](LICENSE)). The exception is `syntaxes/antt.tmLanguage.json`, which is copied from AnTT (`editors/antt.tmLanguage.json`, Copyright 2026 Anthropic PBC) and stays under Apache-2.0. See [NOTICE](NOTICE).
