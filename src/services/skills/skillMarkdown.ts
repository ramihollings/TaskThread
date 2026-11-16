import {
  MAX_SKILL_FILE_BYTES,
  utf8Size,
  validateSkillDraft,
  type SkillDraft,
} from './types';

/** Deliberately small text format; no YAML constructors, scripts, includes or tool metadata. */
export function parseSkillMarkdown(markdown: string): SkillDraft {
  if (
    typeof markdown !== 'string' ||
    utf8Size(markdown) > MAX_SKILL_FILE_BYTES
  ) {
    throw new Error('SKILL.md must be a text file smaller than 48 KB.');
  }
  const text = markdown.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const match = /^---\n([\s\S]*?)\n---(?:\n|$)([\s\S]*)$/.exec(text);
  if (!match) {
    throw new Error(
      'SKILL.md needs metadata between two --- lines, followed by instructions.',
    );
  }
  const metadata: Record<string, string> = Object.create(null);
  for (const line of match[1].split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) {
      continue;
    }
    const field = /^(name|command|description):[ \t]*(.*)$/.exec(line);
    if (!field || Object.prototype.hasOwnProperty.call(metadata, field[1])) {
      throw new Error(
        'Metadata supports one plain name, command and description only. Tools, scripts and nested YAML are not supported.',
      );
    }
    let value = field[2].trim();
    if (value.startsWith('"')) {
      try {
        value = JSON.parse(value);
      } catch {
        throw new Error('Invalid quoted metadata.');
      }
      if (typeof value !== 'string') {
        throw new Error('Metadata must be plain text.');
      }
    } else if (value.startsWith("'")) {
      if (!value.endsWith("'") || value.length < 2) {
        throw new Error('Invalid quoted metadata.');
      }
      value = value.slice(1, -1).replace(/''/g, "'");
    } else if (/^[!&*|>[\]{}]/.test(value)) {
      throw new Error(
        'Metadata must be plain text; YAML directives and objects are not supported.',
      );
    }
    metadata[field[1]] = value;
  }
  const name = metadata.name || '';
  return validateSkillDraft({
    name,
    command: metadata.command || name.toLowerCase().replace(/\s+/g, '-'),
    description: metadata.description || '',
    instructions: match[2],
  });
}

export function serializeSkillMarkdown(input: SkillDraft): string {
  const skill = validateSkillDraft(input);
  return `---\nname: ${JSON.stringify(skill.name)}\ncommand: ${skill.command}\ndescription: ${JSON.stringify(skill.description)}\n---\n\n${skill.instructions}\n`;
}
