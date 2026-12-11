import axios from 'axios';

/**
 * Checks if the device has internet connectivity
 * @param timeoutMs Timeout in milliseconds (default: 5000)
 * @returns Promise resolving to boolean indicating connectivity status
 */
export const checkConnectivity = async (timeoutMs = 5000): Promise<boolean> => {
  try {
    // Try to fetch a small amount of data from a reliable endpoint
    await axios.head('https://www.google.com', {timeout: timeoutMs});
    return true;
  } catch (error) {
    console.error('Connectibity Error: ', error);
    return false;
  }
};

const IPV4_OCTET = '(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)';
const LOOPBACK_IPV4_RE = new RegExp(
  `^127\\.${IPV4_OCTET}\\.${IPV4_OCTET}\\.${IPV4_OCTET}$`,
);
const PRIVATE_10_RE = new RegExp(
  `^10\\.${IPV4_OCTET}\\.${IPV4_OCTET}\\.${IPV4_OCTET}$`,
);
const PRIVATE_172_RE = new RegExp(
  `^172\\.(?:1[6-9]|2\\d|3[01])\\.${IPV4_OCTET}\\.${IPV4_OCTET}$`,
);
const PRIVATE_192_RE = new RegExp(
  `^192\\.168\\.${IPV4_OCTET}\\.${IPV4_OCTET}$`,
);

/**
 * Returns true if the hostname is a loopback, mDNS .local, or RFC1918 private
 * LAN address.
 */
export function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, '');
  return (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === 'local' ||
    host.endsWith('.local') ||
    host === '::1' ||
    host === '[::1]' ||
    LOOPBACK_IPV4_RE.test(host) ||
    PRIVATE_10_RE.test(host) ||
    PRIVATE_172_RE.test(host) ||
    PRIVATE_192_RE.test(host)
  );
}

/**
 * Returns true if the host is a local/LAN address.
 */
export function isLocalHost(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.hostname.length > 0 && isLocalHostname(parsed.hostname);
  } catch {
    return false;
  }
}

/**
 * Returns true if the URL uses https: for any host, or http: strictly for
 * loopback / private LAN / .local hosts, with no embedded credentials.
 */
export function isSecureOrLocalUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (!parsed.hostname || parsed.username || parsed.password) {
      return false;
    }
    if (parsed.protocol === 'https:') {
      return true;
    }
    if (parsed.protocol === 'http:') {
      return isLocalHostname(parsed.hostname);
    }
    return false;
  } catch {
    return false;
  }
}
