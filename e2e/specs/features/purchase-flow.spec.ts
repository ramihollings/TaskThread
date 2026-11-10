/**
 * M1: NovaHub authenticated purchase flow removed.
 *
 * The server-free fork has no NovaHub backend, no AuthSession native module,
 * and no checkout/purchase UI. This spec previously drove the real
 * create-session -> in-app browser -> checkout return flow against the
 * NovaHub e2e test harness. Kept as a skipped stub so the file (and its
 * history) survives; M4 will add fresh monetization e2e coverage here.
 */

describe.skip('NovaHub authenticated purchase (removed in M1)', () => {
  it('placeholder', async () => {
    // no-op
  });
});
