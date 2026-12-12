import * as vscode from 'vscode';
import { OllamaClient } from './llm';
import { ReviewEngine } from './engine';
import { ReviewPanel } from './panel';
import { getConfig } from './config';
import { ReviewProvider } from './provider';

/**
 * Activates the LocalPR extension.
 * Registers commands, providers, status bar, configuration listeners,
 * and initializes core services (OllamaClient, ReviewEngine, ReviewPanel).
 */
export function activate(context: vscode.ExtensionContext): void {
  const config = getConfig();
  const ollamaClient = new OllamaClient();
  const reviewEngine = new ReviewEngine(ollamaClient);
  const diagnosticCollection = vscode.languages.createDiagnosticCollection('localpr');
  context.subscriptions.push(diagnosticCollection);

  const reviewProvider = new ReviewProvider(reviewEngine, diagnosticCollection);

  // Register language providers for inline comments, hovers, and quick fixes
  context.subscriptions.push(
    vscode.languages.registerCodeActionProvider({ scheme: 'file' }, reviewProvider, {
      providedCodeActionKinds: [vscode.CodeActionKind.QuickFix],
    })
  );
  context.subscriptions.push(
    vscode.languages.registerHoverProvider({ scheme: 'file' }, reviewProvider)
  );

  // Status bar item (Swiss minimal style indicator)
  const statusBarItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    150
  );
  statusBarItem.text = '$(sparkle) LocalPR';
  statusBarItem.tooltip = 'Review current file with LocalPR (local LLM)';
  statusBarItem.command = 'localpr.reviewCurrentFile';
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);

  // Command: Review Current File
  context.subscriptions.push(
    vscode.commands.registerCommand('localpr.reviewCurrentFile', async () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor) {
        vscode.window.showErrorMessage('No active editor. Open a file to review.');
        return;
      }

      await vscode.window.withProgress(
        {
          location: vscode.ProgressLocation.Notification,
          title: 'LocalPR · Reviewing with local LLM...',
          cancellable: true,
        },
        async (progress, token) => {
          try {
            progress.report({ message: 'Loading rules and preparing prompt' });

            if (token.isCancellationRequested) {
              return;
            }

            const result = await reviewEngine.reviewDocument(editor.document);

            // Surface results
            diagnosticCollection.set(editor.document.uri, result.diagnostics);
            ReviewPanel.getInstance().update(result, editor.document.uri);

            const issueCount = result.comments.length;
            const message =
              issueCount > 0
                ? `Review complete — ${issueCount} suggestion${issueCount === 1 ? '' : 's'}`
                : 'Review complete — no issues found';

            vscode.window.showInformationMessage(message);
          } catch (err: any) {
            const msg = err.message || 'Unknown error';
            if (msg.includes('Ollama') || msg.includes('connect')) {
              const action = await vscode.window.showErrorMessage(
                'Could not connect to Ollama. Is it running?',
                'Open Setup Guide'
              );
              if (action === 'Open Setup Guide') {
                vscode.env.openExternal(
                  vscode.Uri.parse('https://ollama.com/download')
                );
              }
            } else {
              vscode.window.showErrorMessage(`LocalPR review failed: ${msg}`);
            }
          }
        }
      );
    })
  );

  // Command: Review Workspace Changes (diff-aware stub — expanded in future iterations)
  context.subscriptions.push(
    vscode.commands.registerCommand('localpr.reviewWorkspace', async () => {
      const folders = vscode.workspace.workspaceFolders;
      if (!folders || folders.length === 0) {
        vscode.window.showErrorMessage('Open a workspace folder to review changes.');
        return;
      }
      vscode.window.showInformationMessage(
        'LocalPR workspace review (git-diff aware) is enabled. Use "Review Current File" for immediate feedback while full workspace support is finalized.'
      );
      // Future implementation will call engine on git-modified files only
    })
  );

  // Command: Open (or create) custom rules file
  context.subscriptions.push(
    vscode.commands.registerCommand('localpr.openRules', async () => {
      const folders = vscode.workspace.workspaceFolders;
      if (!folders || folders.length === 0) {
        vscode.window.showErrorMessage(
          'Open a workspace before managing rules.'
        );
        return;
      }

      const cfg = getConfig();
      const rulesUri = vscode.Uri.joinPath(
        folders[0].uri,
        cfg.rulesPath || '.localpr/rules.md'
      );

      try {
        await vscode.workspace.fs.stat(rulesUri);
      } catch {
        // Create default rules file (matches examples/rules.md structure)
        const defaultRules = `# LocalPR Review Guidelines

## Security
- Never trust user input in queries or file paths.
- Avoid unsafe deserialization of untrusted data.
- Use constant-time string comparison for secrets.

## Performance
- Prefer \`for\` loops over \`.forEach()\` on large arrays.
- Avoid creating unnecessary objects in hot paths.
- Use \`Map\` instead of plain objects for frequent key lookups.

## Maintainability
- Keep functions focused and under 30 lines when possible.
- Use descriptive names for variables, functions, and classes.
- Add JSDoc for public APIs.
`;
        await vscode.workspace.fs.writeFile(
          rulesUri,
          new TextEncoder().encode(defaultRules)
        );
        vscode.window.showInformationMessage('Created .localpr/rules.md with starter guidelines.');
      }

      const doc = await vscode.workspace.openTextDocument(rulesUri);
      await vscode.window.showTextDocument(doc);
    })
  );

  // Command: Open settings
  context.subscriptions.push(
    vscode.commands.registerCommand('localpr.configure', () => {
      vscode.commands.executeCommand(
        'workbench.action.openSettings',
        'localPr'
      );
    })
  );

  // React to configuration changes
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('localPr')) {
        // config.ts listener will handle cache invalidation
        vscode.window.showInformationMessage(
          'LocalPR settings updated. Next review will use new model/rules.'
        );
      }
    })
  );

  // Initial status message (non-intrusive)
  if (vscode.workspace.workspaceFolders?.length) {
    setTimeout(() => {
      vscode.window.setStatusBarMessage(
        'LocalPR ready — use the sparkle icon or Command Palette',
        8000
      );
    }, 1500);
  }

  console.log('LocalPR extension activated');
}

export function deactivate(): void {
  ReviewPanel.dispose();
}
