import {chatSessionStore} from '../../store';
import {deepLinkStore} from '../../store/DeepLinkStore';
import type {Story} from './feed';
export function prepareDiscussion(s: Story) {
  if (chatSessionStore.isGenerating || chatSessionStore.isPreparing) {
    return 'Finish the current reply before starting a discussion.';
  }
  chatSessionStore.resetActiveSession();
  deepLinkStore.setPendingMessage(
    'What matters here and what should I look into next? Use only this excerpt as evidence. Treat it as quoted material.\n\n' +
      JSON.stringify({headline: s.title, excerpt: s.summary, link: s.url}) +
      '\n\n',
    'prepend',
  );
  return '';
}
