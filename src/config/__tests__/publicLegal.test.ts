import {
  createPublicLegal,
  publicLegal,
  publishedLegalUrl,
} from '../publicLegal';

describe('public legal configuration', () => {
  it('keeps unpublished pages and the receiver unavailable', () => {
    expect(publishedLegalUrl(publicLegal.privacyUrl)).toBeNull();
    expect(publishedLegalUrl(publicLegal.termsUrl)).toBeNull();
    expect(publicLegal.reporting.endpoint).toBeUndefined();
    expect(publicLegal.reporting.allowedOrigins).toEqual([]);
  });
  it('derives HTTPS legal and reporting URLs when an origin is configured', () => {
    const configured = createPublicLegal('https://example.test/');
    expect(configured.privacyUrl).toBe('https://example.test/privacy');
    expect(configured.termsUrl).toBe('https://example.test/terms');
    expect(configured.reporting.endpoint).toBe(
      'https://example.test/v1/reports',
    );
    expect(configured.reporting.allowedOrigins).toEqual([
      'https://example.test',
    ]);
  });
  it('opens only configured HTTPS legal links without URL credentials', () => {
    expect(publishedLegalUrl(null)).toBeNull();
    expect(publishedLegalUrl('http://example.test/privacy')).toBeNull();
    expect(publishedLegalUrl('mailto:editor@mr.technology')).toBeNull();
    expect(
      publishedLegalUrl('https://user:password@example.test/privacy'),
    ).toBeNull();
    expect(publishedLegalUrl('https://example.test/privacy')).toBe(
      'https://example.test/privacy',
    );
  });
});
