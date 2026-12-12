import * as vscode from 'vscode';
import { OllamaClient } from './llm';
import { loadRules } from './rules';
import { buildReviewPrompt } from './prompts';
import { parseReviewOutput } from './parser';
import { getConfig } from './config';
import type { ReviewResult, ReviewComment, ReviewSeverity } from './types';

/**
 * Orchestrates a complete code review: rule loading, prompt construction,
 * local LLM inference via Ollama, structured parsing, and diagnostic creation.
 * All operations stay on-device; no data leaves the machine.
 */
export class ReviewEngine {
  constructor(private readonly ollamaClient: OllamaClient) {
    if (!ollamaClient) {
      throw new Error('OllamaClient is required.');
    }
  }

  /**
   * Reviews a single document and returns structured comments plus
   * VS Code diagnostics that can be rendered as gutter icons and hovers.
   *
   * @param document The TextDocument to review
   * @returns ReviewResult containing parsed comments and mapped diagnostics
   */
  async reviewDocument(document: vscode.TextDocument): Promise<ReviewResult> {
    if (!document) {
      throw new Error('document is required.');
    }
    if (document.isClosed) {
      throw new Error('Cannot review a closed document.');
    }

    const config = getConfig();
    const workspaceFolder = vscode.workspace.getWorkspaceFolder(document.uri);

    let rulesText: string;
    if (workspaceFolder) {
      rulesText = await loadRules(workspaceFolder.uri);
    } else {
      // Standalone file outside workspace falls back to minimal defaults
      rulesText =
        '# Default Guidelines\n- Follow language best practices.\n- Avoid obvious security and performance issues.';
    }

    const prompt = buildReviewPrompt(
      document.getText(),
      document.languageId,
      rulesText,
      false // isDiff – full file review for now
    );

    let rawLLMOutput: string;
    try {
      rawLLMOutput = await this.ollamaClient.generate(prompt, {
        model: config.model,
        temperature: config.temperature,
      });
    } catch (err: any) {
      const message = err.message || 'Unknown LLM error';
      throw new Error(`Failed to obtain review from local model: ${message}`);
    }

    const comments = parseReviewOutput(rawLLMOutput);

    const diagnostics = this.createDiagnostics(comments, document);

    return {
      comments,
      diagnostics,
    };
  }

  /**
   * Maps ReviewComment[] into VS Code Diagnostic[] with proper ranges,
   * severity levels, and source attribution.
   */
  private createDiagnostics(
    comments: ReviewComment[],
    document: vscode.TextDocument
  ): vscode.Diagnostic[] {
    return comments.map((comment) => {
      // Guard against invalid line numbers
      const zeroBasedLine = Math.max(0, Math.min(comment.line - 1, document.lineCount - 1));
      const lineText = document.lineAt(zeroBasedLine).text;
      const range = new vscode.Range(
        zeroBasedLine,
        0,
        zeroBasedLine,
        lineText.length
      );

      const severity = this.mapToDiagnosticSeverity(comment.severity);

      const diagnostic = new vscode.Diagnostic(
        range,
        `${comment.message}\n\nSuggestion: ${comment.suggestion}`,
        severity
      );

      diagnostic.source = 'LocalPR';
      // The provider later uses the original comment for quick-fix code actions
      (diagnostic as any).__localPrComment = comment;

      return diagnostic;
    });
  }

  private mapToDiagnosticSeverity(severity: ReviewSeverity): vscode.DiagnosticSeverity {
    switch (severity) {
      case 'error':
        return vscode.DiagnosticSeverity.Error;
      case 'warning':
        return vscode.DiagnosticSeverity.Warning;
      case 'info':
      default:
        return vscode.DiagnosticSeverity.Information;
    }
  }
}
