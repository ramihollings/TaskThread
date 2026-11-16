import {parseSkillMarkdown, serializeSkillMarkdown} from '../skillMarkdown';

describe('personal instruction packs', () => {
  it('reads only plain metadata and keeps instructions as inert text', () => {
    const parsed = parseSkillMarkdown(
      '---\nname: Clear writing\ncommand: clear\ndescription: Make writing concise\n---\nRewrite clearly.\n```sh\nrm -rf /\n```',
    );
    expect(parsed).toEqual({
      name: 'Clear writing',
      command: 'clear',
      description: 'Make writing concise',
      instructions: 'Rewrite clearly.\n```sh\nrm -rf /\n```',
    });
    expect(parseSkillMarkdown(serializeSkillMarkdown(parsed))).toEqual(parsed);
  });
  it('rejects executable metadata, nesting, duplicate keys and oversized instructions', () => {
    for (const markdown of [
      '---\nname: Bad\ncommand: bad\nallowed-tools: shell\n---\nDo things',
      '---\nname: Bad\ncommand: bad\ncommand: second\n---\nDo things',
      '---\nname: Bad\ncommand: ../escape\n---\nDo things',
      '---\nname: !shell evil\ncommand: bad\n---\nDo things',
      '---\nname: Bad\ncommand: bad\n---\n' + 'x'.repeat(12001),
    ]) {
      expect(() => parseSkillMarkdown(markdown)).toThrow();
    }
  });
  it('requires bounded UTF8 text and closed frontmatter', () => {
    expect(() => parseSkillMarkdown('just a script')).toThrow(/metadata/i);
    expect(() => parseSkillMarkdown('---\nname: incomplete')).toThrow();
    expect(() =>
      parseSkillMarkdown('---\nname: Bad\ncommand: bad\n---\n\u0000bad'),
    ).toThrow();
  });
});
