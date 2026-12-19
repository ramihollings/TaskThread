import {storyKey} from './discovery';
import {entry, tagsIn} from './recall';

export function suggestedTopic(text: string) {
  if (tagsIn(text).length) return;
  const words = text.replace(/https?:\/\/\S+/gi, ' ');
  const [topic] = entry('Note', '', {}, words, 0).topics;
  return topic ? '#' + topic.toLowerCase() : undefined;
}

// Advisory only. Two different passages from one article are distinct knots.
export function knotFingerprint(text: string) {
  return text
    .normalize('NFKC')
    .replace(/(?:^|\s)#[\p{L}\p{N}_-]+/gu, ' ')
    .replace(/https:\/\/\S+/gi, url => storyKey(url) || url)
    .trim()
    .replace(/\s+/g, ' ')
    .toLowerCase();
}
