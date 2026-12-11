import fs from 'fs';
import path from 'path';
import {XMLParser} from 'fast-xml-parser';

const ROOT = path.resolve(__dirname, '..');
const MAIN_MANIFEST_PATH = path.join(
  ROOT,
  'android/app/src/main/AndroidManifest.xml',
);
const DEBUG_MANIFEST_PATH = path.join(
  ROOT,
  'android/app/src/debug/AndroidManifest.xml',
);
const NETWORK_SECURITY_CONFIG_PATH = path.join(
  ROOT,
  'android/app/src/main/res/xml/network_security_config.xml',
);

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseAttributeValue: false,
  isArray: name => name === 'domain-config' || name === 'domain',
});

describe('Android prodRelease network security config', () => {
  const mainManifest = parser.parse(fs.readFileSync(MAIN_MANIFEST_PATH, 'utf8'));
  const debugManifest = parser.parse(
    fs.readFileSync(DEBUG_MANIFEST_PATH, 'utf8'),
  );
  const config = parser.parse(
    fs.readFileSync(NETWORK_SECURITY_CONFIG_PATH, 'utf8'),
  )['network-security-config'];

  it('wires network_security_config in main AndroidManifest without global usesCleartextTraffic', () => {
    const app = mainManifest.manifest.application;
    expect(app['@_android:networkSecurityConfig']).toBe(
      '@xml/network_security_config',
    );
    expect(app['@_android:usesCleartextTraffic']).not.toBe('true');
  });

  it('keeps usesCleartextTraffic scoped to debug AndroidManifest for Metro', () => {
    const debugApp = debugManifest.manifest.application;
    expect(debugApp['@_android:usesCleartextTraffic']).toBe('true');
  });

  it('disables cleartext traffic in base-config', () => {
    expect(config['base-config']['@_cleartextTrafficPermitted']).toBe('false');
  });

  it('permits cleartext only for loopback and .local hostnames and rejects public http', () => {
    const domainConfigs = config['domain-config'] ?? [];
    const cleartextDomains = new Map<string, boolean>();
    for (const dc of domainConfigs) {
      if (dc['@_cleartextTrafficPermitted'] === 'true') {
        for (const entry of dc.domain ?? []) {
          const text =
            typeof entry === 'string' ? entry : String(entry['#text'] ?? '');
          const includeSubdomains = entry['@_includeSubdomains'] === 'true';
          cleartextDomains.set(text.trim().toLowerCase(), includeSubdomains);
        }
      }
    }

    expect(cleartextDomains.get('localhost')).toBe(true);
    expect(cleartextDomains.get('127.0.0.1')).toBe(false);
    expect(cleartextDomains.get('10.0.2.2')).toBe(false);
    expect(cleartextDomains.get('local')).toBe(true);

    const isPermittedByConfig = (rawUrl: string): boolean => {
      const parsed = new URL(rawUrl);
      if (parsed.protocol === 'https:') {
        return true;
      }
      if (parsed.protocol !== 'http:') {
        return false;
      }
      const host = parsed.hostname.toLowerCase();
      for (const [domain, includeSubdomains] of cleartextDomains.entries()) {
        if (host === domain || (includeSubdomains && host.endsWith(`.${domain}`))) {
          return true;
        }
      }
      return config['base-config']['@_cleartextTrafficPermitted'] === 'true';
    };

    expect(isPermittedByConfig('http://example.com')).toBe(false);
    expect(isPermittedByConfig('http://api.openai.com/v1/models')).toBe(false);
    expect(isPermittedByConfig('http://localhost:1234')).toBe(true);
    expect(isPermittedByConfig('http://127.0.0.1:1234')).toBe(true);
    expect(isPermittedByConfig('http://10.0.2.2:1234')).toBe(true);
    expect(isPermittedByConfig('http://ollama.local:11434')).toBe(true);
    expect(isPermittedByConfig('https://example.com')).toBe(true);
  });
});
