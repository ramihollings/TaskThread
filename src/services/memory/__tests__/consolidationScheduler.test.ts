import {
  runConsolidationIfIdle,
  type ConsolidationRunDeps,
  type ConsolidationRunner,
} from '../consolidationScheduler';
import type {ConsolidationOp, SessionLogEntry} from '../consolidation';
import type {MemoryRecord} from '../types';

function record(overrides: Partial<MemoryRecord> = {}): MemoryRecord {
  return {
    id: `mem-${Math.random().toString(36).slice(2)}`,
    kind: 'fact',
    title: 'title',
    content: 'content',
    links: [],
    pinnedToIndex: false,
    createdAt: 1000,
    updatedAt: 1000,
    ...overrides,
  };
}

function localRunner(response: string): ConsolidationRunner {
  return {kind: 'local', complete: jest.fn().mockResolvedValue(response)};
}

function baseDeps(overrides: Partial<ConsolidationRunDeps> = {}): ConsolidationRunDeps {
  const logs: SessionLogEntry[] = [
    {role: 'user', text: 'I moved to Lisbon.', createdAt: 2000},
  ];
  return {
    consolidationEnabled: true,
    cloudConsolidationEnabled: false,
    isBusy: () => false,
    hasDownloadedLocalModel: () => true,
    hasLoadedLocalModel: () => true,
    resolveLocalRunner: () => localRunner('{"ops": []}'),
    resolveCloudRunner: () => undefined,
    getRecentLogs: () => logs,
    getMemories: () => [record({id: 'm1', title: 'Lives in Berlin', content: 'Lives in Berlin.'})],
    lastConsolidationAt: null,
    applyOps: async () => ({applied: 0, skipped: []}),
    ...overrides,
  };
}

describe('runConsolidationIfIdle', () => {
  it('does not run mid-turn', async () => {
    const complete = jest.fn();
    const outcome = await runConsolidationIfIdle(
      baseDeps({
        isBusy: () => true,
        resolveLocalRunner: () => ({kind: 'local', complete}),
      }),
    );
    expect(outcome.status).toBe('skipped');
    if (outcome.status === 'skipped') {
      expect(outcome.reason).toBe('busy');
    }
    expect(complete).not.toHaveBeenCalled();
  });

  it('does not run when consolidation is turned off', async () => {
    const complete = jest.fn();
    const outcome = await runConsolidationIfIdle(
      baseDeps({
        consolidationEnabled: false,
        resolveLocalRunner: () => ({kind: 'local', complete}),
      }),
    );
    expect(outcome.status).toBe('skipped');
    if (outcome.status === 'skipped') {
      expect(outcome.reason).toBe('disabled');
    }
    expect(complete).not.toHaveBeenCalled();
  });

  it('skips with a plain note when no local model is downloaded', async () => {
    const outcome = await runConsolidationIfIdle(
      baseDeps({
        hasDownloadedLocalModel: () => false,
        hasLoadedLocalModel: () => false,
      }),
    );
    expect(outcome.status).toBe('skipped');
    if (outcome.status === 'skipped') {
      expect(outcome.reason).toBe('no-local-model-downloaded');
      expect(outcome.note).toMatch(/no local model is downloaded/i);
    }
  });

  it('skips when a local model is downloaded but not loaded', async () => {
    const outcome = await runConsolidationIfIdle(
      baseDeps({hasLoadedLocalModel: () => false}),
    );
    expect(outcome.status).toBe('skipped');
    if (outcome.status === 'skipped') {
      expect(outcome.reason).toBe('local-model-not-loaded');
    }
  });

  it('never uses the cloud runner when cloud consolidation is off', async () => {
    const cloudComplete = jest.fn().mockResolvedValue('{"ops": []}');
    const outcome = await runConsolidationIfIdle(
      baseDeps({
        hasLoadedLocalModel: () => false,
        cloudConsolidationEnabled: false,
        resolveCloudRunner: () => ({kind: 'cloud', complete: cloudComplete}),
      }),
    );
    expect(outcome.status).toBe('skipped');
    expect(cloudComplete).not.toHaveBeenCalled();
  });

  it('uses the cloud runner only when explicitly opted in', async () => {
    const cloudComplete = jest
      .fn()
      .mockResolvedValue('{"ops": [{"op": "delete", "id": "m1"}]}');
    const applyOps = jest.fn().mockResolvedValue({applied: 1, skipped: []});
    const outcome = await runConsolidationIfIdle(
      baseDeps({
        hasLoadedLocalModel: () => false,
        cloudConsolidationEnabled: true,
        resolveCloudRunner: () => ({kind: 'cloud', complete: cloudComplete}),
        applyOps,
      }),
    );
    expect(cloudComplete).toHaveBeenCalledTimes(1);
    expect(outcome.status).toBe('ran');
    if (outcome.status === 'ran') {
      expect(outcome.usedCloud).toBe(true);
      expect(outcome.applied).toBe(1);
    }
  });

  it('prefers the local runner even when cloud consolidation is on', async () => {
    const localComplete = jest.fn().mockResolvedValue('{"ops": []}');
    const cloudComplete = jest.fn().mockResolvedValue('{"ops": []}');
    const outcome = await runConsolidationIfIdle(
      baseDeps({
        cloudConsolidationEnabled: true,
        resolveLocalRunner: () => ({kind: 'local', complete: localComplete}),
        resolveCloudRunner: () => ({kind: 'cloud', complete: cloudComplete}),
      }),
    );
    expect(localComplete).toHaveBeenCalledTimes(1);
    expect(cloudComplete).not.toHaveBeenCalled();
    if (outcome.status === 'ran') {
      expect(outcome.usedCloud).toBe(false);
    }
  });

  it('runs on-device, parses ops and applies them', async () => {
    const applyOps = jest.fn().mockResolvedValue({applied: 2, skipped: []});
    const outcome = await runConsolidationIfIdle(
      baseDeps({
        resolveLocalRunner: () =>
          localRunner(
            '{"ops": [{"op": "correct", "id": "m1", "content": "Lives in Lisbon."}, {"op": "add", "kind": "fact", "title": "City", "content": "Lives in Lisbon."}]}',
          ),
        applyOps,
      }),
    );
    expect(outcome.status).toBe('ran');
    expect(applyOps).toHaveBeenCalledTimes(1);
    const ops = applyOps.mock.calls[0][0] as ConsolidationOp[];
    expect(ops).toHaveLength(2);
    expect(ops[0]).toEqual({
      op: 'correct',
      id: 'm1',
      title: undefined,
      content: 'Lives in Lisbon.',
    });
    if (outcome.status === 'ran') {
      expect(outcome.applied).toBe(2);
      expect(outcome.usedCloud).toBe(false);
    }
  });

  it('skips when there is nothing new since the last run', async () => {
    const complete = jest.fn();
    const outcome = await runConsolidationIfIdle(
      baseDeps({
        lastConsolidationAt: 3000,
        resolveLocalRunner: () => ({kind: 'local', complete}),
      }),
    );
    expect(outcome.status).toBe('skipped');
    if (outcome.status === 'skipped') {
      expect(outcome.reason).toBe('no-new-activity');
    }
    expect(complete).not.toHaveBeenCalled();
  });

  it('skips when there is no recent chat at all', async () => {
    const outcome = await runConsolidationIfIdle(
      baseDeps({getRecentLogs: () => []}),
    );
    expect(outcome.status).toBe('skipped');
    if (outcome.status === 'skipped') {
      expect(outcome.reason).toBe('no-recent-chat');
    }
  });

  it('reports failure without crashing when the runner throws', async () => {
    const outcome = await runConsolidationIfIdle(
      baseDeps({
        resolveLocalRunner: () => ({
          kind: 'local',
          complete: jest.fn().mockRejectedValue(new Error('context released')),
        }),
      }),
    );
    expect(outcome.status).toBe('failed');
    if (outcome.status === 'failed') {
      expect(outcome.error).toBe('context released');
    }
  });

  it('reports failure when the model answer is not usable JSON', async () => {
    const outcome = await runConsolidationIfIdle(
      baseDeps({
        resolveLocalRunner: () => localRunner('just some prose, no JSON'),
      }),
    );
    expect(outcome.status).toBe('failed');
  });
});
