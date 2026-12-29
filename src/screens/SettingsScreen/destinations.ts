import {standalone} from '../../config/distribution';
import {ROUTES} from '../../utils/navigationConstants';

export const assistant = {
  title: 'Assistant settings',
  icon: 'tune-variant',
  description: 'On-device models and online providers',
  route: ROUTES.MODELS,
  keywords:
    'hugging face huggingface downloads local gguf chat cloud openai xai grok chatgpt gemini anthropic api keys providers connected accounts openrouter custom server',
} as const;

export const avatar = {
  title: 'Personalize avatar',
  icon: 'orbit',
  description: 'Home · Tap the avatar',
  route: ROUTES.THREAD,
  section: 'avatar',
  keywords: 'customize colour color motion loop knot settings',
} as const;

export const pages = {
  appearance: {
    title: 'Appearance & voice',
    icon: 'palette-outline',
    description: 'Theme, language and speech',
    section: 'appearance',
    route: ROUTES.SETTINGS,
    keywords:
      'dark light mode tts read aloud settings daily briefings morning evening',
  },
  privacy: {
    title: 'Data & privacy',
    icon: 'shield-lock-outline',
    description: 'Sync, backups and offline controls',
    route: ROUTES.SETTINGS,
    section: 'privacy',
    keywords:
      'offline stay this device local only settings restore encrypted back up memories backup drive ' +
      (standalone ? 'sync account cloud webdav nextcloud' : ''),
  },
  help: {
    title: 'Help & about',
    icon: 'help-circle-outline',
    description: 'Guides, version and credits',
    route: ROUTES.SETTINGS,
    section: 'help',
    keywords: 'support troubleshooting license mit knowledge base app info',
  },
  advanced: {
    title: 'Advanced',
    icon: 'tune',
    description: 'Integrations, performance and diagnostics',
    route: ROUTES.SETTINGS,
    section: 'advanced',
    keywords:
      'system cache gpu cpu battery loading startup context attention threads speculative mmap mlock internet search token crash legacy subscriptions billing tavily brave serper',
  },
} as const;

export type Section = keyof typeof pages | 'home';

export const isSection = (value: unknown): value is Section =>
  value === 'home' ||
  (typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(pages, value));
