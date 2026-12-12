import * as vscode from 'vscode';
import type { ReviewResult, ReviewComment } from './types';

/**
 * Singleton webview panel displaying LocalPR results.
 * Uses strict Swiss/International typography and layout:
 * white/off-white background, 12-column inspired grid, hairline dividers,
 * large grotesk headings, single accent colour #e11d48, no shadows/gradients.
 */
export class ReviewPanel {
  private static instance: ReviewPanel | undefined;
  private panel: vscode.WebviewPanel | undefined;
  private currentUri: vscode.Uri | undefined;

  /**
   * Returns the singleton instance, creating it on first use.
   */
  public static getInstance(): ReviewPanel {
    if (!ReviewPanel.instance) {
      ReviewPanel.instance = new ReviewPanel();
    }
    return ReviewPanel.instance;
  }

  /**
   * Disposes the panel (called from extension deactivate).
   */
  public static dispose(): void {
    ReviewPanel.instance?.disposeInternal();
    ReviewPanel.instance = undefined;
  }

  private constructor() {}

  /**
   * Updates the panel with a new review result.
   */
  public update(result: ReviewResult, uri: vscode.Uri): void {
    this.currentUri = uri;
    const webviewPanel = this.getOrCreatePanel();
    const fileName = vscode.workspace.asRelativePath(uri);

    webviewPanel.title = `LocalPR — ${fileName}`;

    webviewPanel.webview.postMessage({
      type: 'reviewUpdate',
      payload: {
        fileName,
        uri: uri.toString(),
        comments: result.comments,
        total: result.comments.length,
        errorCount: result.comments.filter((c) => c.severity === 'error')
          .length,
        warningCount: result.comments.filter((c) => c.severity === 'warning')
          .length,
        infoCount: result.comments.filter((c) => c.severity === 'info').length,
      },
    });
  }

  private getOrCreatePanel(): vscode.WebviewPanel {
    if (this.panel) {
      this.panel.reveal(vscode.ViewColumn.Beside);
      return this.panel;
    }

    this.panel = vscode.window.createWebviewPanel(
      'localPrReview',
      'LocalPR Review',
      { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
      {
        enableScripts: true,
        retainContextWhenHidden: true,
      }
    );

    this.panel.webview.html = this.getHtmlContent();
    this.setupMessageListeners();

    this.panel.onDidDispose(() => {
      this.panel = undefined;
    });

    return this.panel;
  }

  private setupMessageListeners(): void {
    if (!this.panel) return;

    this.panel.webview.onDidReceiveMessage((message) => {
      switch (message.command) {
        case 'gotoLine':
          this.gotoLine(message.line);
          break;
        case 'applyFix':
          this.applyFix(message.line, message.fix);
          break;
        case 'reReview':
          vscode.commands.executeCommand('localpr.reviewCurrentFile');
          break;
        case 'openRules':
          vscode.commands.executeCommand('localpr.openRules');
          break;
      }
    });
  }

  private async gotoLine(line: number): Promise<void> {
    if (!this.currentUri) return;

    try {
      const editor = await vscode.window.showTextDocument(this.currentUri, {
        viewColumn: vscode.ViewColumn.One,
        preserveFocus: true,
      });

      const position = new vscode.Position(Math.max(0, line - 1), 0);
      const range = new vscode.Range(position, position);
      editor.revealRange(range, vscode.TextEditorRevealType.InCenter);
      editor.selection = new vscode.Selection(position, position);
    } catch (err: any) {
      vscode.window.showErrorMessage(`Could not open file: ${err.message}`);
    }
  }

  private async applyFix(line: number, fix: string): Promise<void> {
    if (!this.currentUri || !fix) return;

    try {
      const document = await vscode.workspace.openTextDocument(this.currentUri);
      const edit = new vscode.WorkspaceEdit();

      const lineIdx = Math.max(0, line - 1);
      const lineRange = document.lineAt(lineIdx).range;

      edit.replace(this.currentUri, lineRange, fix.trim());

      const applied = await vscode.workspace.applyEdit(edit);
      if (applied) {
        vscode.window.showInformationMessage(`Applied fix at line ${line}`);
        // Refresh review automatically after a short delay
        setTimeout(() => {
          vscode.commands.executeCommand('localpr.reviewCurrentFile');
        }, 800);
      }
    } catch (err: any) {
      vscode.window.showErrorMessage(`Failed to apply fix: ${err.message}`);
    }
  }

  private disposeInternal(): void {
    this.panel?.dispose();
    this.panel = undefined;
  }

  private getHtmlContent(): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>LocalPR Review</title>
  <style>
    :root {
      --accent: #e11d48;
      --bg: #f8f7f4;
      --hairline: #e5e5e5;
      --text: #111111;
      --text-light: #555555;
    }

    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&amp;family=Space+Grotesk:wght@500;600&amp;display=swap');

    body {
      margin: 0;
      padding: 0;
      font-family: 'Inter', system-ui, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.6;
      font-size: 15px;
    }

    .grotesk {
      font-family: 'Space Grotesk', system-ui, sans-serif;
      font-weight: 600;
      letter-spacing: -0.04em;
    }

    header {
      background: white;
      border-bottom: 1px solid var(--hairline);
      padding: 16px 24px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      position: sticky;
      top: 0;
      z-index: 10;
    }

    .logo {
      font-size: 22px;
      font-weight: 700;
      color: var(--accent);
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .filename {
      font-size: 15px;
      color: var(--text-light);
      font-family: ui-monospace, monospace;
      max-width: 260px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .container {
      max-width: 860px;
      margin: 0 auto;
      padding: 32px 24px;
    }

    h1 {
      font-size: 28px;
      font-weight: 700;
      letter-spacing: -0.04em;
      margin: 0 0 8px;
      color: var(--text);
    }

    .subtitle {
      color: var(--text-light);
      margin-bottom: 32px;
      font-size: 15px;
    }

    .summary {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 16px;
      margin-bottom: 40px;
    }

    .stat {
      background: white;
      border: 1px solid var(--hairline);
      border-radius: 4px;
      padding: 20px 16px;
      text-align: center;
    }

    .stat-label {
      font-size: 12px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: var(--text-light);
      margin-bottom: 4px;
    }

    .stat-value {
      font-size: 32px;
      font-weight: 700;
      line-height: 1;
    }

    .error .stat-value { color: #e11d48; }
    .warning .stat-value { color: #d97706; }
    .info .stat-value { color: #1e40af; }

    .filters {
      display: flex;
      gap: 8px;
      margin-bottom: 24px;
      border-bottom: 1px solid var(--hairline);
      padding-bottom: 16px;
    }

    .filter-btn {
      padding: 6px 18px;
      border-radius: 9999px;
      font-size: 13px;
      font-weight: 500;
      background: white;
      border: 1px solid var(--hairline);
      cursor: pointer;
      transition: all 0.1s linear;
    }

    .filter-btn.active,
    .filter-btn:hover {
      background: var(--accent);
      color: white;
      border-color: var(--accent);
    }

    .findings-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
      font-size: 13px;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      color: var(--text-light);
    }

    .comment {
      background: white;
      border: 1px solid var(--hairline);
      border-radius: 4px;
      margin-bottom: 16px;
      overflow: hidden;
    }

    .comment-header {
      display: flex;
      align-items: center;
      padding: 14px 20px;
      background: #fdfaf7;
      border-bottom: 1px solid var(--hairline);
      gap: 16px;
    }

    .line-number {
      background: #f1ede7;
      color: #444;
      font-family: ui-monospace, monospace;
      font-size: 15px;
      font-weight: 600;
      width: 42px;
      height: 42px;
      display: flex;
      align-items: center;
      justify-content: center;
      border-radius: 3px;
      cursor: pointer;
      transition: background 0.1s linear;
    }

    .line-number:hover {
      background: #e6d9cc;
    }

    .severity {
      padding: 2px 10px;
      border-radius: 9999px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .severity-error { background: #fee2e2; color: #b91c1c; }
    .severity-warning { background: #fef3c7; color: #92400e; }
    .severity-info { background: #dbeafe; color: #1e40af; }

    .message {
      font-weight: 600;
      flex: 1;
      font-size: 15px;
    }

    .comment-body {
      padding: 20px;
    }

    .suggestion {
      color: var(--text-light);
      margin-bottom: 20px;
      font-size: 14.5px;
    }

    .fix-header {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 1px;
      color: var(--accent);
      margin-bottom: 8px;
    }

    pre {
      background: #f8f7f4;
      border: 1px solid var(--hairline);
      padding: 14px;
      border-radius: 3px;
      font-size: 13px;
      overflow-x: auto;
      margin: 0 0 16px;
      white-space: pre;
    }

    .btn {
      background: var(--accent);
      color: white;
      border: none;
      padding: 10px 22px;
      border-radius: 4px;
      font-weight: 600;
      font-size: 13px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      transition: background-color 0.1s linear;
    }

    .btn:hover {
      background: #9f1239;
    }

    .btn-secondary {
      background: transparent;
      border: 1px solid var(--hairline);
      color: var(--text);
    }

    .empty {
      text-align: center;
      padding: 60px 20px;
      color: var(--text-light);
    }

    .empty svg {
      width: 52px;
      height: 52px;
      opacity: 0.15;
      margin-bottom: 16px;
    }

    .hairline {
      height: 1px;
      background: var(--hairline);
      margin: 32px 0;
    }

    .footer {
      text-align: center;
      font-size: 12px;
      color: #999;
      padding: 20px 0;
    }
  </style>
</head>
<body>
  <header>
    <div class="logo grotesk">LocalPR</div>
    <div id="filename" class="filename"></div>
    <div style="display:flex;gap:12px">
      <button id="reReviewBtn" class="btn btn-secondary">Re-review</button>
      <button id="rulesBtn" class="btn btn-secondary">Rules</button>
    </div>
  </header>

  <div class="container">
    <h1 class="grotesk">Code Review</h1>
    <div id="subtitle" class="subtitle">Analyzed with local model • All processing stays on-device</div>

    <div class="summary" id="summary">
      <!-- Populated by JS -->
    </div>

    <div class="filters" id="filters">
      <button data-filter="all" class="filter-btn active">All</button>
      <button data-filter="error" class="filter-btn">Errors</button>
      <button data-filter="warning" class="filter-btn">Warnings</button>
      <button data-filter="info" class="filter-btn">Info</button>
    </div>

    <div class="findings-header">
      <div>FINDINGS</div>
      <div id="count" style="font-weight:500;color:#e11d48">0 issues</div>
    </div>

    <div id="commentsContainer">
      <!-- Populated by JS -->
    </div>

    <div id="emptyState" class="empty" style="display:none">
      <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" stroke="#111">
        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="1" d="M9 12l2 2 4-4m6 2a9 9 0 01-18 0 9 9 0 0118 0z" />
      </svg>
      <div style="font-size:17px;margin-bottom:8px">No issues found</div>
      <div style="max-width:240px;margin:0 auto">Your code complies with all project rules.</div>
    </div>

    <div class="hairline"></div>

    <div class="footer">
      Powered by Ollama • Reviews respect <span onclick="openRules()" style="text-decoration:underline;cursor:pointer">.localpr/rules.md</span>
    </div>
  </div>

  <script>
    const vscode = acquireVsCodeApi();
    let currentComments = [];
    let activeFilter = 'all';

    function renderSummary(payload) {
      const container = document.getElementById('summary');
      container.innerHTML = \`
        <div class="stat error">
          <div class="stat-label">Errors</div>
          <div class="stat-value">\${payload.errorCount}</div>
        </div>
        <div class="stat warning">
          <div class="stat-label">Warnings</div>
          <div class="stat-value">\${payload.warningCount}</div>
        </div>
        <div class="stat info">
          <div class="stat-label">Suggestions</div>
          <div class="stat-value">\${payload.infoCount}</div>
        </div>
      \`;
    }

    function renderComments(comments) {
      const container = document.getElementById('commentsContainer');
      const empty = document.getElementById('emptyState');
      const countEl = document.getElementById('count');

      countEl.textContent = \`\${comments.length} issue\${comments.length === 1 ? '' : 's'}\`;

      if (comments.length === 0) {
        container.innerHTML = '';
        empty.style.display = 'block';
        return;
      }

      empty.style.display = 'none';

      let html = '';

      comments.forEach(comment => {
        const severityClass = comment.severity === 'error' ? 'severity-error' :
                              comment.severity === 'warning' ? 'severity-warning' : 'severity-info';

        const severityLabel = comment.severity.toUpperCase();

        let fixHtml = '';
        if (comment.fix) {
          fixHtml = \`
            <div class="fix-header">PROPOSED PATCH</div>
            <pre><code>\${escapeHtml(comment.fix)}</code></pre>
            <button class="btn apply-btn" data-line="\${comment.line}" data-fix="\${encodeURIComponent(comment.fix)}">
              Apply fix to editor
            </button>
          \`;
        }

        html += \`
          <div class="comment">
            <div class="comment-header">
              <div onclick="gotoLine(\${comment.line})" class="line-number">\${comment.line}</div>
              <div class="severity \${severityClass}">\${severityLabel}</div>
              <div class="message">\${escapeHtml(comment.message)}</div>
            </div>
            <div class="comment-body">
              <div class="suggestion">\${escapeHtml(comment.suggestion)}</div>
              \${fixHtml}
            </div>
          </div>
        \`;
      });

      container.innerHTML = html;

      // Attach listeners to newly created apply buttons
      document.querySelectorAll('.apply-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const line = parseInt(e.currentTarget.getAttribute('data-line'), 10);
          const fix = decodeURIComponent(e.currentTarget.getAttribute('data-fix'));
          vscode.postMessage({
            command: 'applyFix',
            line: line,
            fix: fix
          });
        });
      });
    }

    function escapeHtml(unsafe) {
      return unsafe
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }

    function filterComments(filter) {
      activeFilter = filter;

      document.querySelectorAll('.filter-btn').forEach(btn => {
        if (btn.getAttribute('data-filter') === filter) {
          btn.classList.add('active');
        } else {
          btn.classList.remove('active');
        }
      });

      let filtered = currentComments;

      if (filter !== 'all') {
        filtered = currentComments.filter(c => c.severity === filter);
      }

      renderComments(filtered);
    }

    function gotoLine(line) {
      vscode.postMessage({ command: 'gotoLine', line: line });
    }

    function openRules() {
      vscode.postMessage({ command: 'openRules' });
    }

    // Message handler from extension
    window.addEventListener('message', event => {
      const message = event.data;

      if (message.type === 'reviewUpdate') {
        currentComments = message.payload.comments || [];
        document.getElementById('filename').textContent = message.payload.fileName || '';

        renderSummary(message.payload);
        filterComments(activeFilter);
      }
    });

    // Wire up filter buttons
    function initializeFilters() {
      const filterContainer = document.getElementById('filters');
      filterContainer.addEventListener('click', (e) => {
        const btn = e.target.closest('.filter-btn');
        if (!btn) return;
        const filter = btn.getAttribute('data-filter');
        if (filter) filterComments(filter);
      });

      // Re-review button
      document.getElementById('reReviewBtn').addEventListener('click', () => {
        vscode.postMessage({ command: 'reReview' });
      });

      document.getElementById('rulesBtn').addEventListener('click', () => {
        vscode.postMessage({ command: 'openRules' });
      });
    }

    // Initialize
    initializeFilters();
  </script>
</body>
</html>`;
  }
}
