import {fetchRules} from '../rules';
import {refreshCatalog} from '../catalog';
jest.mock('../catalog', () => ({refreshCatalog: jest.fn()}));
it('returns the selected catalog and reports its provenance', async () => {
  const rules = {rulesVersion: '2026-11-16.1'};
  const status = {source: 'bundled', version: rules.rulesVersion};
  (refreshCatalog as jest.Mock).mockResolvedValue({rules, status});
  const onStatus = jest.fn();
  expect(await fetchRules('android', {force: true, onStatus})).toBe(rules);
  expect(refreshCatalog).toHaveBeenCalledWith({
    platform: 'android',
    force: true,
  });
  expect(onStatus).toHaveBeenCalledWith(status);
});
