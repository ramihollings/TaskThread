const fs = require('fs');
const os = require('os');
const path = require('path');
const {spawnSync, execFileSync} = require('child_process');
const JSZip = require('jszip');
const crypto = require('crypto');
const {
  verifyElf,
  inspectDex,
  verifyDexEntries,
  readZip,
  verifyBundle,
  verifyMetadata,
  verifyApkMetadata,
  verifyCertificate,
} = require('../verify-android-release');

function elf(bits = 64, alignment = 16384) {
  const data = Buffer.alloc(160);
  data.write('\x7fELF');
  data[4] = bits === 64 ? 2 : 1;
  data[5] = 1;
  data[6] = 1;
  if (bits === 64) {
    data.writeBigUInt64LE(64n, 32);
    data.writeUInt16LE(64, 52);
    data.writeUInt16LE(56, 54);
    data.writeUInt16LE(1, 56);
    data.writeUInt32LE(1, 64);
    data.writeBigUInt64LE(BigInt(alignment), 112);
  } else {
    data.writeUInt32LE(52, 28);
    data.writeUInt16LE(52, 40);
    data.writeUInt16LE(32, 42);
    data.writeUInt16LE(1, 44);
    data.writeUInt32LE(1, 52);
    data.writeUInt32LE(alignment, 80);
  }
  return data;
}

// Official Android RELRO example, encoded as actual ELF program headers.
// https://developer.android.com/guide/practices/page-sizes#relro-flag
function relroElf(bits, endian, options = {}) {
  const wide = bits === 64,
    little = endian === 'LE';
  const header = wide ? 64 : 52,
    stride = wide ? 56 : 32;
  const b = Buffer.alloc(0xd2000);
  const u16 = (value, offset) =>
    little ? b.writeUInt16LE(value, offset) : b.writeUInt16BE(value, offset);
  const u32 = (value, offset) =>
    little ? b.writeUInt32LE(value, offset) : b.writeUInt32BE(value, offset);
  const word = (value, offset) =>
    wide
      ? little
        ? b.writeBigUInt64LE(BigInt(value), offset)
        : b.writeBigUInt64BE(BigInt(value), offset)
      : u32(value, offset);
  b.write('\x7fELF');
  b[4] = wide ? 2 : 1;
  b[5] = little ? 1 : 2;
  b[6] = 1;
  word(header, wide ? 32 : 28);
  u16(header, wide ? 52 : 40);
  u16(stride, wide ? 54 : 42);
  u16(options.extraLoad ? 4 : options.noRelro ? 2 : 3, wide ? 56 : 44);
  function segment(
    index,
    type,
    offset,
    address,
    fileSize,
    memorySize,
    flags,
    alignment,
  ) {
    const p = header + index * stride;
    u32(type, p);
    if (wide) {
      u32(flags, p + 4);
      word(offset, p + 8);
      word(address, p + 16);
      word(fileSize, p + 32);
      word(memorySize, p + 40);
      word(alignment, p + 48);
    } else {
      word(offset, p + 4);
      word(address, p + 8);
      word(fileSize, p + 16);
      word(memorySize, p + 20);
      u32(flags, p + 24);
      word(alignment, p + 28);
    }
  }
  segment(
    0,
    1,
    0,
    0,
    options.firstLoadSize ?? 0xcfaf0,
    options.firstLoadSize ?? 0xcfaf0,
    5,
    0x4000,
  );
  segment(
    1,
    1,
    options.loadOffset ?? 0xcfaf0,
    options.loadAddress ?? 0xdfaf0,
    options.loadFileSize ?? 0x2510,
    options.loadMemorySize ?? 0x4510,
    options.loadFlags ?? 6,
    0x4000,
  );
  if (!options.noRelro)
    segment(
      2,
      0x6474e552,
      options.relroOffset ?? 0xcfaf0,
      options.relroAddress ?? 0xdfaf0,
      options.relroFileSize ?? 0x1510,
      options.relroMemorySize ?? 0x1510,
      4,
      1,
    );
  if (options.extraLoad)
    segment(
      3,
      1,
      options.extraLoad.offset,
      options.extraLoad.address,
      0,
      options.extraLoad.memorySize ?? 0x1000,
      options.extraLoad.flags ?? 6,
      0x4000,
    );
  return b;
}

// Minimal structurally valid DEX with real string/type/class/map sections,
// SHA-1 signature and Adler checksum. No instruction stream is needed for
// classes with no fields/methods.
function dexFixture(names = ['Lcom/taskthread/app/MainApplication;']) {
  names = [...names].sort();
  const descriptors = [...names, 'Ljava/lang/Object;'].sort();
  const strings = 112,
    types = strings + descriptors.length * 4,
    classes = types + descriptors.length * 4;
  const dataStart = classes + names.length * 32;
  const encoded = descriptors.map(name =>
    Buffer.concat([
      Buffer.from([name.length]),
      Buffer.from(name),
      Buffer.from([0]),
    ]),
  );
  const stringsLength = encoded.reduce((sum, b) => sum + b.length, 0);
  const mapOffset = Math.ceil((dataStart + stringsLength) / 4) * 4;
  const b = Buffer.alloc(mapOffset + 4 + 6 * 12);
  b.write('dex\n035\0', 0, 'latin1');
  b.writeUInt32LE(b.length, 32);
  b.writeUInt32LE(112, 36);
  b.writeUInt32LE(0x12345678, 40);
  b.writeUInt32LE(mapOffset, 52);
  for (const [at, offset] of [
    [56, strings],
    [64, types],
    [96, classes],
  ]) {
    b.writeUInt32LE(at === 96 ? names.length : descriptors.length, at);
    b.writeUInt32LE(offset, at + 4);
  }
  b.writeUInt32LE(b.length - dataStart, 104);
  b.writeUInt32LE(dataStart, 108);
  let cursor = dataStart;
  descriptors.forEach((name, i) => {
    b.writeUInt32LE(cursor, strings + i * 4);
    b.writeUInt32LE(i, types + i * 4);
    encoded[i].copy(b, cursor);
    cursor += encoded[i].length;
  });
  names.forEach((name, i) => {
    b.writeUInt32LE(descriptors.indexOf(name), classes + i * 32);
    b.writeUInt32LE(1, classes + i * 32 + 4);
    b.writeUInt32LE(
      descriptors.indexOf('Ljava/lang/Object;'),
      classes + i * 32 + 8,
    );
    b.writeUInt32LE(0xffffffff, classes + i * 32 + 16);
  });
  b.writeUInt32LE(6, mapOffset);
  [
    [0, 1, 0],
    [1, descriptors.length, strings],
    [2, descriptors.length, types],
    [6, names.length, classes],
    [0x2002, descriptors.length, dataStart],
    [0x1000, 1, mapOffset],
  ].forEach(([type, count, offset], i) => {
    const p = mapOffset + 4 + i * 12;
    b.writeUInt16LE(type, p);
    b.writeUInt32LE(count, p + 4);
    b.writeUInt32LE(offset, p + 8);
  });
  crypto.createHash('sha1').update(b.subarray(32)).digest().copy(b, 12);
  let a = 1,
    c = 0;
  for (const byte of b.subarray(12)) {
    a = (a + byte) % 65521;
    c = (c + a) % 65521;
  }
  b.writeUInt32LE(c * 65536 + a, 8);
  return b;
}
/* eslint-disable no-bitwise */
function crc32(data) {
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ 0xffffffff) >>> 0;
}
/* eslint-enable no-bitwise */
function zipFixture(entries) {
  const locals = [],
    centrals = [];
  let offset = 0;
  for (const {name, data, aligned = false} of entries) {
    const filename = Buffer.from(name);
    const padding = aligned
      ? (16384 - ((offset + 30 + filename.length) % 16384)) % 16384
      : 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt32LE(crc32(data), 14);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(filename.length, 26);
    local.writeUInt16LE(padding, 28);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50);
    central.writeUInt32LE(crc32(data), 16);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(filename.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, filename, Buffer.alloc(padding), data);
    centrals.push(central, filename);
    offset += 30 + filename.length + padding + data.length;
  }
  const directory = Buffer.concat(centrals),
    end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}
describe('built Android release inspection', () => {
  test.each([32, 64])('checks real ELF%d program headers', bits => {
    expect(() => verifyElf(elf(bits))).not.toThrow();
    expect(() => verifyElf(elf(bits, 4096))).toThrow(/16 KB/);
    expect(() => verifyElf(elf(bits).subarray(0, 70))).toThrow(
      /bounds|truncated/,
    );
  });
  describe.each([
    [32, 'LE'],
    [32, 'BE'],
    [64, 'LE'],
    [64, 'BE'],
  ])('ELF%d %s RELRO', (bits, endian) => {
    test('rejects official unaligned RELRO example with subsequent writable data', () => {
      expect(() => verifyElf(relroElf(bits, endian))).toThrow(/RELRO.*16 KB/);
    });
    test('rejects mid-page RELRO start after writable bytes despite aligned end', () => {
      // 4 KB-aligned start is safe on 4 KB devices, but 16 KB rounding
      // additionally protects the preceding writable bytes in this LOAD.
      expect(() =>
        verifyElf(
          relroElf(bits, endian, {
            relroOffset: 0xd1000,
            relroAddress: 0xe1000,
            relroFileSize: 0,
            relroMemorySize: 0x3000,
          }),
        ),
      ).toThrow(/RELRO start.*16 KB/);
    });
    test('accepts unaligned RELRO start at LOAD start and aligned interior start', () => {
      expect(() =>
        verifyElf(
          relroElf(bits, endian, {
            relroFileSize: 0x510,
            relroMemorySize: 0x510,
          }),
        ),
      ).not.toThrow();
      expect(() =>
        verifyElf(
          relroElf(bits, endian, {
            relroOffset: 0xd0000,
            relroAddress: 0xe0000,
            relroFileSize: 0,
            relroMemorySize: 0x4000,
          }),
        ),
      ).not.toThrow();
    });
    test('rejects separate writable LOADs sharing rounded RELRO prefix or suffix', () => {
      expect(() =>
        verifyElf(
          relroElf(bits, endian, {
            relroFileSize: 0x510,
            relroMemorySize: 0x510,
            extraLoad: {offset: 0, address: 0xdc000},
          }),
        ),
      ).toThrow(/RELRO start.*16 KB/);
      expect(() =>
        verifyElf(
          relroElf(bits, endian, {
            loadFileSize: 0x1510,
            loadMemorySize: 0x1510,
            extraLoad: {offset: 0x2000, address: 0xe2000},
          }),
        ),
      ).toThrow(/RELRO end.*16 KB/);
      // A distinct read-only LOAD in the prefix does not lose write access.
      expect(() =>
        verifyElf(
          relroElf(bits, endian, {
            relroFileSize: 0x510,
            relroMemorySize: 0x510,
            extraLoad: {offset: 0, address: 0xdc000, flags: 4},
          }),
        ),
      ).not.toThrow();
    });
    test('accepts aligned RELRO end, entire LOAD remainder and absent RELRO', () => {
      expect(() =>
        verifyElf(
          relroElf(bits, endian, {
            relroFileSize: 0x510,
            relroMemorySize: 0x510,
          }),
        ),
      ).not.toThrow();
      expect(() =>
        verifyElf(
          relroElf(bits, endian, {
            loadFileSize: 0x1510,
            loadMemorySize: 0x1510,
          }),
        ),
      ).not.toThrow();
      expect(() =>
        verifyElf(relroElf(bits, endian, {noRelro: true})),
      ).not.toThrow();
    });
    test('accepts real AndroidX RELRO padding only inside its anchored mapped LOAD page', () => {
      const graphics = {
        firstLoadSize: 0x1c40,
        loadOffset: 0x1c40,
        loadAddress: 0x5c40,
        loadFileSize: 0x390,
        loadMemorySize: 0x390,
        relroOffset: 0x1c40,
        relroAddress: 0x5c40,
        relroFileSize: 0x390,
        relroMemorySize: 0x3c0,
        extraLoad: {offset: 0x1fd0, address: 0x9fd0, memorySize: 0x10},
      };
      expect(() => verifyElf(relroElf(bits, endian, graphics))).not.toThrow();
      expect(() =>
        verifyElf(
          relroElf(bits, endian, {
            ...graphics,
            loadFileSize: 0,
            loadMemorySize: 0,
            relroFileSize: 0,
            relroMemorySize: 0x100,
          }),
        ),
      ).toThrow(/RELRO.*LOAD/);
      const datastore = {
        firstLoadSize: 0x11c0,
        loadOffset: 0x11c0,
        loadAddress: 0x51c0,
        loadFileSize: 0x268,
        loadMemorySize: 0x268,
        relroOffset: 0x11c0,
        relroAddress: 0x51c0,
        relroFileSize: 0x268,
        relroMemorySize: 0xe40,
        extraLoad: {offset: 0x1428, address: 0x9428, memorySize: 1},
      };
      expect(() => verifyElf(relroElf(bits, endian, datastore))).not.toThrow();
      expect(() =>
        verifyElf(
          relroElf(bits, endian, {...graphics, relroMemorySize: 0x23c1}),
        ),
      ).toThrow(/RELRO.*LOAD/);
      expect(() =>
        verifyElf(
          relroElf(bits, endian, {
            ...graphics,
            relroAddress: 0x5c50,
            relroMemorySize: 0x3b0,
          }),
        ),
      ).toThrow(/RELRO.*LOAD/);
      expect(() =>
        verifyElf(
          relroElf(bits, endian, {
            ...graphics,
            extraLoad: {offset: 0x1fe0, address: 0x5fe0, memorySize: 0x10},
          }),
        ),
      ).toThrow(/RELRO.*padding/);
    });
    test('rejects invalid RELRO file ranges and missing containing LOAD', () => {
      expect(() =>
        verifyElf(relroElf(bits, endian, {relroOffset: 0xd2000})),
      ).toThrow(/bounds/);
      expect(() =>
        verifyElf(relroElf(bits, endian, {relroAddress: 0xf0000})),
      ).toThrow(/RELRO.*LOAD/);
      expect(() =>
        verifyElf(relroElf(bits, endian, {relroMemorySize: 0x100})),
      ).toThrow(/RELRO.*size/);
    });
  });
  test('rejects overflowing 64-bit RELRO virtual range', () => {
    expect(() =>
      verifyElf(
        relroElf(64, 'LE', {relroAddress: Number.MAX_SAFE_INTEGER - 3}),
      ),
    ).toThrow(/RELRO.*bounds/);
  });
  test('rejects missing PT_LOAD, corrupt ELF and unsafe 64-bit offsets', () => {
    const data = elf();
    data.writeUInt32LE(0, 64);
    expect(() => verifyElf(data)).toThrow(/PT_LOAD/);
    expect(() => verifyElf(Buffer.alloc(200))).toThrow(/ELF/);
    const badOffset = elf();
    badOffset.writeBigUInt64LE(2n ** 63n, 32);
    expect(() => verifyElf(badOffset)).toThrow(/bounds|integer/);
  });
  test('checks actual ZIP offsets and rejects unreadable archives', async () => {
    const zip = new JSZip();
    zip.file('lib/arm64-v8a/libtest.so', elf(), {createFolders: false});
    const buffer = await zip.generateAsync({
      type: 'nodebuffer',
      compression: 'STORE',
    });
    expect(() => readZip(buffer, true)).toThrow(/ZIP.*16 KB/);
    expect(readZip(buffer, false)[0].data).toEqual(elf());
    // Add a valid local-header extra field to place actual .so bytes at 16 KB.
    const dataStart = 30 + buffer.readUInt16LE(26);
    const padding = 16384 - dataStart;
    const extra = Buffer.alloc(padding);
    extra.writeUInt16LE(0xffff, 0);
    extra.writeUInt16LE(padding - 4, 2);
    const aligned = Buffer.concat([
      buffer.subarray(0, dataStart),
      extra,
      buffer.subarray(dataStart),
    ]);
    aligned.writeUInt16LE(padding, 28);
    const end = aligned.length - 22;
    aligned.writeUInt32LE(
      buffer.readUInt32LE(buffer.length - 6) + padding,
      end + 16,
    );
    expect(readZip(aligned, true)[0].dataOffset).toBe(16384);

    expect(() =>
      readZip(buffer.subarray(0, buffer.length - 22), false),
    ).toThrow(/ZIP/);
    const compressed = new JSZip();
    compressed.file('lib/a/libtest.so', elf());
    expect(
      readZip(
        await compressed.generateAsync({
          type: 'nodebuffer',
          compression: 'DEFLATE',
        }),
        true,
      ),
    ).toHaveLength(1);
  });
  test('exempts DSP asset firmware from Android loader ELF and ZIP alignment', () => {
    const dsp = elf(32, 4096);
    dsp.writeUInt16LE(164, 18);
    const entries = [
      {name: 'assets/ggml-hexagon/libggml-htp-v73.so', data: dsp},
      {name: 'lib/arm64-v8a/libtest.so', data: elf(), aligned: true},
    ];
    expect(() => readZip(zipFixture(entries), true)).not.toThrow();
    entries[1].aligned = false;
    expect(() => readZip(zipFixture(entries), true)).toThrow(/ZIP.*16 KB/);
    entries[1].aligned = true;
    entries[1].data = elf(64, 4096);
    expect(() => readZip(zipFixture(entries), true)).toThrow(/ELF.*16 KB/);
  });
  test('inspects checksummed DEX class tables for actual native edition boundaries', () => {
    const normal = dexFixture();
    expect(inspectDex(normal).definitions).toContain(
      'Lcom/taskthread/app/MainApplication;',
    );
    const loopback = dexFixture([
      'Lcom/taskthread/app/LoopbackModule;',
      'Lcom/taskthread/app/LoopbackPackage;',
      'Lcom/taskthread/app/specs/NativeLoopbackSpec;',
    ]);
    expect(() =>
      verifyDexEntries([{name: 'classes.dex', data: normal}], 'prod'),
    ).not.toThrow();
    expect(() =>
      verifyDexEntries([{name: 'classes2.dex', data: loopback}], 'prod'),
    ).toThrow(/native Loopback/);
    expect(() =>
      verifyDexEntries([{name: 'classes.dex', data: normal}], 'sideload'),
    ).toThrow(/Only prod release edition/);
    expect(() => verifyDexEntries([], 'prod')).toThrow(/no readable/);
    expect(() =>
      verifyDexEntries(
        [
          {
            name: 'classes.dex',
            data: Buffer.from('Lcom/taskthread/app/LoopbackModule;'),
          },
        ],
        'prod',
      ),
    ).toThrow(/bounds/);
    const corrupt = Buffer.from(normal);
    corrupt[corrupt.length - 1]++;
    expect(() => inspectDex(corrupt)).toThrow(/checksum/);
    expect(() => inspectDex(normal.subarray(0, 120))).toThrow(/size/);
  });
  test('fails unknown bundle encoding and enforces real flavor markers', () => {
    expect(() =>
      verifyBundle(Buffer.from('function broken('), 'prod'),
    ).toThrow();
    expect(() => verifyBundle(Buffer.from([0xff, 0, 1]), 'prod')).toThrow(
      /encoding/,
    );
    expect(() =>
      verifyBundle(
        Buffer.from('var x="phoneAgent/PhoneAgentSession";'),
        'prod',
      ),
    ).toThrow(/phone/);
    expect(() =>
      verifyBundle(Buffer.from('var x="LoopbackModule";'), 'prod'),
    ).toThrow(/Loopback/);
    expect(() =>
      verifyBundle(Buffer.from('var x="bench-run-button";'), 'prod'),
    ).toThrow(/automation/);
    expect(() => verifyBundle(Buffer.from('var x=1;'), 'prod')).not.toThrow();
    expect(() => verifyBundle(Buffer.from('var x=1;'), 'sideload')).toThrow(
      /Only prod release edition/,
    );
  });
  test('rejects actual SDK36 debug attributes and badging without missing namespace expansion', () => {
    const args = {
      edition: 'prod',
      'version-code': '123',
      'version-name': '1.17.3',
    };
    const badging =
      "package: name='com.taskthread.app' versionCode='123' versionName='1.17.3'\n";
    const tree = attribute =>
      `E: manifest (line=1)\n  E: application (line=2)\n    A: ${attribute}\n`;
    for (const attribute of [
      'http://schemas.android.com/apk/res/android:debuggable(0x0101000f)=true',
      'android:debuggable(0x0101000f)=(type 0x12)0xffffffff',
      'http://schemas.android.com/apk/res/android:debuggable(0x0101000f)=unknown',
    ])
      expect(() => verifyApkMetadata(tree(attribute), badging, args)).toThrow(
        /debuggable/,
      );
    for (const attribute of [
      'http://schemas.android.com/apk/res/android:debuggable(0x0101000f)=false',
      'android:debuggable(0x0101000f)=(type 0x12)0x0',
    ])
      expect(() =>
        verifyApkMetadata(tree(attribute), badging, args),
      ).not.toThrow();
    expect(() =>
      verifyApkMetadata(
        'E: manifest\n E: application\n',
        badging + 'application-debuggable\n',
        args,
      ),
    ).toThrow(/debuggable/);
  });
  test('validates decoded manifest and exact expected signer', () => {
    const args = {
      edition: 'prod',
      'version-code': '123',
      'version-name': '1.17.3',
    };
    const xml =
      '<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.taskthread.app" android:versionCode="123" android:versionName="1.17.3"><application android:debuggable="false"/></manifest>';
    expect(() => verifyMetadata(xml, args)).not.toThrow();
    expect(() =>
      verifyMetadata(
        xml.replace('debuggable="false"', 'debuggable="true"'),
        args,
      ),
    ).toThrow(/debuggable/);
    expect(() =>
      verifyMetadata(
        xml.replace('versionCode="123"', 'versionCode="124"'),
        args,
      ),
    ).toThrow(/version/);
    expect(() =>
      verifyMetadata(
        xml.replace('com.taskthread.app', 'com.taskthread.app.sideload'),
        args,
      ),
    ).toThrow(/package/);
    expect(() =>
      verifyCertificate(
        'Signer #1 certificate SHA-256 digest: ' + 'ab'.repeat(32),
        'ab'.repeat(32),
      ),
    ).not.toThrow();
    expect(() =>
      verifyCertificate(
        'Signer #1 certificate SHA-256 digest: ' + 'ab'.repeat(32),
        'cd'.repeat(32),
      ),
    ).toThrow(/certificate/);
    expect(() => verifyCertificate('jar is unsigned', 'ab'.repeat(32))).toThrow(
      /certificate/,
    );
  });
  test('CLI fails closed when artifact is unreadable', () => {
    const proc = spawnSync(
      process.execPath,
      [
        path.join(__dirname, '../verify-android-release.js'),
        '--artifact',
        '/missing/artifact.apk',
        '--edition',
        'prod',
        '--version-code',
        '123',
        '--version-name',
        '1.17.3',
        '--certificate-sha256',
        'ab'.repeat(32),
      ],
      {encoding: 'utf8'},
    );
    expect(proc.status).toBe(1);
    expect(proc.stderr).toMatch(/ENOENT|read/);
  });
});

describe('release CLI subprocess integration', () => {
  let root;
  beforeEach(() => {
    root = fs.mkdtempSync(path.join(os.tmpdir(), 'release-test-'));
  });
  afterEach(() => fs.rmSync(root, {recursive: true, force: true}));
  function tool(file, output, status = 0) {
    fs.writeFileSync(
      file,
      `#!/usr/bin/env node\nprocess.stdout.write(${JSON.stringify(output)});process.exit(${status});\n`,
      {mode: 0o755},
    );
  }
  async function fixture() {
    const sdk = path.join(root, 'sdk', 'build-tools', '35.0.0');
    fs.mkdirSync(sdk, {recursive: true});
    fs.writeFileSync(
      path.join(sdk, 'aapt2'),
      `#!/usr/bin/env node\nprocess.stdout.write(process.argv.includes('xmltree') ? 'E: manifest (line=1)\\n  E: application (line=2)\\n' : "package: name='com.taskthread.app' versionCode='123' versionName='1.17.3'\\n");`,
      {mode: 0o755},
    );
    tool(
      path.join(sdk, 'apksigner'),
      'Signer #1 certificate SHA-256 digest: ' + 'ab'.repeat(32),
    );
    const zip = new JSZip();
    zip.file('lib/arm64-v8a/libtest.so', elf(), {createFolders: false});
    zip.file('assets/index.android.bundle', 'var release = 1;');
    zip.file('classes.dex', dexFixture());
    const artifact = path.join(root, 'release.apk');
    fs.writeFileSync(
      artifact,
      await zip.generateAsync({type: 'nodebuffer', compression: 'DEFLATE'}),
    );
    return {sdk, artifact};
  }
  function cli(artifact) {
    return spawnSync(
      process.execPath,
      [
        path.join(__dirname, '../verify-android-release.js'),
        '--artifact',
        artifact,
        '--edition',
        'prod',
        '--version-code',
        '123',
        '--version-name',
        '1.17.3',
        '--certificate-sha256',
        'ab'.repeat(32),
      ],
      {
        encoding: 'utf8',
        env: {...process.env, ANDROID_HOME: path.join(root, 'sdk')},
      },
    );
  }
  test('runs SDK inspectors against a synthetic APK and rejects signature errors', async () => {
    const {sdk, artifact} = await fixture();
    expect(cli(artifact).status).toBe(0);
    tool(
      path.join(sdk, 'apksigner'),
      'Signer #1 certificate SHA-256 digest: ' + 'cd'.repeat(32),
    );
    expect(cli(artifact).stderr).toMatch(/certificate/);
    tool(path.join(sdk, 'apksigner'), 'DOES NOT VERIFY', 1);
    expect(cli(artifact).status).toBe(1);
    tool(path.join(sdk, 'apksigner'), 'unsigned');
    expect(cli(artifact).stderr).toMatch(/certificate/);
  });
  test('rejects metadata from a successful SDK command with wrong version', async () => {
    const {sdk, artifact} = await fixture();
    tool(
      path.join(sdk, 'aapt2'),
      "E: manifest (line=1)\n E: application (line=2)\npackage: name='com.taskthread.app' versionCode='999' versionName='1.17.3'\n",
    );
    expect(cli(artifact).stderr).toMatch(/version/);
  });

  test('AAB requires configured alignment and inspects actual generated APK offsets', async () => {
    const tools = path.join(root, 'tools');
    fs.mkdirSync(tools);
    tool(path.join(tools, 'jarsigner'), 'jar verified.');
    tool(path.join(tools, 'keytool'), 'SHA256: ' + 'ab'.repeat(32));
    const java = path.join(tools, 'java');
    fs.writeFileSync(
      java,
      `#!/usr/bin/env node
const fs=require('fs'); const args=process.argv.slice(2);
if(args.includes('manifest')) process.stdout.write('<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.taskthread.app" android:versionCode="123" android:versionName="1.17.3"><application/></manifest>');
else if(args.includes('config')) process.stdout.write(JSON.stringify({optimizations:{uncompressNativeLibraries:{alignment:process.env.TEST_ALIGNMENT}}}));
else if(args.includes('build-apks')) fs.copyFileSync(process.env.TEST_APKS,args.find(a=>a.startsWith('--output=')).slice(9));
else process.exit(1);`,
      {mode: 0o755},
    );
    const jar = path.join(root, 'bundletool.jar');
    fs.writeFileSync(jar, 'fixture');
    const aab = new JSZip();
    aab.file('base/lib/arm64-v8a/libtest.so', elf());
    aab.file('base/assets/index.android.bundle', 'var release=1;');
    aab.file('base/dex/classes.dex', dexFixture());
    const artifact = path.join(root, 'release.aab');
    fs.writeFileSync(
      artifact,
      await aab.generateAsync({type: 'nodebuffer', compression: 'STORE'}),
    );
    const apksFile = path.join(root, 'generated.apks');
    async function generated(compression) {
      const apk = new JSZip();
      apk.file('lib/arm64-v8a/libtest.so', elf());
      const set = new JSZip();
      set.file(
        'universal.apk',
        await apk.generateAsync({type: 'nodebuffer', compression}),
      );
      fs.writeFileSync(apksFile, await set.generateAsync({type: 'nodebuffer'}));
    }
    function inspect(alignment) {
      return spawnSync(
        process.execPath,
        [
          path.join(__dirname, '../verify-android-release.js'),
          '--artifact',
          artifact,
          '--edition',
          'prod',
          '--version-code',
          '123',
          '--version-name',
          '1.17.3',
          '--certificate-sha256',
          'ab'.repeat(32),
        ],
        {
          encoding: 'utf8',
          env: {
            ...process.env,
            PATH: tools + path.delimiter + process.env.PATH,
            BUNDLETOOL_JAR: jar,
            TEST_ALIGNMENT: alignment,
            TEST_APKS: apksFile,
          },
        },
      );
    }
    await generated('DEFLATE');
    expect(inspect('PAGE_ALIGNMENT_4K').stderr).toMatch(/configuration/);
    expect(inspect('PAGE_ALIGNMENT_16K').status).toBe(0);
    await generated('STORE');
    expect(inspect('PAGE_ALIGNMENT_16K').stderr).toMatch(/ZIP.*16 KB/);
    fs.unlinkSync(apksFile);
    expect(inspect('PAGE_ALIGNMENT_16K').status).toBe(1);
  });
  test('decodes real Hermes bytecode rather than grepping binary bytes', () => {
    const compiler = path.resolve(
      __dirname,
      '../../node_modules/react-native/sdks/hermesc/linux64-bin/hermesc',
    );
    const source = path.join(root, 'bundle.js'),
      bytecode = path.join(root, 'index.android.bundle');
    fs.writeFileSync(
      source,
      'global.releaseMarker = "phoneAgent/PhoneAgentSession";',
    );
    execFileSync(compiler, ['-emit-binary', '-out', bytecode, source]);
    const data = fs.readFileSync(bytecode);
    const cleanSource = path.join(root, 'clean.js'),
      cleanBytecode = path.join(root, 'clean.android.bundle');
    fs.writeFileSync(cleanSource, 'global.releaseReady = true;');
    execFileSync(compiler, [
      '-emit-binary',
      '-out',
      cleanBytecode,
      cleanSource,
    ]);
    const cleanData = fs.readFileSync(cleanBytecode);
    expect(() => verifyBundle(cleanData, 'prod', cleanBytecode)).not.toThrow();
    expect(() => verifyBundle(data, 'prod', bytecode)).toThrow(/phone/);
    fs.unlinkSync(bytecode);
    expect(() => verifyBundle(data, 'prod', bytecode)).toThrow(
      /Inspection command failed/,
    );
  });
});
