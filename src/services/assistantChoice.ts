import {ModelOrigin, type Model} from '../utils/types';
import {isDraftOnlyModel} from '../utils/mtp';

// Only a deliberate choice can restore a paid provider. A downloaded
// on-device assistant can run without transmitting any user content.
export function assistantChoice(
  models: Model[],
  options: {
    preferred?: string;
    profile?: string;
    recent?: string;
    interrupted?: string | null;
    cloudAllowed: boolean;
  },
) {
  const usable = models.filter(
    m => m.id !== options.interrupted && !isDraftOnlyModel(m),
  );
  const local = usable.filter(
    m =>
      m.origin !== ModelOrigin.REMOTE &&
      (m.isDownloaded || m.isLocal || m.origin === ModelOrigin.LOCAL),
  );
  return (
    usable.find(
      m =>
        m.id === options.preferred &&
        (m.origin !== ModelOrigin.REMOTE || options.cloudAllowed),
    ) ??
    local.find(m => m.id === options.profile) ??
    local.find(m => m.id === options.recent) ??
    local[0]
  );
}
