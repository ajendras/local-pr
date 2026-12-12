import * as vscode from 'vscode';
import type { ReviewComment } from './types';

/**
 * Provides inline editor integration for LocalPR reviews:
 * - HoverProvider: shows message, suggestion and optional fix on hover
 * - CodeActionProvider: supplies QuickFix actions to apply LLM-generated patches
 * - DocumentLinkProvider: links rule references back to .localpr/rules.md
 *
 * Uses diagnostics attached by ReviewEngine to retrieve original comments.
 */
export class ReviewProvider
  implements
    vscode.CodeActionProvider,
    vscode.HoverProvider,
    vscode.DocumentLinkProvider
{
  constructor(
    private readonly diagnosticCollection: vscode.DiagnosticCollection
  ) {
    if (!diagnosticCollection) {
      throw new Error('diagnosticCollection is required.');
    }
  }

  provideCodeActions(
    document: vscode.TextDocument,
    range: vscode.Range | vscode.Selection,
    context: vscode.CodeActionContext,
    _token: vscode.CancellationToken
  ): vscode.ProviderResult<(vscode.CodeAction | vscode.Command)[]> {
    const actions: vscode.CodeAction[] = [];

    const allDiagnostics = this.diagnosticCollection.get(document.uri) || [];
    const relevant = allDiagnostics.filter((d) => {
      const intersection = d.range.intersection(range);
      return intersection !== undefined && !!(d as any).__localPrComment;
    });

    for (const diagnostic of relevant) {
      const comment = (diagnostic as any).__localPrComment as ReviewComment;
      if (!comment) continue;

      // Quick fix for applying the patch
      if (comment.fix && comment.fix.trim().length > 3) {
        const fixAction = this.createFixAction(document, comment, diagnostic);
        actions.push(fixAction);
      }

      // Action to jump to the review panel
      const panelAction = new vscode.CodeAction(
        'Show in LocalPR Panel',
        vscode.CodeActionKind.QuickFix
      );
      panelAction.command = {
        command: 'localpr.reviewCurrentFile',
        title: 'Open LocalPR review panel',
      };
      actions.push(panelAction);
    }

    return actions;
  }

  private createFixAction(
    document: vscode.TextDocument,
    comment: ReviewComment,
    diagnostic: vscode.Diagnostic
  ): vscode.CodeAction {
    const action = new vscode.CodeAction(
      `Apply fix — ${comment.message.substring(0, 38)}${
        comment.message.length > 38 ? '…' : ''
      }`,
      vscode.CodeActionKind.QuickFix
    );

    action.diagnostics = [diagnostic];
    action.isPreferred = true;

    const edit = new vscode.WorkspaceEdit();
    const lineIndex = Math.max(0, comment.line - 1);
    let replaceRange = document.lineAt(lineIndex).range;

    // If the fix looks like a small expression we try to be more precise,
    // otherwise we replace the whole line (safe default).
    if (
      comment.fix!.includes('=') ||
      comment.fix!.includes('return') ||
      comment.fix!.length < 60
    ) {
      replaceRange = document.lineAt(lineIndex).range;
    }

    edit.replace(document.uri, replaceRange, comment.fix!);
    action.edit = edit;

    return action;
  }

  provideHover(
    document: vscode.TextDocument,
    position: vscode.Position,
    _token: vscode.CancellationToken
  ): vscode.ProviderResult<vscode.Hover> {
    const diagnostics = this.diagnosticCollection.get(document.uri) || [];
    const active = diagnostics.find(
      (d) =>
        d.range.contains(position) && !!(d as any).__localPrComment
    );

    if (!active) return undefined;

    const comment = (active as any).__localPrComment as ReviewComment;
    const icon =
      comment.severity === 'error'
        ? '❌'
        : comment.severity === 'warning'
        ? '⚠️'
        : 'ℹ️';

    const md = new vscode.MarkdownString();
    md.supportHtml = true;
    md.isTrusted = true;

    md.appendMarkdown(
      `### ${icon} LocalPR — Line ${comment.line}\n\n` +
        `**${comment.message}**\n\n` +
        `${comment.suggestion}\n\n`
    );

    if (comment.fix) {
      md.appendMarkdown(`**Suggested replacement:**\n\n`);
      md.appendCodeblock(comment.fix, document.languageId);
    }

    return new vscode.Hover(md, active.range);
  }

  provideDocumentLinks(
    document: vscode.TextDocument,
    _token: vscode.CancellationToken
  ): vscode.ProviderResult<vscode.DocumentLink[]> {
    const links: vscode.DocumentLink[] = [];
    const text = document.getText();
    const rulesRegex = /\b(\.localpr\/rules\.md|project rules|LocalPR rules)\b/gi;
    let match: RegExpExecArray | null;

    while ((match = rulesRegex.exec(text)) !== null) {
      const range = new vscode.Range(
        document.positionAt(match.index),
        document.positionAt(match.index + match[0].length)
      );

      const link = new vscode.DocumentLink(
        range,
        vscode.Uri.parse('command:localpr.openRules')
      );
      link.tooltip = 'Open custom review rules';
      links.push(link);
    }

    return links;
  }
}
