import {useEffect, useState, useSyncExternalStore} from 'react';
import * as Keychain from 'react-native-keychain';
import {useScreenVisible} from '../../hooks/useScreenVisible';
import type {Finding} from '../../../firebase/functions/src/agreements';

export type DeviceCheck = {terms: string; findings: Finding[]; note: string};
export type Draft = {
  id: string;
  terms: string;
  reviewer: string;
  check?: DeviceCheck;
  earlier?: DeviceCheck[];
};
export const draftService = (uid: string) =>
  'taskthread.agreement-drafts.' + (uid.startsWith('anon_') ? 'device' : uid);

export async function readDrafts(uid: string): Promise<Draft[]> {
  const value = await Keychain.getGenericPassword({service: draftService(uid)});
  return value ? JSON.parse(value.password) : [];
}

// Notify visible screens after a successful write. Never store terms in navigation,
// analytics, notifications, or a second unprotected cache.
let revision = 0;
const observers = new Set<() => void>();
function subscribe(notify: () => void) {
  observers.add(notify);
  return () => {
    observers.delete(notify);
  };
}
export async function writeDrafts(uid: string, drafts: Draft[]) {
  if (
    !(await Keychain.setGenericPassword('drafts', JSON.stringify(drafts), {
      service: draftService(uid),
    }))
  ) {
    throw new Error('Could not save drafts on this device.');
  }
  revision++;
  observers.forEach(notify => notify());
}

export function useNextReview(uid?: string) {
  const active = useScreenVisible();
  const version = useSyncExternalStore(subscribe, () => revision);
  const [next, setNext] = useState<{
    uid: string;
    version: number;
    draft: Draft;
  }>();
  useEffect(() => {
    if (!uid || !active) return;
    let current = true;
    readDrafts(uid)
      .then(list => {
        const draft = list.find(
          d =>
            !d.check ||
            d.terms.trim() !== d.check.terms ||
            d.check.findings.some(result => result !== 'Matched'),
        );
        if (current) setNext(draft ? {uid, version, draft} : undefined);
      })
      .catch(() => {
        if (current) setNext(undefined);
      });
    return () => {
      current = false;
    };
  }, [active, uid, version]);
  return active && next && next.uid === uid && next.version === version
    ? next.draft
    : undefined;
}
