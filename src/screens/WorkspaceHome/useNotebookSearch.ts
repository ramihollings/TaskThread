import {useEffect, useState} from 'react';
import {semanticScores} from '../../services/memory/semanticPack';
import {candidates, type Entry} from '../../services/notebook/recall';
import type {
  DocumentSource,
  DocumentRecord,
} from '../../services/documents/types';
import {documentStore} from '../../store/DocumentStore';

type Result = {
  items: Entry[];
  query: string;
  scores: Map<string, number> | undefined;
};
export function useLocalSimilarity(
  items: Entry[],
  text: string,
  visible: boolean,
) {
  const query = text.trim();
  const [result, set] = useState<Result>();
  const enabled =
    visible &&
    !!items.length &&
    query.length >= 3 &&
    !/(^|\s)#|^https:\/\//i.test(query);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const timeout = setTimeout(async () => {
      const scores = await semanticScores(
        query,
        candidates(items),
        () => active,
      );
      if (active) set({query, items, scores});
    }, 350);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [items, query, enabled]);
  const resolved = enabled && result?.items === items && result.query === query;
  return {
    scores: resolved ? result.scores : undefined,
    pending: enabled && !resolved,
  };
}

export function usePassages(
  query: string,
  documents: DocumentRecord[],
  visible: boolean,
) {
  const [found, setFound] = useState<{
    term: string;
    items: DocumentSource[];
    error?: boolean;
  }>();
  const enabled =
    visible &&
    query.trim().length >= 3 &&
    !!documents.length &&
    !/(^|\s)#/.test(query);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const timeout = setTimeout(() => {
      void documentStore.repository.search(query.trim(), {limit: 4}).then(
        items => {
          if (active) setFound({term: query, items});
        },
        () => {
          if (active) setFound({term: query, items: [], error: true});
        },
      );
    }, 450);
    return () => {
      active = false;
      clearTimeout(timeout);
    };
  }, [query, documents, enabled]);
  if (found?.term !== query) return {items: [], error: false, pending: enabled};
  return {
    items: found.items.filter(p => documents.some(d => d.id === p.documentId)),
    error: found.error,
    pending: false,
  };
}
