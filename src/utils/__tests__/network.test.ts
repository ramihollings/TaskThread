import axios from 'axios';
import {
  checkConnectivity,
  isLocalHost,
  isLocalHostname,
  isSecureOrLocalUrl,
} from '../network';

jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

describe('network utilities', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('checkConnectivity', () => {
    it('should return true when network is available', async () => {
      mockedAxios.head.mockResolvedValueOnce({status: 200});

      const result = await checkConnectivity();

      expect(result).toBe(true);
      expect(mockedAxios.head).toHaveBeenCalledWith('https://www.google.com', {
        timeout: 5000,
      });
    });

    it('should return false when network is unavailable', async () => {
      mockedAxios.head.mockRejectedValueOnce(new Error('Network error'));

      const result = await checkConnectivity();

      expect(result).toBe(false);
    });

    it('should use custom timeout when provided', async () => {
      mockedAxios.head.mockResolvedValueOnce({status: 200});

      await checkConnectivity(3000);

      expect(mockedAxios.head).toHaveBeenCalledWith('https://www.google.com', {
        timeout: 3000,
      });
    });

    it('should return false on timeout', async () => {
      mockedAxios.head.mockRejectedValueOnce({code: 'ECONNABORTED'});

      const result = await checkConnectivity(1000);

      expect(result).toBe(false);
    });
  });

  describe('isLocalHostname and isLocalHost', () => {
    it.each([
      'localhost',
      'sub.localhost',
      'LOCALHOST.',
      '127.0.0.1',
      '127.255.255.254',
      '::1',
      '[::1]',
      '10.0.2.2',
      '10.255.0.1',
      '172.16.0.1',
      '172.31.255.254',
      '192.168.1.100',
      'ollama.local',
      'local',
    ])('recognizes local/LAN hostname %s', host => {
      expect(isLocalHostname(host)).toBe(true);
    });

    it.each([
      'example.com',
      '127.evil.com',
      '10.evil.com',
      '192.168.evil.com',
      '172.16.evil.com',
      '172.15.0.1',
      '172.32.0.1',
      '169.254.169.254',
      '8.8.8.8',
      'notlocal',
    ])('rejects public or spoofed hostname %s', host => {
      expect(isLocalHostname(host)).toBe(false);
    });

    it('evaluates full URLs in isLocalHost', () => {
      expect(isLocalHost('http://localhost:1234')).toBe(true);
      expect(isLocalHost('http://10.0.2.2:1234')).toBe(true);
      expect(isLocalHost('http://my-mac.local:11434')).toBe(true);
      expect(isLocalHost('http://example.com')).toBe(false);
      expect(isLocalHost('http://127.evil.com')).toBe(false);
      expect(isLocalHost('not-a-url')).toBe(false);
    });
  });

  describe('isSecureOrLocalUrl', () => {
    it.each([
      'https://example.com',
      'https://api.openai.com/v1',
      'https://localhost:8443',
      'http://localhost:1234',
      'http://127.0.0.1:8080',
      'http://[::1]:8080',
      'http://10.0.2.2:1234',
      'http://192.168.1.50:11434',
      'http://172.20.0.5:8080',
      'http://ollama.local:11434',
    ])('allows %s', url => {
      expect(isSecureOrLocalUrl(url)).toBe(true);
    });

    it.each([
      'http://example.com',
      'http://api.openai.com/v1',
      'http://127.evil.com',
      'http://10.evil.com',
      'http://169.254.169.254/latest/meta-data/',
      'https://user:pass@example.com',
      'http://user:pass@localhost:1234',
      'ftp://example.com/file',
      'file:///etc/passwd',
      'data:text/html,<h1>x</h1>',
      'not-a-url',
    ])('rejects %s', url => {
      expect(isSecureOrLocalUrl(url)).toBe(false);
    });
  });
});
