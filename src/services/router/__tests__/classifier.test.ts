import {classifyRoutingTask, CLOUD_THRESHOLD} from '../classifier';

describe('classifyRoutingTask', () => {
  it('routes a greeting to local', () => {
    const result = classifyRoutingTask({text: 'hi'});
    expect(result.tier).toBe('local');
    expect(result.score).toBeLessThan(CLOUD_THRESHOLD);
  });

  it('routes a short draft request to local', () => {
    const result = classifyRoutingTask({
      text: 'draft a short reply to my landlord about the leak',
    });
    expect(result.tier).toBe('local');
  });

  it('routes a short factual question to local', () => {
    const result = classifyRoutingTask({
      text: 'what is the capital of France?',
    });
    expect(result.tier).toBe('local');
  });

  it('routes a short summary of a short text to local', () => {
    const result = classifyRoutingTask({
      text: 'summarise this paragraph in one sentence: the cat sat on the mat all afternoon.',
    });
    expect(result.tier).toBe('local');
  });

  it('keeps a single short hard ask local (small code function)', () => {
    const result = classifyRoutingTask({
      text: 'write a python function to sort a list of numbers',
    });
    expect(result.tier).toBe('local');
    expect(
      result.signals.some(s => s.key === 'hard-intent'),
    ).toBe(true);
  });

  it('escalates debugging plus a long paste to cloud', () => {
    const paste = 'Traceback: NullPointerException at line 42. '.repeat(40);
    const result = classifyRoutingTask({
      text: `debug this crash: ${paste}`,
    });
    expect(result.tier).toBe('cloud');
    expect(result.score).toBeGreaterThanOrEqual(CLOUD_THRESHOLD);
  });

  it('escalates long-form writing to cloud', () => {
    const result = classifyRoutingTask({
      text: 'write an essay about the history of the printing press and its impact on literacy in Europe, covering at least five major developments in detail',
    });
    expect(result.tier).toBe('cloud');
  });

  it('escalates analysis of a long pasted document to cloud', () => {
    const doc = 'The quarterly report shows revenue growth across regions. '.repeat(
      120,
    );
    const result = classifyRoutingTask({
      text: `analyse this report and compare the arguments: ${doc}`,
    });
    expect(result.tier).toBe('cloud');
  });

  it('keeps summarising a long document local (summaries are local-friendly)', () => {
    const doc = 'The quarterly report shows revenue growth. '.repeat(130);
    const result = classifyRoutingTask({text: `summarise this: ${doc}`});
    expect(result.tier).toBe('local');
  });

  it('escalates a long conversation plus a hard ask to cloud', () => {
    const result = classifyRoutingTask({
      text: 'compare the two approaches we discussed and evaluate which is better',
      historyTurns: 14,
    });
    expect(result.tier).toBe('cloud');
  });

  it('escalates images without local vision to cloud', () => {
    const result = classifyRoutingTask({
      text: 'what is in this photo?',
      hasImages: true,
      localVisionActive: false,
    });
    expect(result.tier).toBe('cloud');
    expect(
      result.signals.some(s => s.key === 'images-no-local-vision'),
    ).toBe(true);
  });

  it('keeps images local when the local model has vision', () => {
    const result = classifyRoutingTask({
      text: 'what is in this photo?',
      hasImages: true,
      localVisionActive: true,
    });
    expect(result.tier).toBe('local');
  });

  it('is deterministic: same input, same decision and score', () => {
    const input = {
      text: 'debug this crash: ' + 'error at line 1. '.repeat(50),
      historyTurns: 8,
    };
    expect(classifyRoutingTask(input)).toEqual(classifyRoutingTask(input));
  });

  it('explains itself: every cloud decision carries at least one reason', () => {
    const result = classifyRoutingTask({
      text: 'write an essay about the fall of Rome',
    });
    expect(result.tier).toBe('cloud');
    expect(result.signals.length).toBeGreaterThan(0);
    expect(result.signals.every(s => s.label.length > 0)).toBe(true);
  });

  it('handles empty text as local', () => {
    expect(classifyRoutingTask({text: ''}).tier).toBe('local');
    expect(classifyRoutingTask({text: '   '}).tier).toBe('local');
  });
});
