/**
 * Constructs a detailed, system-oriented prompt that instructs the local LLM
 * to return a structured JSON array of review comments. The prompt is
 * deliberately engineered for high-quality, parseable output from models
 * such as Llama 3, Mistral, and Phi-3.
 *
 * @param code The full source text (or diff) to be reviewed
 * @param languageId Language identifier (e.g. "typescript", "python")
 * @param rules Project or default rules loaded from loadRules()
 * @param isDiff Whether the provided code represents a git diff
 * @returns Complete prompt string ready for OllamaClient.generate()
 */
export function buildReviewPrompt(
  code: string,
  languageId: string,
  rules: string,
  isDiff: boolean = false
): string {
  if (!code || typeof code !== 'string') {
    throw new Error('Code must be a non-empty string.');
  }
  if (!languageId || typeof languageId !== 'string') {
    throw new Error('languageId must be a non-empty string.');
  }
  if (!rules || typeof rules !== 'string') {
    throw new Error('Rules must be a non-empty string.');
  }

  const contextType = isDiff ? 'git diff' : `${languageId} source file`;
  const focusInstruction = isDiff
    ? 'Focus exclusively on the changed lines (those prefixed with +). Ignore unchanged context.'
    : 'Review the entire file for issues.';

  const system = `You are an expert code reviewer working completely offline. Your task is to review the provided ${contextType} against the project rules below.

PROJECT RULES:
${rules}

REVIEW FOCUS:
- Security, performance, correctness, maintainability, and readability
- Language-specific best practices for ${languageId}
- Only report issues that violate the rules or are objectively problematic
- ${focusInstruction}

OUTPUT REQUIREMENTS:
- Respond with **nothing but a single valid JSON array**.
- The array may be empty if no issues are found: []
- Each object must contain exactly these keys:
  - line: integer (1-based line number that the comment applies to)
  - severity: "error" | "warning" | "info"
  - message: short description (max 110 characters)
  - suggestion: concrete, actionable advice
  - fix: optional string containing the exact replacement code snippet (only include when a clear patch exists)

Example of correct output:
[
  {
    "line": 42,
    "severity": "warning",
    "message": "Potential SQL injection via string concatenation",
    "suggestion": "Use a parameterized query instead of direct interpolation.",
    "fix": "db.query('SELECT * FROM users WHERE id = ?', [userId]);"
  }
]

Do not include any explanation, markdown, code fences, or text outside the JSON array.`;

  const user = `Review the following ${contextType}:

\`\`\`${languageId}
${code}
\`\`\`

JSON array of review comments:`;

  return `${system}

${user}`;
}
