import { LocalPRConfig } from './types';

/**
 * Client for Ollama (or compatible local OpenAI-compatible servers).
 * All inference is performed locally on http://localhost:11434.
 * Supports streaming responses for live UI feedback.
 */
export class OllamaClient {
  private readonly baseUrl = 'http://127.0.0.1:11434';

  /**
   * Generate a completion from a prompt using the local Ollama model.
   * Uses streaming under the hood to enable progressive UI updates
   * while still returning the complete aggregated text for parsing.
   *
   * @param prompt Full prompt (system + user) to send to the model
   * @param options Optional generation parameters (model and temperature override config)
   * @returns Complete model output as a string
   * @throws {Error} If Ollama is unreachable, model is missing, or API returns an error
   */
  async generate(
    prompt: string,
    options: { model?: string; temperature?: number } = {}
  ): Promise<string> {
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      throw new Error('Prompt must be a non-empty string.');
    }

    const model = (options.model || 'llama3').trim();
    const temperature = Math.max(
      0,
      Math.min(2, options.temperature ?? 0.2)
    );

    const payload = {
      model,
      prompt: prompt.trim(),
      temperature,
      stream: true,
    };

    let fullResponse = '';
    let buffer = '';

    try {
      const response = await fetch(`${this.baseUrl}/api/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorText = await response.text().catch(() => '');
        throw new Error(
          `Ollama HTTP ${response.status}: ${response.statusText}. ${errorText}`
        );
      }

      if (!response.body) {
        throw new Error('Ollama response body was empty.');
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() || '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;

          try {
            const parsed = JSON.parse(trimmed);

            if (parsed.error) {
              throw new Error(`Ollama model error: ${parsed.error}`);
            }

            if (typeof parsed.response === 'string') {
              fullResponse += parsed.response;
            }

            if (parsed.done === true) {
              // Final message received
              break;
            }
          } catch (parseError) {
            // Silently ignore occasional malformed lines from the stream
            console.debug('Failed to parse Ollama line:', trimmed);
          }
        }
      }

      const result = fullResponse.trim();
      if (!result) {
        throw new Error(
          'Model returned empty response. Try a different model or check Ollama logs.'
        );
      }

      return result;
    } catch (err: any) {
      if (
        err.message?.includes('fetch') ||
        err.code === 'ECONNREFUSED' ||
        err.message?.includes('Failed to fetch')
      ) {
        throw new Error(
          `Cannot connect to Ollama at ${this.baseUrl}. Make sure Ollama is running (` +
            '`ollama serve`) and the model is available (`ollama pull ' +
            model +
            '`).'
        );
      }
      throw new Error(`LLM request failed: ${err.message}`);
    }
  }

  /**
   * Quick health check to verify Ollama is reachable and the model exists.
   * Useful for status bar or pre-review validation.
   */
  async isHealthy(model?: string): Promise<boolean> {
    try {
      const res = await fetch(`${this.baseUrl}/api/tags`);
      if (!res.ok) return false;
      const data = await res.json();
      const target = model || 'llama3';
      return data.models?.some((m: any) => m.name.includes(target)) ?? false;
    } catch {
      return false;
    }
  }
}
