import {getDefaultSandboxRunner} from '../sandbox/WebViewSandboxRunner';
import type {SandboxRunner} from '../sandbox/types';
import {
  SystemPromptContext,
  TalentEngine,
  TalentResult,
  ToolDefinition,
} from './types';

/**
 * Engine for a future `run_python` talent — deliberately NOT registered.
 *
 * TODO(python): Pyodide was evaluated on 2026-10-21 (pyodide 314.0.7 from
 * npm) and rejected for this build; see src/services/sandbox/README.md for
 * the measured numbers. In short: the runtime alone is 13.4 MB of assets
 * (≈6.3 MB after APK deflate — size alone would pass), but Pyodide's loader
 * fetches its WASM/stdlib from a URL base, and the sandbox WebView has an
 * opaque about:blank origin with nothing to fetch from. Loading it would
 * need a new native asset bridge (WebViewAssetLoader) or inlining ~13 MB
 * into the harness HTML — neither is a simple local-asset load — and
 * fetching it from a CDN at runtime is not acceptable for this app.
 * Measured cold `loadPyodide()` was also 11.7–14.3 s in Node on the build
 * VM, already over the sandbox's 10 s budget before any user code runs.
 *
 * The sandbox protocol/runner are language-agnostic and a stub Python
 * harness (`buildPythonSandboxHtml`) already settles runs routed here with
 * an explanatory error, so enabling this engine later is: bundle a runtime
 * behind a local-asset loader, implement the Python harness body, then
 * register this engine in registerDefaultTalents().
 */
export class RunPythonEngine implements TalentEngine {
  readonly name = 'run_python';
  readonly recommendedContextTokens = 1000;

  constructor(private runner: SandboxRunner = getDefaultSandboxRunner()) {}

  async execute(args: Record<string, any>): Promise<TalentResult> {
    const code = typeof args.code === 'string' ? args.code : '';
    if (!code.trim()) {
      return {
        type: 'error',
        summary: 'run_python: missing or empty "code" argument',
        errorMessage:
          'code argument is required and must be a non-empty string',
      };
    }

    let result;
    try {
      result = await this.runner.run({language: 'python', code});
    } catch (e) {
      const errMsg = e instanceof Error ? e.message : String(e);
      return {
        type: 'error',
        summary: `run_python: ${errMsg}`,
        errorMessage: errMsg,
      };
    }

    if (!result.ok) {
      const errMsg = result.error || 'sandbox execution failed';
      return {
        type: 'error',
        summary: `run_python: ${errMsg}`,
        errorMessage: errMsg,
      };
    }

    const lines: string[] = ['[run_python SUCCESS]'];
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

  systemPromptFragment(_ctx: SystemPromptContext): string | null {
    // Not registered, so never folded into a prompt today.
    return null;
  }

  toToolDefinition(): ToolDefinition {
    return {
      type: 'function',
      function: {
        name: 'run_python',
        description:
          'Execute Python in an on-device sandbox. NOT available in this build — no Python runtime is bundled.',
        parameters: {
          type: 'object',
          properties: {
            code: {
              type: 'string',
              description: 'Python code to execute.',
            },
          },
          required: ['code'],
        },
      },
    };
  }
}
