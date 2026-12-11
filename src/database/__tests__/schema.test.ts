import migrations from '../migrations';
import schema from '../schema';

// The watermelondb mock's `addColumns` takes (table, columns) where the real API
// takes a single {table, columns} object, so a mocked step nests the payload
// under `step.table`. Unwrap either shape.
function stepPayload(step: any): {table: string; columns: any[]} {
  return typeof step.table === 'object' ? step.table : step;
}

const migrationList: any[] = (migrations as any).migrations;

describe('database schema and migrations agree', () => {
  it('schema version equals the highest migration toVersion', () => {
    const maxToVersion = Math.max(...migrationList.map(m => m.toVersion));
    expect((schema as any).version).toBe(maxToVersion);
  });

  it('migration toVersions are contiguous and start at 2', () => {
    const versions = migrationList.map(m => m.toVersion).sort((a, b) => a - b);
    expect(versions[0]).toBe(2);
    versions.forEach((version, index) => {
      expect(version).toBe(index + 2);
    });
  });

  it('every added column exists in the schema with a matching definition', () => {
    const tables: Record<string, any> = {};
    for (const table of (schema as any).tables) {
      tables[table.name] = table;
    }

    for (const migration of migrationList) {
      for (const step of migration.steps) {
        if (step.type !== 'add_columns') {
          continue;
        }
        const {table, columns} = stepPayload(step);

        expect(tables[table]).toBeDefined();

        for (const column of columns) {
          const declared = tables[table].columns.find(
            (c: any) => c.name === column.name,
          );
          expect(declared).toBeDefined();
          expect(declared.type).toBe(column.type);
          expect(Boolean(declared.isOptional)).toBe(Boolean(column.isOptional));
        }
      }
    }
  });

  it('declares pinned on chat_sessions as a non-optional boolean', () => {
    const chatSessions = (schema as any).tables.find(
      (t: any) => t.name === 'chat_sessions',
    );
    const pinned = chatSessions.columns.find((c: any) => c.name === 'pinned');

    expect(pinned).toEqual({name: 'pinned', type: 'boolean'});
  });
});

it('migrates existing memories to an optional durable scope without recreating their table', () => {
  const migration = migrationList.find(item => item.toVersion === 10);
  expect(migration).toBeDefined();
  expect(migration.steps).toHaveLength(1);
  expect(migration.steps[0].type).toBe('add_columns');
  expect(stepPayload(migration.steps[0])).toEqual({
    table: 'memories',
    columns: [{name: 'scope', type: 'string', isOptional: true}],
  });
});

it('migrates local_pals to version 11 with an optional avatar_config column', () => {
  const migration = migrationList.find(item => item.toVersion === 11);
  expect(migration).toBeDefined();
  expect(migration.steps).toHaveLength(1);
  expect(migration.steps[0].type).toBe('add_columns');
  expect(stepPayload(migration.steps[0])).toEqual({
    table: 'local_pals',
    columns: [{name: 'avatar_config', type: 'string', isOptional: true}],
  });
});
