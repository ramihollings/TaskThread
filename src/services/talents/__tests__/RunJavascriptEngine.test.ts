import {RunJavascriptEngine} from '../RunJavascriptEngine';
import {RunPythonEngine} from '../RunPythonEngine';
import {
  deriveToolSchemas,
  registerDefaultTalents,
  resetRegisteredFlag,
  talentRegistry,
} from '../index';
import type {SandboxResult, SandboxRunner} from '../../sandbox/types';

const okResult = (overrides: Partial<SandboxResult> = {}): SandboxResult => ({
  ok: true,
  value: '42',
  logs: [],
  truncated: false,
  ...overrides,
});

const fakeRunner = (impl?: SandboxRunner['run']): SandboxRunner & {run: jest.Mock} => ({
  run: jest.fn(impl ?? (async () => okResult())),
});

describe('RunJavascriptEngine', () => {
  it('exposes name "run_javascript"', () => {
    expect(new RunJavascriptEngine(fakeRunner()).name).toBe('run_javascript');
  });

  it('runs code through the runner and formats logs + value', async () => {
    const runner = fakeRunner(async () =>
      okResult({logs: [{level: 'log', text: 'sorting'}, {level: 'warn', text: 'careful'}]}),
    );
    const engine = new RunJavascriptEngine(runner);
    const result = await engine.execute({code: 'return [3,1,2].sort()'});
    expect(runner.run).toHaveBeenCalledWith({
      language: 'javascript',
      code: 'return [3,1,2].sort()',
    });
    expect(result.type).toBe('text');
    expect(result.summary).toContain('log: sorting');
    expect(result.summary).toContain('warn: careful');
    expect(result.summary).toContain('Result: 42');
  });

  it('notes truncation in the summary', async () => {
    const engine = new RunJavascriptEngine(
      fakeRunner(async () => okResult({truncated: true})),
    );
    const result = await engine.execute({code: 'return 1'});
    expect(result.type).toBe('text');
    expect(result.summary).toContain('[output truncated]');
  });

  it('maps a sandbox error result to a TalentResult error', async () => {
    const engine = new RunJavascriptEngine(
      fakeRunner(async () =>
        okResult({ok: false, value: '', error: 'ReferenceError: x is not defined'}),
      ),
    );
    const result = await engine.execute({code: 'return x'});
    expect(result.type).toBe('error');
    if (result.type === 'error') {
      expect(result.errorMessage).toBe('ReferenceError: x is not defined');
      expect(result.summary).toContain('run_javascript:');
    }
  });

  it('maps a runner rejection (e.g. timeout plumbing) to an error', async () => {
    const engine = new RunJavascriptEngine(
      fakeRunner(async () => {
        throw new Error('sandbox execution timed out after 10000ms');
      }),
    );
    const result = await engine.execute({code: 'while (true) {}'});
    expect(result.type).toBe('error');
    if (result.type === 'error') {
      expect(result.errorMessage).toMatch(/timed out/);
    }
  });

  it('rejects missing/empty/non-string code without calling the runner', async () => {
    const runner = fakeRunner();
    const engine = new RunJavascriptEngine(runner);
    for (const args of [{}, {code: ''}, {code: '   '}, {code: 42 as any}]) {
      const result = await engine.execute(args);
      expect(result.type).toBe('error');
    }
    expect(runner.run).not.toHaveBeenCalled();
  });

  it('rejects oversized code without calling the runner', async () => {
    const runner = fakeRunner();
    const engine = new RunJavascriptEngine(runner);
    const result = await engine.execute({code: 'x'.repeat(20001)});
    expect(result.type).toBe('error');
    expect(runner.run).not.toHaveBeenCalled();
  });

  it('has a valid tool definition', () => {
    const def = new RunJavascriptEngine(fakeRunner()).toToolDefinition();
    expect(def.type).toBe('function');
    expect(def.function.name).toBe('run_javascript');
    expect(def.function.description).toMatch(/NO network/);
    expect(def.function.parameters.required).toEqual(['code']);
    expect(def.function.parameters.properties.code.type).toBe('string');
  });

  it('system prompt fragment tells the model when to use it', () => {
    const fragment = new RunJavascriptEngine(
      fakeRunner(),
    ).systemPromptFragment({
      now: new Date(),
      maxToolTurns: 8,
      activeTalents: new Set(['run_javascript']),
    });
    expect(fragment).toContain('run_javascript');
    expect(fragment).toMatch(/instead of guessing/);
  });
});

describe('registration', () => {
  beforeEach(() => {
    talentRegistry.reset();
    resetRegisteredFlag();
  });

  it('registerDefaultTalents registers run_javascript but NOT run_python', () => {
    registerDefaultTalents();
    expect(talentRegistry.has('run_javascript')).toBe(true);
    expect(talentRegistry.has('run_python')).toBe(false);
    const names = deriveToolSchemas().map(s => s.function.name);
    expect(names).toContain('run_javascript');
    expect(names).not.toContain('run_python');
  });
});

describe('RunPythonEngine (unregistered, runtime not bundled)', () => {
  it('surfaces the stub-harness error through the runner', async () => {
    const runner = fakeRunner(async () =>
      okResult({
        ok: false,
        value: '',
        error:
          'Python is not available in this build: no Python runtime is bundled (see src/services/sandbox/README.md). Use run_javascript instead.',
      }),
    );
    const engine = new RunPythonEngine(runner);
    const result = await engine.execute({code: 'print(1)'});
    expect(runner.run).toHaveBeenCalledWith({language: 'python', code: 'print(1)'});
    expect(result.type).toBe('error');
    if (result.type === 'error') {
      expect(result.errorMessage).toMatch(/not available in this build/);
    }
  });

  it('rejects missing code without calling the runner', async () => {
    const runner = fakeRunner();
    const result = await new RunPythonEngine(runner).execute({});
    expect(result.type).toBe('error');
    expect(runner.run).not.toHaveBeenCalled();
  });

  it('has no system prompt fragment while unregistered', () => {
    const fragment = new RunPythonEngine(fakeRunner()).systemPromptFragment({
      now: new Date(),
      maxToolTurns: 8,
      activeTalents: new Set(['run_python']),
    });
    expect(fragment).toBeNull();
  });
});
