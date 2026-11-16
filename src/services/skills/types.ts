/** User-owned instructions. These records never grant tools or execute files. */
export interface SkillDraft {
  command: string;
  name: string;
  description: string;
  instructions: string;
}
export interface PersonalSkill extends SkillDraft {
  id: string;
  createdAt: number;
  updatedAt: number;
}
export interface SkillStorage {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
}
export const MAX_SKILLS = 40;
export const MAX_SKILL_INSTRUCTIONS = 12000;
export const MAX_SKILL_FILE_BYTES = 48 * 1024;
export const MAX_SKILLS_STORAGE_BYTES = 1024 * 1024;
export const SKILL_COMMAND_PATTERN = /^[a-z][a-z0-9-]{0,31}$/;

export function utf8Size(text: string): number {
  let bytes = 0;
  for (const char of text) {
    const point = char.codePointAt(0)!;
    bytes += point < 128 ? 1 : point < 2048 ? 2 : point < 65536 ? 3 : 4;
  }
  return bytes;
}

export function validateSkillDraft(input: SkillDraft): SkillDraft {
  if (
    !input ||
    ['name', 'command', 'description', 'instructions'].some(
      key =>
        typeof (input as unknown as Record<string, unknown>)[key] !== 'string',
    )
  ) {
    throw new Error(
      'A skill needs a name, command, description and instructions.',
    );
  }
  const draft = {
    name: input.name.trim(),
    command: input.command.trim().toLowerCase(),
    description: input.description.trim(),
    instructions: input.instructions.trim(),
  };
  if (!SKILL_COMMAND_PATTERN.test(draft.command)) {
    throw new Error(
      'Use a command beginning with a letter, followed by letters, numbers or hyphens (up to 32 characters).',
    );
  }
  if (!draft.name || draft.name.length > 60 || /[\r\n]/.test(draft.name)) {
    throw new Error('Use a name of 1–60 characters on one line.');
  }
  if (draft.description.length > 280 || /[\r\n]/.test(draft.description)) {
    throw new Error('Keep the description on one line, up to 280 characters.');
  }
  if (
    !draft.instructions ||
    draft.instructions.length > MAX_SKILL_INSTRUCTIONS
  ) {
    throw new Error(
      `Instructions must contain 1–${MAX_SKILL_INSTRUCTIONS} characters.`,
    );
  }
  if (
    Object.values(draft).some(value =>
      // eslint-disable-next-line no-control-regex -- Imported instructions permit tabs/newlines but reject the remaining control characters.
      /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value),
    )
  ) {
    throw new Error('Skill text contains unsupported control characters.');
  }
  return draft;
}
