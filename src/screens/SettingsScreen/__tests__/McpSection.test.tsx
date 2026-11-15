/**
 * McpSection: locked add-on card before purchase, server management
 * after purchase. The billing store is driven through its real
 * singleton (mcpAddonProduct set directly); the MCP store is the real
 * singleton with its servers reset between tests.
 */
import React from 'react';
import {runInAction} from 'mobx';

import {render} from '../../../../jest/test-utils';
import {Button} from 'react-native-paper';

import {McpSection} from '../McpSection';
import {mcpStore} from '../../../store/McpStore';
import {billingStore} from '../../../store/BillingStore';
import {MCP_ADDON_SKU} from '../../../services/billing/products';

describe('McpSection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    runInAction(() => {
      mcpStore.servers = [];
      mcpStore.tools = [];
      mcpStore.hasMcpAddon = false;
      billingStore.mcpAddonProduct = null;
    });
  });

  it('shows the locked add-on card with a buy button before purchase', () => {
    runInAction(() => {
      billingStore.mcpAddonProduct = {
        id: MCP_ADDON_SKU,
        displayPrice: '$9.99',
      } as any;
    });
    const {getByText, getByTestId} = render(<McpSection />);
    expect(getByText('MCP servers')).toBeTruthy();
    expect(getByText(/one-time add-on/)).toBeTruthy();
    expect(getByText(/do not need Task Thread Pro/)).toBeTruthy();
    expect(getByTestId('mcp-buy-addon')).toBeTruthy();
  });

  it('explains the add-on cannot be bought yet when Play has no product', () => {
    const {getByText, UNSAFE_queryAllByType} = render(<McpSection />);
    expect(getByText(/not published in Play Console yet/)).toBeTruthy();
    // The buy button is disabled without a published product.
    const buttons = UNSAFE_queryAllByType(Button);
    const buyButton = buttons.find(
      (b: any) => b.props.testID === 'mcp-buy-addon',
    );
    expect(buyButton).toBeTruthy();
    expect(buyButton!.props.disabled).toBe(true);
  });

  it('after purchase, lists official servers and the custom-add form with its warning', () => {
    runInAction(() => {
      mcpStore.hasMcpAddon = true;
    });
    const {getByText, getByTestId, queryByTestId} = render(<McpSection />);
    expect(getByText(/No servers added yet/)).toBeTruthy();
    for (const name of [
      'GitHub',
      'Notion',
      'Cloudflare API',
      'Cloudflare Docs',
    ]) {
      expect(getByTestId(`mcp-curated-${name}`)).toBeTruthy();
    }
    expect(
      getByText(/not on Task Thread’s list of official servers/),
    ).toBeTruthy();
    expect(getByTestId('mcp-custom-url-input')).toBeTruthy();
    expect(getByTestId('mcp-add-custom')).toBeTruthy();
    expect(queryByTestId('mcp-buy-addon')).toBeNull();
  });

  it('after purchase, lists added servers with Connect', () => {
    runInAction(() => {
      mcpStore.hasMcpAddon = true;
      mcpStore.servers = [
        {
          id: 'srv-1',
          name: 'GitHub',
          url: 'https://api.githubcopilot.com/mcp/',
          auth: {kind: 'oauth'},
          curated: true,
          connected: false,
          status: 'idle',
          lastError: null,
        },
      ];
    });
    const {getByTestId} = render(<McpSection />);
    expect(getByTestId('mcp-server-srv-1')).toBeTruthy();
    expect(getByTestId('mcp-connect-srv-1')).toBeTruthy();
  });
});
