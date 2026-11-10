import {getDefaultSandboxRunner} from '../sandbox/WebViewSandboxRunner';
import type {SandboxRunner} from '../sandbox/types';
import {
  SystemPromptContext,
  TalentEngine,
  TalentResult,
  ToolDefinition,
} from './types';

/** Model-supplied code longer than this is rejected without executing. */
const MAX_CODE_CHARS = 20_000;

/**
 * Engine for the `run_javascript` talent.
 *
 * Executes JavaScript in the on-device WebView sandbox (see
 * src/services/sandbox): no network, no filesystem, no DOM storage, no
 * native APIs — the only way out is a single validated postMessage carrying
 * console output and the completion value. The runner is injectable so
 * tests substitute a fake instead of a real WebView.
 */
export class RunJavascriptEngine implements TalentEngine {
  readonly name = 'run_javascript';
  readonly recommendedContextTokens = 1000;

  constructor(private runner: SandboxRunner = getDefaultSandboxRunner()) {}

  async execute(args: Record<string, any>): Promise<TalentResult> {
    const code = typeof args.code === 'string' ? args.code : '';
    if (!code.trim()) {
      return {
        type: 'error',
        summary: 'run_javascript: missing or empty "code" argument',
        errorMessage:
          'code argument is required and must be a non-empty string',
      };
    }
    if (code.length > MAX_CODE_CHARS) {
      return {
        type: 'error',
        summary: `run_javascript: "code" argument is too long (${code.length} chars, max ${MAX_CODE_CHARS})`,
        errorMessage: `code argument exceeds the ${MAX_CODE_CHARS}-character limit`,
      };
    }

    let result;
    try {
      result = await this.runner.run({language: 'javascript', code});
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : String(e);
      return {
        type: 'error',
        summary: `run_javascript: ${errMsg}`,
        errorMessage: errMsg,
      };
    }

    if (!result.ok) {
      const errMsg = result.error || 'sandbox execution failed';
      return {
        type: 'error',
        summary: `run_javascript: ${errMsg}`,
        errorMessage: errMsg,
      };
    }

    const lines: string[] = ['[run_javascript SUCCESS]'];
    if (result.logs.length > 0) {
      lines.push('Console output:');
      for (const entry of result.logs) {
        lines.push(`${entry.level}: ${entry.text}`);
      }
    }
    lines.push(`Result: ${result.value}`);
    if (result.truncated) {
      lines.push('[output truncated]');
    }
    return {type: 'text', summary: lines.join('\n')};
  }

  systemPromptFragment(_ctx: SystemPromptContext): string {
    return (
      'You can run JavaScript in an on-device sandbox with run_javascript. ' +
      'Use it for calculations, data parsing/formatting, and text transformation instead of guessing or doing fragile mental math; end the code with a `return` statement to get a value back.'
    );
  }

  toToolDefinition(): ToolDefinition {
    return {
      type: 'function',
      function: {
        name: 'run_javascript',
        description:
          'Execute JavaScript in an on-device sandbox for calculations, data parsing/formatting, and text transformation. Returns console output plus the final value (end the code with a `return` statement; top-level `await` is supported). The sandbox has NO network, NO filesystem, and NO native/device APIs — pure computation only. Execution is limited to 10 seconds.',
        parameters: {
          type: 'object',
          properties: {
            code: {
              type: 'string',
              description:
                'JavaScript code to execute, e.g. "const xs = [3,1,2]; return xs.sort((a,b) => a-b);". Use console.log(...) for intermediate output and `return` for the final value.',
            },
          },
          required: ['code'],
        },
      },
    };
  }
}
