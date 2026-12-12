import * as vscode from 'vscode';

/**
 * Severity levels that map to both LLM output and VS Code diagnostics.
 */
export type ReviewSeverity = 'error' | 'warning' | 'info';

/**
 * A single finding produced by the local LLM review.
 */
export interface ReviewComment {
  /** 1-based line number the comment targets */
  line: number;
  severity: ReviewSeverity;
  /** Short title (max ~110 chars) */
  message: string;
  /** Actionable, concrete advice for the developer */
  suggestion: string;
  /** Optional exact code replacement that can be applied via Quick Fix */
  fix?: string;
}

/**
 * Complete result of a document review. Contains both the structured
 * comments used by the webview panel and the VS Code diagnostics used
 * for gutter icons, hovers, and inline quick fixes.
 */
export interface ReviewResult {
  comments: ReviewComment[];
  diagnostics: vscode.Diagnostic[];
}

/**
 * Represents a parsed section from .localpr/rules.md. Used for future
 * rule management UI and validation.
 */
export interface ReviewRule {
  category: string;
  content: string;
}

/**
 * Consolidated runtime configuration for LocalPR. All values come from
 * the `localPr.*` settings or their documented defaults.
 */
export interface LocalPRConfig {
  model: string;
  rulesPath: string;
  temperature: number;
  maxTokens: number;
}
