import {SkillStore, SKILLS_STORAGE_KEY} from '../SkillStore';
import type {SkillStorage} from '../../services/skills/types';

function memoryStorage() {
  const map = new Map<string, string>();
  const storage: SkillStorage = {
    getItem: async key => map.get(key) ?? null,
    setItem: async (key, value) => {
      map.set(key, value);
    },
  };
  return {map, storage};
}
const draft = {
  name: 'Clear writing',
  command: 'clear',
  description: 'Edit prose',
  instructions: 'Rewrite clearly. Do not invent facts.',
};

describe('SkillStore', () => {
  it('serializes mutations, survives reload, and invokes only an explicit first command', async () => {
    const {storage} = memoryStorage();
    const store = new SkillStore(storage);
    const [skill] = await Promise.all([
      store.save(draft),
      store.save({...draft, command: 'concise'}),
    ]);
    const reloaded = new SkillStore(storage);
    await reloaded.load();
    expect(reloaded.skills).toHaveLength(2);
    expect(reloaded.resolveInvocation('/clear improve this')).toEqual({
      text: 'improve this',
      skillId: skill.id,
      prompt: draft.instructions,
    });
    expect(reloaded.resolveInvocation('Please /clear this')).toEqual({
      text: 'Please /clear this',
    });
    expect(reloaded.resolveInvocation('/unknown text')).toEqual({
      text: '/unknown text',
    });
    expect(reloaded.resolveInvocation('/clearance text')).toEqual({
      text: '/clearance text',
    });
    await reloaded.remove(skill.id);
    const third = new SkillStore(storage);
    await third.load();
    expect(third.skills).toHaveLength(1);
  });
  it('rejects duplicate commands without replacing existing work', async () => {
    const {storage} = memoryStorage();
    const store = new SkillStore(storage);
    const skill = await store.save(draft);
    await expect(store.save({...draft, name: 'Other'})).rejects.toThrow(
      /command/i,
    );
    await store.save({...draft, name: 'Updated'}, skill.id);
    expect(store.skills).toHaveLength(1);
    expect(store.skills[0].name).toBe('Updated');
  });
  it('keeps saved and visible state unchanged after a failed write', async () => {
    const {storage, map} = memoryStorage();
    const store = new SkillStore(storage);
    await store.save(draft);
    const before = map.get(SKILLS_STORAGE_KEY);
    storage.setItem = async () => {
      throw new Error('Disk full');
    };
    await expect(store.save({...draft, command: 'other'})).rejects.toThrow(
      'Disk full',
    );
    expect(store.skills).toHaveLength(1);
    expect(map.get(SKILLS_STORAGE_KEY)).toBe(before);
  });
  it('refuses to overwrite corrupt saved data', async () => {
    const {storage, map} = memoryStorage();
    map.set(SKILLS_STORAGE_KEY, '{broken');
    const store = new SkillStore(storage);
    await expect(store.load()).rejects.toThrow();
    await expect(store.save(draft)).rejects.toThrow();
    expect(map.get(SKILLS_STORAGE_KEY)).toBe('{broken');
  });
});
