import {
  base64UrlDecode,
  base64UrlEncode,
  pkceChallenge,
  sha256Bytes,
  sha256Hex,
} from '../sha256';

describe('sha256 (pure TypeScript)', () => {
  it('matches the known vector for the empty string', () => {
    expect(sha256Hex('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
    );
  });

  it('matches the known vector for "abc"', () => {
    expect(sha256Hex('abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
    );
  });

  it('matches the 56-byte RFC 6234 test string vector', () => {
    expect(
      sha256Hex('abcdbcdecdefdefgefghfghighijhijkijkljklmklmnlmnomnopnopq'),
    ).toBe(
      '248d6a61d20638b8e5c026930c3e6039a33ce45964ff2167f6ecedd419db06c1',
    );
  });

  it('matches the 112-byte (two-block) RFC 6234 test string vector', () => {
    expect(
      sha256Hex(
        'abcdefghbcdefghicdefghijdefghijkefghijklfghijklmghijklmnhijklmnoijklmnopjklmnopqklmnopqrlmnopqrsmnopqrstnopqrstu',
      ),
    ).toBe(
      'cf5b16a778af8380036ce59e7b0492370b249b11e8f07a51afac45037afee9d1',
    );
  });

  it('returns 32 bytes', () => {
    expect(sha256Bytes('abc')).toHaveLength(32);
  });

  it('matches the RFC 7636 Appendix B PKCE pair', () => {
    expect(
      pkceChallenge('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk'),
    ).toBe('E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM');
  });

  it('base64url-encodes without padding and round-trips', () => {
    expect(base64UrlEncode([0xfb, 0xff, 0xfe])).toBe('-__-');
    expect(base64UrlEncode([104, 101, 108, 108, 111])).toBe('aGVsbG8');
    const bytes = [0, 1, 127, 128, 200, 255, 34, 56, 99];
    expect(base64UrlDecode(base64UrlEncode(bytes))).toEqual(bytes);
    expect(() => base64UrlDecode('not*valid')).toThrow(/base64url/);
  });

  it('a 32-byte verifier encodes to 43 base64url chars', () => {
    const verifier = base64UrlEncode(
      Array.from({length: 32}, (_, i) => i),
    );
    expect(verifier).toHaveLength(43);
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});
