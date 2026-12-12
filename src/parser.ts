import type { ReviewComment, ReviewSeverity } from './types';

/**
 * Parses LLM output expecting a JSON array of review comments.
 * Primary path extracts and parses a JSON array (as instructed in the system prompt).
 * Falls back to regex extraction when JSON is malformed or wrapped in extra text.
 * All outputs are sanitized and validated.
 *
 * @param llmText Raw response text from Ollama
 * @returns Array of validated ReviewComment objects (never throws)
 */
export function parseReviewOutput(llmText: string): ReviewComment[] {
  if (!llmText || typeof llmText !== 'string' || !llmText.trim()) {
    return [];
  }

  const text = llmText.trim();

  // Primary path: JSON extraction and parse
  try {
    const jsonStr = extractJsonArray(text);
    if (jsonStr) {
      const parsed = JSON.parse(jsonStr);
      if (Array.isArray(parsed)) {
        return parsed
          .map((item: any) => sanitizeComment(item))
          .filter((c): c is ReviewComment => c !== null);
      }
    }
  } catch (err: any) {
    console.debug('LocalPR: JSON parse failed, using regex fallback', err.message);
  }

  // Fallback path: regex-based extraction
  return extractWithRegex(text);
}

/**
 * Extracts the first balanced JSON array from the text.
 */
function extractJsonArray(text: string): string | null {
  const startIdx = text.indexOf('[');
  if (startIdx === -1) return null;

  let bracketCount = 0;
  let inString = false;
  let escapeNext = false;
  let endIdx = -1;

  for (let i = startIdx; i < text.length; i++) {
    const char = text[i];

    if (escapeNext) {
      escapeNext = false;
      continue;
    }

    if (char === '\\') {
      escapeNext = true;
      continue;
    }

    if (char === '"' && !inString) {
      inString = true;
      continue;
    }
    if (char === '"' && inString) {
      inString = false;
      continue;
    }

    if (inString) continue;

    if (char === '[') bracketCount++;
    else if (char === ']') {
      bracketCount--;
      if (bracketCount === 0) {
        endIdx = i;
        break;
      }
    }
  }

  if (endIdx === -1) return null;
  return text.substring(startIdx, endIdx + 1);
}

/**
 * Normalizes and validates a single raw comment object.
 */
function sanitizeComment(raw: any): ReviewComment | null {
  if (!raw || typeof raw !== 'object') return null;

  const line = parseInt(raw.line, 10);
  if (!Number.isInteger(line) || line < 1) return null;

  const severity = normalizeSeverity(raw.severity);
  const message = String(raw.message || '').trim();
  const suggestion = String(raw.suggestion || '').trim();

  if (!message || !suggestion) return null;

  const comment: ReviewComment = {
    line,
    severity,
    message: message.length > 140 ? message.substring(0, 137) + '...' : message,
    suggestion: suggestion.length > 260 ? suggestion.substring(0, 257) + '...' : suggestion,
  };

  if (raw.fix && typeof raw.fix === 'string') {
    const fix = raw.fix.trim();
    if (fix.length > 5) comment.fix = fix;
  }

  return comment;
}

function normalizeSeverity(sev: any): ReviewSeverity {
  const s = String(sev || '')
    .toLowerCase()
    .trim();

  if (s === 'error' || s.startsWith('err')) return 'error';
  if (s === 'warning' || s.startsWith('warn')) return 'warning';
  return 'info';
}

/**
 * Regex-based fallback when JSON parsing fails.
 * Looks for structured comment objects and simple line-based patterns.
 */
function extractWithRegex(text: string): ReviewComment[] {
  const comments: ReviewComment[] = [];

  // Regex for JSON-like objects (handles escaped quotes)
  const jsonLikeRegex =
    /\{\s*"line"\s*:\s*(\d+).*?"severity"\s*:\s*"([^"]+)"[^}]*?"message"\s*:\s*"((?:[^"\\]|\\.)+)"[^}]*?"suggestion"\s*:\s*"((?:[^"\\]|\\.)+)"(?:[^}]*?"fix"\s*:\s*"((?:[^"\\]|\\.)+)"[^}]*)?\s*\}/gi;

  let match: RegExpExecArray | null;
  while ((match = jsonLikeRegex.exec(text)) !== null) {
    const [, lineStr, severityStr, messageRaw, suggestionRaw, fixRaw] = match;

    const comment: ReviewComment = {
      line: parseInt(lineStr, 10),
      severity: normalizeSeverity(severityStr),
      message: messageRaw.replace(/\\"/g, '"'),
      suggestion: suggestionRaw.replace(/\\"/g, '"'),
    };

    if (fixRaw) {
      comment.fix = fixRaw.replace(/\\"/g, '"').trim();
    }

    if (comment.message && comment.suggestion) {
      comments.push(comment);
    }
  }

  // Very simple line-based fallback when nothing matched
  if (comments.length === 0) {
    const simpleRegex = /line\s*(?:#|:)?.?(\d+).*?(error|warning|info|note).*?:\s*(.+?)(?=\n\s*(?:line|error|warning|info|\[|\{|$))/gi;
    while ((match = simpleRegex.exec(text)) !== null) {
      const [, lineStr, severityStr, message] = match;
      comments.push({
        line: parseInt(lineStr, 10),
        severity: normalizeSeverity(severityStr),
        message: message.trim().replace(/["*`]/g, ''),
        suggestion: 'Consider the project rules for this section.',
      });
    }
  }

  // Deduplicate by line
  const seen = new Set<number>();
  return comments.filter((c) => {
    if (seen.has(c.line)) return false;
    seen.add(c.line);
    return true;
  });
}
