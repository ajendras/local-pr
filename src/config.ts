import * as vscode from 'vscode';
import type { LocalPRConfig } from './types';

let configCache: LocalPRConfig | undefined;

/**
 * Returns the current LocalPR configuration by merging VS Code workspace
 * settings with secure, performant defaults. Values are cached and
 * automatically invalidated when localPr.* settings change.
 *
 * Temperature is clamped to the valid [0, 1] range for all models.
 */
export function getConfig(): LocalPRConfig {
  if (configCache) {
    return configCache;
  }

  const section = vscode.workspace.getConfiguration('localPr');

  const temperature = section.get<number>('temperature', 0.2);

  configCache = {
    model: section.get<string>('model', 'llama3').trim(),
    rulesPath: section.get<string>('rulesPath', '.localpr/rules.md'),
    temperature: Math.max(0, Math.min(1, temperature)),
    maxTokens: section.get<number>('maxTokens', 4096),
  };

  return configCache;
}

/**
 * Clears the in-memory configuration cache. Called by the onDidChangeConfiguration
 * handler so that the next call to getConfig() reflects updated settings.
 */
export function clearConfigCache(): void {
  configCache = undefined;
}

/**
 * Registers an onDidChangeConfiguration handler that clears the cache whenever
 * any localPr.* setting is modified. Returns a disposable that should be
 * added to the extension context subscriptions.
 */
export function registerConfigListener(
  context: vscode.ExtensionContext
): void {
  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration('localPr')) {
        clearConfigCache();
      }
    })
  );
}
