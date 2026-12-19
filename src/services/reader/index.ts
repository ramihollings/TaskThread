import {readPublic} from '../interests/store';
import {parseArticle, publicPage} from './article';

export {parseArticle, readingMinutes, type Article} from './article';

// Call only in response to an explicit request to read this page.
export async function readArticle(url: string, signal: AbortSignal) {
  const source = publicPage(url);
  if (!source) throw Error('Use a public HTTPS link to load an article.');
  return parseArticle(await readPublic(source, false, signal), source);
}
