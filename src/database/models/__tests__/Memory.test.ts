import Memory from '../Memory';
function model(scope?: string | null): Memory {
  const record = Object.create(Memory.prototype);
  const values = {
    id: 'memory',
    kind: 'fact',
    title: 'Note',
    content: 'Saved text',
    links: '[]',
    pinnedToIndex: false,
    scope,
    createdAt: new Date(1),
    updatedAt: new Date(2),
  };
  for (const [key, value] of Object.entries(values)) {
    Object.defineProperty(record, key, {
      value,
      writable: true,
      configurable: true,
    });
  }
  return record;
}
describe('memory scope database upgrade', () => {
  it('preserves existing note fields and interprets v9 missing scope as global', () => {
    for (const scope of [undefined, null, '']) {
      expect(model(scope).toMemoryRecord()).toEqual(
        expect.objectContaining({
          id: 'memory',
          title: 'Note',
          content: 'Saved text',
          createdAt: 1,
          updatedAt: 2,
          scope: 'global',
        }),
      );
    }
  });
  it('preserves project and malformed scopes instead of broadening them', () => {
    expect(model('project:deleted').toMemoryRecord().scope).toBe(
      'project:deleted',
    );
    expect(model('invalid-scope').toMemoryRecord().scope).toBe('invalid-scope');
  });
});
