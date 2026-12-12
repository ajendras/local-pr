<!-- header:start -->
<div align="center">

<img src="./assets/banner.svg" alt="LocalPR" width="100%">

<a href="#-quick-start"><img src="https://readme-typing-svg.demolab.com?font=Fira+Code&weight=600&size=20&pause=1000&color=e11d48&center=true&vCenter=true&width=640&lines=Private+reviews+with+local+LLMs;Your+rules.+Zero+leaks.+No+limits.;Copilot-style+feedback+that+stays+on-device" alt="Private reviews with local LLMs · Your rules. Zero leaks. No limits. · Copilot-style feedback that stays on-device"></a>

<a href="LICENSE"><img src="https://img.shields.io/github/license/ajendras/local-pr?style=for-the-badge&color=f8f7f4" alt="License"></a>
<img src="https://img.shields.io/badge/TypeScript-f8f7f4?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript">
<a href="https://github.com/ajendras/local-pr/stargazers"><img src="https://img.shields.io/github/stars/ajendras/local-pr?style=for-the-badge&logo=github&color=e11d48" alt="Stars"></a>
<a href="https://github.com/ajendras/local-pr/actions/workflows/ci.yml"><img src="https://img.shields.io/github/actions/workflow/status/ajendras/local-pr/ci.yml?style=for-the-badge&label=CI" alt="CI"></a>
<img src="https://img.shields.io/github/last-commit/ajendras/local-pr?style=for-the-badge&color=f8f7f4" alt="Last commit">
<a href="CONTRIBUTING.md"><img src="https://img.shields.io/badge/PRs-welcome-22c55e?style=for-the-badge" alt="PRs welcome"></a>

**Local LLM code review for VSCode: offline pull request reviewer with your own rules and inline fixes**

[✨ Features](#-features) • [⚡ Quick start](#-quick-start) • [🧰 Usage](#-usage) • [🧩 Architecture](#-architecture) • [📍 Roadmap](#-roadmap) • [🤝 Contributing](#-contributing)

</div>
<!-- header:end -->

## ✨ Why LocalPR?

Cloud code reviewers leak proprietary code to remote servers and hit rate limits on large projects. LocalPR runs fully on-device with Ollama (or compatible local models) and lets teams embed company-specific rules into every review. Built for security-conscious developers, enterprise teams, and open-source maintainers who want GitHub Copilot Review UX without the privacy tradeoffs.

- **Zero data leakage** — all inference stays on localhost:11434; no telemetry or code ever leaves your machine
- **Custom rules engine** — `.localpr/rules.md` is automatically loaded and injected into every system prompt
- **Inline + panel experience** — gutter icons, hovers, quick-fix code actions, and a Swiss-style review webview
- **Diff-aware & streaming** — focuses on git changes and shows live token streaming for real-time progress

## 🎬 Demo

<p align="center"><img src="./assets/demo.svg" alt="LocalPR demo" width="760"></p>

## 🚀 Features

<table>
<tr>
<td valign="top" width="33%"><p>
🔒 <b>Fully Private</b><br>
All inference happens locally via Ollama; no code or telemetry ever leaves your machine
</p></td>
<td valign="top" width="33%"><p>
📜 <b>Custom Rules</b><br>
Load project-specific guidelines from .localpr/rules.md that shape every LLM review
</p></td>
<td valign="top" width="33%"><p>
💬 <b>Inline Comments</b><br>
AI findings appear as gutter icons, hovers, and threaded editor comments
</p></td>
</tr>
<tr>
<td valign="top"><p>
🛠️ <b>Quick Fixes</b><br>
One-click code actions let you apply LLM-suggested patches directly
</p></td>
<td valign="top"><p>
📊 <b>Review Panel</b><br>
Clean Swiss-style webview aggregates results with severity filters and summaries
</p></td>
<td valign="top"><p>
🔀 <b>Model Selector</b><br>
Switch between any local model (llama3, mistral, phi3, etc.) per workspace
</p></td>
</tr>
<tr>
<td valign="top"><p>
📍 <b>Diff-Aware</b><br>
Focuses reviews on git changes to simulate effective PR feedback
</p></td>
<td valign="top"><p>
📈 <b>Streaming UI</b><br>
Live token streaming in the panel for near real-time review progress
</p></td>
<td></td>
</tr>
</table>

## 📦 Installation

**Requirements**

- VS Code 1.85.0 or newer
- Ollama running locally (`ollama serve`) with a pulled model (`ollama pull llama3`)

**Install from VSIX**

```bash
npm run package          # creates local-pr.vsix
code --install-extension local-pr.vsix
```

**First run**

Open any file and invoke **LocalPR: Review Current File** from the Command Palette (`⇧⌘P`) or click the ✨ sparkle icon in the editor title bar.

## ⚡ Quick start

1. Make sure Ollama is running and the default model is available:

```bash
ollama pull llama3
```

2. Open a source file in VS Code.

3. Run the command:

```ts
// Command Palette → "LocalPR: Review Current File"
// or click the sparkle button in the editor title
await vscode.commands.executeCommand('localpr.reviewCurrentFile');
```

Diagnostics appear in the gutter, hovers show suggestions, and the Swiss-style review panel opens on the side with severity filters and one-click **Apply fix** buttons.

## 🧰 Usage

**Review the current file (most common workflow)**

```ts
// Registers automatically on activation
vscode.commands.executeCommand('localpr.reviewCurrentFile');
```

The `ReviewEngine` loads rules via `loadRules()`, builds a structured prompt with `buildReviewPrompt()`, calls `OllamaClient.generate()`, parses the JSON with `parseReviewOutput()`, and surfaces `ReviewResult` through diagnostics and the `ReviewPanel`.

**Open or create custom rules**

```ts
vscode.commands.executeCommand('localpr.openRules');
```

This opens (and creates if missing) `.localpr/rules.md` using the path from `getConfig().rulesPath`. The file is injected verbatim into the system prompt on every review. See `examples/rules.md` for the starter template with Security, Performance, and Maintainability sections.

**Change model or temperature**

```ts
vscode.commands.executeCommand('localpr.configure');
// or edit settings.json
{
  "localPr.model": "mistral",
  "localPr.temperature": 0.1
}
```

The next review automatically uses the new values (cache cleared by `registerConfigListener`).

<details><summary>Advanced: direct ReviewEngine usage (for custom scripts or tests)</summary>

```ts
const ollama = new OllamaClient();
const engine = new ReviewEngine(ollama);
const result = await engine.reviewDocument(document);
// result.comments and result.diagnostics are fully typed
ReviewPanel.getInstance().update(result, document.uri);
```

The engine orchestrates `loadRules`, `buildReviewPrompt`, `generate`, and `parseReviewOutput` exactly as the command does.

</details>

## 🔧 Configuration

| Option               | Default      | Description |
|----------------------|--------------|-------------|
| `localPr.model`      | `llama3`     | Ollama model to use (e.g. llama3, mistral, phi3). Must be pulled locally. |
| `localPr.rulesPath`  | `.localpr/rules.md` | Relative path to project-specific rules file. |
| `localPr.temperature`| `0.2`        | Temperature for generation (lower = more deterministic). Clamped to [0, 1]. |
| `localPr.maxTokens`  | `4096`       | Maximum tokens for the model response (used internally by config). |

Values are read by `getConfig()` and cached until `onDidChangeConfiguration` fires.

## 🧩 Architecture

```mermaid
flowchart TD
    A[extension.ts<br>activate] --> B[ReviewEngine]
    B --> C[loadRules<br>rules.ts]
    B --> D[buildReviewPrompt<br>prompts.ts]
    B --> E[OllamaClient.generate<br>llm.ts]
    E --> F[Ollama API<br>localhost:11434/api/generate]
    B --> G[parseReviewOutput<br>parser.ts]
    B --> H[createDiagnostics]
    H --> I[ReviewProvider<br>provider.ts]
    I --> J[Gutter / Hover / QuickFix]
    B --> K[ReviewPanel<br>panel.ts]
    K --> L[Webview<br>Swiss 12-col grid UI]
    subgraph Config
    M[config.ts<br>getConfig]
    end
    B --> M
```

`ReviewEngine` is the single orchestrator. It loads rules, assembles a strict JSON-output prompt, streams the response from Ollama, parses it into `ReviewComment[]`, and hands diagnostics to the provider and payload to the panel. All paths stay on-device; the webview uses message passing for goto-line and apply-fix actions.

## 📁 Project structure

```text
.
├── package.json                 # manifest, commands, configuration, activationEvents
├── src/
│   ├── extension.ts             # activate(), registers commands, providers, status bar
│   ├── engine.ts                # ReviewEngine.reviewDocument + diagnostic mapping
│   ├── llm.ts                   # OllamaClient with streaming /api/generate support
│   ├── rules.ts                 # loadRules() with DEFAULT_RULES fallback
│   ├── prompts.ts               # buildReviewPrompt (strict JSON output)
│   ├── parser.ts                # parseReviewOutput (JSON + regex fallback)
│   ├── provider.ts              # CodeActionProvider, HoverProvider, DocumentLinkProvider
│   ├── panel.ts                 # ReviewPanel singleton + Swiss-style webview HTML
│   ├── config.ts                # getConfig(), clearConfigCache(), registerConfigListener
│   └── types.ts                 # ReviewComment, ReviewResult, LocalPRConfig, ReviewSeverity
├── test/
│   └── engine.test.ts           # Mocha + sinon tests for ReviewEngine
├── examples/
│   └── rules.md                 # sample Security/Performance/Maintainability rules
├── media/
│   └── panel.css                # Swiss minimal stylesheet (inlined in panel.ts)
├── dist/                        # esbuild output (extension.js)
└── .localpr/                    # created on first openRules command
```

## 🧪 Testing

```bash
npm test
```

Builds with esbuild then runs the Mocha suite in `test/engine.test.ts`. Covers rule injection, prompt construction, LLM mocking via sinon, output parsing (JSON and regex paths), severity mapping, and diagnostic creation across four test cases.

## 📍 Roadmap

<!-- roadmap:start -->
- [x] **v0.1.0** — first release: Fully Private, Custom Rules, Inline Comments, Quick Fixes
- [ ] Add LM Studio and GPT4All HTTP backends alongside Ollama
- [ ] Git-diff mode that reviews only staged or PR changes
- [ ] Command to auto-generate starter rules.md based on detected languages and framework
- [ ] Live streaming tokens rendered progressively inside the review panel
- [ ] Bulk-apply all suggested fixes across a file with one command
- [ ] Convert findings into native VSCode Diagnostics for error squiggles
- [ ] Bundled rule templates for React, Python, Rust, and security checklists
- [ ] Settings webview UI instead of raw JSON configuration
- [ ] Remember past reviews per file using a lightweight local JSON store
- [ ] Export reviews as Markdown or SARIF report for CI integration
- [ ] Cross-file context option that includes imports when reviewing a module
- [ ] Model performance telemetry sidebar showing tokens/sec for different local models

> 🤖 This roadmap is worked through continuously — ideas and PRs welcome!
<!-- roadmap:end -->

## 🤝 Contributing

Contributions are welcome and appreciated! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and follow our [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md). Good-first-issue PRs are especially encouraged — check the issues tab for starter tasks around parser robustness, additional providers, or panel enhancements.

## 📄 License

MIT © localpr — see [LICENSE](LICENSE)

<!-- footer:start -->
<div align="center">

### ⭐ Star history

<a href="https://star-history.com/#ajendras/local-pr&Date"><img src="https://api.star-history.com/svg?repos=ajendras/local-pr&type=Date" alt="Star history" width="600"></a>

If **LocalPR** saves you time, a ⭐ helps others find it.

Made with ❤️ by [Ajendra](https://ajendra.info)

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:f8f7f4,100:e11d48&height=120&section=footer" width="100%" alt="">

</div>
<!-- footer:end -->
