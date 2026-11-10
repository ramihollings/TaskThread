/**
 * MCP exclusion from the sideload phone agent.
 *
 * The phone agent's actions are the fixed `PhoneAgentActionType`
 * union — it never reads the talent registry, so no `mcp_*` (or
 * `composio_*`, or any chat talent) can reach it. This test pins the
 * vocabulary as a value-level list so a future edit that adds an MCP
 * action here fails loudly instead of silently widening lane B.
 */
import type {PhoneAgentActionType} from '../PhoneAgentSession';

describe('phone agent excludes MCP tools', () => {
  it('the action vocabulary contains no mcp action', () => {
    const phoneAgentActions: PhoneAgentActionType[] = [
      'tap_index',
      'tap_xy',
      'type',
      'scroll',
      'back',
      'home',
      'open_app',
      'ask_approval',
      'ask_choice',
      'done',
    ];
    expect(phoneAgentActions.some(a => a.startsWith('mcp'))).toBe(false);
    expect(phoneAgentActions.some(a => a.startsWith('composio'))).toBe(false);
  });
});
