import * as vscode from 'vscode';
import { getConfig } from './config';

/**
 * Default rules that are used when no project-specific .localpr/rules.md exists.
 * These are injected into the LLM system prompt to guide every review.
 */
const DEFAULT_RULES = `# LocalPR Review Guidelines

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

/**
 * Loads project-specific review rules from the configured path (default: .localpr/rules.md).
 * Falls back to DEFAULT_RULES when the file is missing or unreadable.
 * The returned string is a single, self-contained guideline block ready for prompt injection.
 *
 * @param workspaceUri URI of the workspace root
 * @returns Rules text (custom or default) formatted as a guideline block
 * @throws {Error} Only on unexpected filesystem errors (permission, etc.)
 */
export async function loadRules(workspaceUri: vscode.Uri): Promise<string> {
  if (!workspaceUri) {
    throw new Error('workspaceUri is required to load rules.');
  }

  const config = getConfig();
  const rulesRelativePath = config.rulesPath || '.localpr/rules.md';
  const rulesUri = vscode.Uri.joinPath(workspaceUri, rulesRelativePath);

  try {
    const contentBytes = await vscode.workspace.fs.readFile(rulesUri);
    const content = new TextDecoder().decode(contentBytes).trim();

    if (content.length > 20) {
      return `# Project-Specific Rules (from ${rulesRelativePath})\n\n${content}`;
    }
  } catch (err: any) {
    if (err.code !== 'FileNotFound' && err.code !== 'ENOENT') {
      console.warn(`LocalPR: Unexpected error reading rules file: ${err.message}`);
    }
    // Fall back to defaults for missing file (most common case)
  }

  return DEFAULT_RULES;
}
