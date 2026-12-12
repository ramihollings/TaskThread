// Whisper exposes normalized PCM RMS about every 80 ms. Require sustained
// sound before treating a quiet gap as the end of a turn. This is a level
// heuristic, so time out without submitting audio in persistent noise.
export function waitForVoicePause(
  signal: AbortSignal,
  sample: () => number | null,
): Promise<'pause' | 'timeout' | 'cancelled'> {
  return new Promise(resolve => {
    const started = Date.now();
    let lastSound = 0;
    let consecutive = 0;
    let heard = false;
    const finish = (reason: 'pause' | 'timeout' | 'cancelled') => {
      clearInterval(timer);
      signal.removeEventListener('abort', cancel);
      resolve(reason);
    };
    const cancel = () => finish('cancelled');
    const timer = setInterval(() => {
      const level = sample();
      if (level === null) return cancel();
      const now = Date.now();
      if (now - started >= (heard ? 45000 : 12000)) return finish('timeout');
      if (level >= 0.012) {
        lastSound = now;
        if (++consecutive >= 3) heard = true;
      } else {
        consecutive = 0;
        if (heard && now - lastSound >= 1500) finish('pause');
      }
    }, 100);
    if (signal.aborted) cancel();
    else signal.addEventListener('abort', cancel);
  });
}
