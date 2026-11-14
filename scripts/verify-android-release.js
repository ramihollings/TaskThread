#!/usr/bin/env node
/* Fail-closed release inspection. This supplements verify-android-payload.js.
 * AAB ZIP offsets do not describe installed APKs: bundletool must generate APKs
 * and every generated APK's actual stored .so data offsets are inspected.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const vm = require('vm');
const crypto = require('crypto');
const {execFileSync} = require('child_process');
const {XMLParser} = require('fast-xml-parser');

function requireCondition(ok, message) {
  if (!ok) throw new Error(message);
}
function bounded(buffer, offset, length) {
  requireCondition(
    Number.isSafeInteger(offset) &&
      Number.isSafeInteger(length) &&
      offset >= 0 &&
      length >= 0 &&
      offset <= buffer.length - length,
    'Binary bounds invalid or truncated',
  );
}
function verifyElf(b) {
  bounded(b, 0, 16);
  requireCondition(
    b.subarray(0, 4).equals(Buffer.from([127, 69, 76, 70])) &&
      [1, 2].includes(b[4]) &&
      [1, 2].includes(b[5]) &&
      b[6] === 1,
    'Invalid ELF header',
  );
  const wide = b[4] === 2;
  const le = b[5] === 1;
  const u16 = o => {
    bounded(b, o, 2);
    return le ? b.readUInt16LE(o) : b.readUInt16BE(o);
  };
  const u32 = o => {
    bounded(b, o, 4);
    return le ? b.readUInt32LE(o) : b.readUInt32BE(o);
  };
  const u64 = o => {
    bounded(b, o, 8);
    const n = le ? b.readBigUInt64LE(o) : b.readBigUInt64BE(o);
    requireCondition(
      n <= BigInt(Number.MAX_SAFE_INTEGER),
      'ELF integer exceeds safe bounds',
    );
    return Number(n);
  };
  bounded(b, 0, wide ? 64 : 52);
  const offset = wide ? u64(32) : u32(28);
  const size = u16(wide ? 54 : 42);
  const count = u16(wide ? 56 : 44);
  requireCondition(
    size >= (wide ? 56 : 32) && count > 0 && count !== 65535,
    'ELF program headers missing or unsupported',
  );
  bounded(b, offset, size * count);
  const loads = [],
    relros = [];
  for (let i = 0; i < count; i++) {
    const p = offset + i * size;
    const type = u32(p);
    if (type !== 1 && type !== 0x6474e552) continue;
    const label = type === 1 ? 'PT_LOAD' : 'GNU_RELRO';
    const fileOffset = wide ? u64(p + 8) : u32(p + 4);
    const address = wide ? u64(p + 16) : u32(p + 8);
    const fileSize = wide ? u64(p + 32) : u32(p + 16);
    const memorySize = wide ? u64(p + 40) : u32(p + 20);
    const flags = u32(p + (wide ? 4 : 24));
    bounded(b, fileOffset, fileSize);
    requireCondition(
      memorySize >= fileSize,
      `ELF ${label} memory size smaller than file size`,
    );
    const end = address + memorySize;
    requireCondition(
      Number.isSafeInteger(end),
      `ELF ${label} virtual range exceeds safe bounds`,
    );
    if (type === 1) {
      const alignment = wide ? u64(p + 48) : u32(p + 28);
      requireCondition(
        alignment >= 16384 &&
          Number.isInteger(Math.log2(alignment)) &&
          fileOffset % alignment === address % alignment,
        'ELF PT_LOAD must support 16 KB alignment',
      );
      loads.push({address, end, writable: Math.floor(flags / 2) % 2 === 1});
    } else relros.push({address, end});
  }
  requireCondition(loads.length > 0, 'ELF has no PT_LOAD segments');
  // Android's linker rounds RELRO protection out to page boundaries.
  // Writable LOAD data outside RELRO must not share either protected edge.
  // https://developer.android.com/guide/practices/page-sizes#relro-flag
  for (const relro of relros) {
    const containing = loads.filter(
      load => load.address <= relro.address && relro.end <= load.end,
    );
    // AndroidX/linker output can describe RELRO padding beyond p_memsz,
    // up to the containing LOAD's already mapped final page. This exception
    // must be anchored at that LOAD start and cannot swallow writable data
    // belonging to another LOAD.
    const paddingAnchors = loads.filter(
      load =>
        load.address === relro.address &&
        load.end > load.address &&
        load.end < relro.end &&
        relro.end <= Math.ceil(load.end / 16384) * 16384,
    );
    requireCondition(
      containing.length > 0 || paddingAnchors.length > 0,
      'ELF GNU_RELRO has no containing PT_LOAD',
    );
    if (containing.length === 0)
      requireCondition(
        paddingAnchors.some(
          anchor =>
            !loads.some(
              load =>
                load.writable &&
                Math.max(anchor.end, load.address) <
                  Math.min(relro.end, load.end),
            ),
        ),
        'ELF GNU_RELRO padding overlaps writable PT_LOAD data',
      );
    // bionic also rounds the start down. Inspect all writable LOADs,
    // because a distinct segment can share the same protected edge page.
    const protectedStart = Math.floor(relro.address / 16384) * 16384;
    const protectedEnd = Math.ceil(relro.end / 16384) * 16384;
    requireCondition(
      Number.isSafeInteger(protectedEnd),
      'ELF GNU_RELRO rounded protection exceeds safe bounds',
    );
    const overlapsWritable = (start, end) =>
      loads.some(
        load =>
          load.writable &&
          Math.max(start, load.address) < Math.min(end, load.end),
      );
    requireCondition(
      !overlapsWritable(protectedStart, relro.address),
      'ELF GNU_RELRO start must be aligned to 16 KB when protected PT_LOAD data precedes it',
    );
    requireCondition(
      relro.end % 16384 === 0 ||
        !containing.some(load => load.writable && relro.end < load.end),
      'ELF GNU_RELRO end must be aligned to 16 KB when writable PT_LOAD data follows',
    );
    requireCondition(
      !overlapsWritable(relro.end, protectedEnd),
      'ELF GNU_RELRO end must be aligned to 16 KB when protected PT_LOAD data follows it',
    );
  }
}

// Read central directory and cross-check local headers; do not trust filenames
// reported by an external unzip command or silently skip failed decompression.
function isNativeLibrary(name, apk = false) {
  return (
    apk ? /^lib\/[^/]+\/[^/]+\.so$/ : /^(?:[^/]+\/)?lib\/[^/]+\/[^/]+\.so$/
  ).test(name);
}
function readZip(b, apk) {
  let end = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 65557); i--) {
    if (
      b.readUInt32LE(i) === 0x06054b50 &&
      i + 22 + b.readUInt16LE(i + 20) === b.length
    ) {
      end = i;
      break;
    }
  }
  requireCondition(end >= 0, 'ZIP end directory missing');
  requireCondition(
    b.readUInt16LE(end + 4) === 0 && b.readUInt16LE(end + 6) === 0,
    'ZIP multi-disk unsupported',
  );
  const count = b.readUInt16LE(end + 10),
    start = b.readUInt32LE(end + 16),
    size = b.readUInt32LE(end + 12);
  requireCondition(
    count > 0 &&
      count !== 65535 &&
      start + size === end &&
      b.readUInt16LE(end + 8) === count,
    'ZIP directory invalid/ZIP64 unsupported',
  );
  bounded(b, start, size);
  let cursor = start;
  const entries = [];
  const names = new Set();
  for (let i = 0; i < count; i++) {
    bounded(b, cursor, 46);
    requireCondition(
      b.readUInt32LE(cursor) === 0x02014b50,
      'ZIP central header invalid',
    );
    const flags = b.readUInt16LE(cursor + 8),
      method = b.readUInt16LE(cursor + 10);
    const compressed = b.readUInt32LE(cursor + 20),
      expanded = b.readUInt32LE(cursor + 24);
    const nameLength = b.readUInt16LE(cursor + 28),
      extraLength = b.readUInt16LE(cursor + 30),
      commentLength = b.readUInt16LE(cursor + 32),
      local = b.readUInt32LE(cursor + 42);
    bounded(b, cursor + 46, nameLength + extraLength + commentLength);
    const name = b
      .subarray(cursor + 46, cursor + 46 + nameLength)
      .toString('utf8');
    requireCondition(
      !names.has(name) && flags % 2 === 0 && [0, 8].includes(method),
      'ZIP duplicate/encrypted/unsupported entry',
    );
    names.add(name);
    bounded(b, local, 30);
    requireCondition(
      b.readUInt32LE(local) === 0x04034b50 &&
        b.readUInt16LE(local + 6) === flags &&
        b.readUInt16LE(local + 8) === method,
      'ZIP local header mismatch',
    );
    const localName = b.readUInt16LE(local + 26),
      localExtra = b.readUInt16LE(local + 28),
      dataOffset = local + 30 + localName + localExtra;
    bounded(b, local + 30, localName + localExtra);
    requireCondition(
      b
        .subarray(local + 30, local + 30 + localName)
        .equals(b.subarray(cursor + 46, cursor + 46 + nameLength)),
      'ZIP local filename mismatch',
    );
    bounded(b, dataOffset, compressed);
    requireCondition(
      dataOffset + compressed <= start,
      'ZIP data overlaps directory',
    );
    if (
      /\.so$/.test(name) ||
      /(?:^|\/)index\.android\.bundle$/.test(name) ||
      /\.apk$/.test(name) ||
      /(?:^|\/)classes(?:[2-9]\d*|1\d+)?\.dex$/.test(name)
    ) {
      requireCondition(expanded <= 1024 * 1024 * 1024, 'ZIP entry too large');
      const packed = b.subarray(dataOffset, dataOffset + compressed);
      const data =
        method === 0
          ? packed
          : zlib.inflateRawSync(packed, {maxOutputLength: expanded});
      requireCondition(data.length === expanded, 'ZIP expanded size mismatch');
      if (isNativeLibrary(name, apk)) {
        verifyElf(data);
        requireCondition(
          !apk || method !== 0 || dataOffset % 16384 === 0,
          `ZIP native library ${name} is not aligned to 16 KB`,
        );
      }
      entries.push({name, data, method, dataOffset});
    }
    cursor += 46 + nameLength + extraLength + commentLength;
  }
  requireCondition(cursor === end, 'ZIP directory size mismatch');
  return entries;
}
function adler32(data) {
  let a = 1,
    b = 0;
  for (const byte of data) {
    a = (a + byte) % 65521;
    b = (b + a) % 65521;
  }
  return b * 65536 + a;
}
function inspectDex(data) {
  bounded(data, 0, 112);
  requireCondition(
    data[7] === 0 &&
      /^dex\n0(?:35|37|38|39|40)$/.test(data.subarray(0, 7).toString('latin1')),
    'Unsupported or unreadable DEX magic',
  );
  requireCondition(
    data.readUInt32LE(32) === data.length &&
      data.readUInt32LE(36) === 112 &&
      data.readUInt32LE(40) === 0x12345678,
    'DEX header/size invalid',
  );
  requireCondition(
    data.readUInt32LE(8) === adler32(data.subarray(12)) &&
      data
        .subarray(12, 32)
        .equals(crypto.createHash('sha1').update(data.subarray(32)).digest()),
    'DEX checksum/signature invalid',
  );
  const table = (countAt, size) => {
    const count = data.readUInt32LE(countAt),
      offset = data.readUInt32LE(countAt + 4);
    requireCondition(
      count === 0 ? offset === 0 : offset >= 112 && offset % 4 === 0,
      'DEX table offset invalid',
    );
    bounded(data, offset, count * size);
    return {count, offset};
  };
  const strings = table(56, 4),
    types = table(64, 4),
    classes = table(96, 32);
  table(72, 12);
  table(80, 8);
  table(88, 8);
  const dataSize = data.readUInt32LE(104),
    dataStart = data.readUInt32LE(108);
  bounded(data, dataStart, dataSize);
  requireCondition(
    dataStart >= 112 && dataStart + dataSize === data.length,
    'DEX data section invalid',
  );
  const mapOffset = data.readUInt32LE(52);
  bounded(data, mapOffset, 4);
  requireCondition(
    mapOffset >= dataStart && mapOffset % 4 === 0,
    'DEX map offset invalid',
  );
  const mapCount = data.readUInt32LE(mapOffset);
  bounded(data, mapOffset + 4, mapCount * 12);
  requireCondition(mapCount > 0, 'DEX map missing');
  const mapTypes = new Set();
  let previous = -1;
  for (let i = 0; i < mapCount; i++) {
    const p = mapOffset + 4 + i * 12,
      type = data.readUInt16LE(p),
      count = data.readUInt32LE(p + 4),
      offset = data.readUInt32LE(p + 8);
    requireCondition(
      !mapTypes.has(type) &&
        count > 0 &&
        offset > previous &&
        offset < data.length,
      'DEX map entry invalid',
    );
    mapTypes.add(type);
    previous = offset;
  }
  requireCondition(
    mapTypes.has(0) && mapTypes.has(0x1000),
    'DEX header/map entries missing',
  );
  const readString = index => {
    requireCondition(index < strings.count, 'DEX string index out of bounds');
    let cursor = data.readUInt32LE(strings.offset + index * 4),
      units = 0,
      shift = 0;
    requireCondition(cursor >= dataStart, 'DEX string outside data section');
    for (let i = 0; i < 5; i++) {
      bounded(data, cursor, 1);
      const byte = data[cursor++];
      units += (byte % 128) * 2 ** shift;
      if (byte < 128) break;
      requireCondition(i < 4, 'DEX malformed ULEB128');
      shift += 7;
    }
    requireCondition(units <= data.length, 'DEX string length invalid');
    let result = '';
    let count = 0;
    while (true) {
      bounded(data, cursor, 1);
      const byte = data[cursor++];
      if (byte === 0) break;
      let code = byte;
      if (byte >= 0xc0 && byte < 0xe0) {
        bounded(data, cursor, 1);
        const next = data[cursor++];
        requireCondition(next >= 0x80 && next < 0xc0, 'DEX MUTF-8 invalid');
        code = (byte % 32) * 64 + (next % 64);
      } else if (byte >= 0xe0 && byte < 0xf0) {
        bounded(data, cursor, 2);
        const next = data[cursor++],
          last = data[cursor++];
        requireCondition(
          next >= 0x80 && next < 0xc0 && last >= 0x80 && last < 0xc0,
          'DEX MUTF-8 invalid',
        );
        code = (byte % 16) * 4096 + (next % 64) * 64 + (last % 64);
      } else requireCondition(byte < 0x80, 'DEX MUTF-8 invalid');
      result += String.fromCharCode(code);
      count++;
    }
    requireCondition(count === units, 'DEX string length mismatch');
    return result;
  };
  const descriptors = [];
  for (let i = 0; i < types.count; i++)
    descriptors.push(readString(data.readUInt32LE(types.offset + i * 4)));
  const definitions = [];
  for (let i = 0; i < classes.count; i++) {
    const index = data.readUInt32LE(classes.offset + i * 32);
    requireCondition(index < types.count, 'DEX class index out of bounds');
    definitions.push(descriptors[index]);
  }
  return {descriptors, definitions};
}
function verifyDexEntries(entries, edition) {
  const dex = entries.filter(entry =>
    /(?:^|\/)classes(?:[2-9]\d*|1\d+)?\.dex$/.test(entry.name),
  );
  requireCondition(dex.length > 0, 'Artifact has no readable classes DEX');
  const inspected = dex.map(entry => inspectDex(entry.data));
  const loopback =
    /^Lcom\/taskthread\/app\/(?:Loopback(?:Module|Package)(?:\$[^;]+)?|specs\/NativeLoopbackSpec);$/;
  if (edition === 'prod')
    requireCondition(
      !inspected.some(file =>
        file.descriptors.some(name => loopback.test(name)),
      ),
      'Production DEX contains native Loopback implementation/package/spec',
    );
  else {
    const definitions = inspected.flatMap(file => file.definitions);
    for (const name of [
      'Lcom/taskthread/app/LoopbackModule;',
      'Lcom/taskthread/app/LoopbackPackage;',
      'Lcom/taskthread/app/specs/NativeLoopbackSpec;',
    ])
      requireCondition(
        definitions.includes(name),
        `Sideload DEX missing native Loopback definition: ${name}`,
      );
  }
}
function run(command, args) {
  try {
    return execFileSync(command, args, {
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
      timeout: 120000,
      stdio: ['ignore', 'pipe', 'pipe'],
    });
  } catch (e) {
    throw new Error(
      `Inspection command failed: ${path.basename(command)} ${args[0] || ''}: ${String(e.stderr || e.message).slice(0, 1800)}`,
    );
  }
}
function verifyBundle(data, edition, filename) {
  const hermesMagic = Buffer.from('c61fbc03c103191f', 'hex');
  let text;
  if (data.subarray(0, 8).equals(hermesMagic)) {
    requireCondition(
      filename,
      'Hermes inspection requires a readable bundle file',
    );
    const compiler =
      process.env.HERMESC ||
      path.resolve(
        __dirname,
        '../node_modules/react-native/sdks/hermesc/linux64-bin/hermesc',
      );
    text = run(compiler, ['-b', '-dump-bytecode', filename]);
    requireCondition(
      /Bytecode|Global String Table|Function</.test(text),
      'Hermes decoder produced unrecognized output',
    );
  } else {
    text = new TextDecoder('utf-8', {fatal: true}).decode(data);
    requireCondition(
      text.trim().length > 0 &&
        !Array.from(text).some(char => {
          const code = char.charCodeAt(0);
          return code < 9 || (code > 13 && code < 32);
        }) &&
        /(?:var |function|__d\(|=>|\(function)/.test(text),
      'Unknown JavaScript bundle encoding',
    );
    // Parse without executing: valid UTF-8 alone does not establish that the
    // bytes are an inspectable JavaScript program.
    // eslint-disable-next-line no-new -- syntax validation without execution
    new vm.Script(text, {filename: 'packaged-index.android.bundle'});
  }
  const phone = [
    'phoneAgent/PhoneAgentSession',
    'phoneAgent/bridge',
    'PhoneAgentSession',
  ];
  const automation = [
    'bench-run-button',
    'BENCH_RUN_MATRIX',
    'memory-snapshot-container',
    'tts-command-container',
  ];
  for (const marker of automation)
    requireCondition(
      !text.includes(marker),
      `Release includes automation marker: ${marker}`,
    );
  if (edition === 'prod') {
    for (const marker of [
      ...phone,
      'LoopbackModule',
      'connectChatGPTOssLoopback',
      'ossLoopback/',
    ])
      requireCondition(
        !text.includes(marker),
        `Production includes forbidden marker: ${marker}`,
      );
  } else
    requireCondition(
      phone.some(marker => text.includes(marker)),
      'Sideload bundle missing actual phone-agent implementation marker',
    );
}
function verifyMetadata(xml, args) {
  const doc = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: '',
    parseAttributeValue: false,
  }).parse(xml);
  const m = doc.manifest;
  requireCondition(
    m &&
      Object.prototype.hasOwnProperty.call(m, 'application') &&
      !Array.isArray(m.application),
    'Decoded manifest unreadable',
  );
  requireCondition(
    m.package ===
      `com.taskthread.app${args.edition === 'sideload' ? '.sideload' : ''}`,
    'Wrong application package',
  );
  requireCondition(
    String(m['android:versionCode']) === args['version-code'] &&
      m['android:versionName'] === args['version-name'],
    'Wrong artifact version',
  );
  requireCondition(
    m.application['android:debuggable'] === undefined ||
      m.application['android:debuggable'] === 'false',
    'Artifact is debuggable or value unreadable',
  );
}
function verifyApkMetadata(manifest, badging, args) {
  const pkg = badging.match(
    /^package: name='([^']+)' versionCode='([^']+)' versionName='([^']+)'/m,
  );
  requireCondition(pkg, 'aapt2 package metadata unreadable');
  requireCondition(
    /E: manifest(?:\s|$)/m.test(manifest) &&
      /E: application(?:\s|$)/m.test(manifest),
    'aapt2 manifest tree unreadable',
  );
  const debugLines = manifest
    .split('\n')
    .filter(line =>
      /^\s*A:\s+(?:android:|http:\/\/schemas\.android\.com\/apk\/res\/android:)?debuggable(?:\(|=|\s)/.test(
        line,
      ),
    );
  requireCondition(
    !/^application-debuggable(?:\s|$)/m.test(badging) &&
      debugLines.length <= 1 &&
      debugLines.every(line =>
        /[=]\s*(?:false|\(type 0x12\)0x0)\s*$/.test(line),
      ),
    'Artifact is debuggable or value unreadable',
  );
  verifyMetadata(
    `<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="${pkg[1]}" android:versionCode="${pkg[2]}" android:versionName="${pkg[3]}"><application/></manifest>`,
    args,
  );
}
function verifyCertificate(output, expected) {
  const found = [
    ...output.matchAll(
      /(?:certificate SHA-256 digest:|SHA256:)\s*([0-9a-fA-F:]+)/g,
    ),
  ].map(m => m[1].replace(/:/g, '').toLowerCase());
  requireCondition(
    found.length > 0 &&
      found.every(value => value === expected.replace(/:/g, '').toLowerCase()),
    'Artifact certificate does not match expected SHA-256',
  );
}
function sdkTool(name) {
  requireCondition(process.env.ANDROID_HOME, 'ANDROID_HOME is required');
  const root = path.join(process.env.ANDROID_HOME, 'build-tools');
  const versions = fs
    .readdirSync(root)
    .filter(v => /^\d/.test(v))
    .sort((a, b) => b.localeCompare(a, undefined, {numeric: true}));
  const found = versions
    .map(v => path.join(root, v, name))
    .find(p => fs.existsSync(p));
  requireCondition(found, `Android SDK tool missing: ${name}`);
  return found;
}
function parseArgs(argv) {
  const allowed = [
    'artifact',
    'edition',
    'version-code',
    'version-name',
    'certificate-sha256',
  ];
  const args = {};
  for (let i = 0; i < argv.length; i += 2) {
    const key = argv[i].replace(/^--/, '');
    requireCondition(
      argv[i] === `--${key}` &&
        allowed.includes(key) &&
        !args[key] &&
        argv[i + 1] &&
        !argv[i + 1].startsWith('--'),
      'Invalid or duplicate CLI argument',
    );
    args[key] = argv[i + 1];
  }
  requireCondition(
    allowed.every(k => args[k]) &&
      ['prod', 'sideload'].includes(args.edition) &&
      /^[1-9]\d*$/.test(args['version-code']) &&
      /^[a-fA-F0-9]{64}$/.test(args['certificate-sha256'].replace(/:/g, '')),
    'Required artifact, edition, positive version-code, version-name, and certificate-sha256 arguments are invalid',
  );
  return args;
}
async function verify(args) {
  const artifact = path.resolve(args.artifact);
  const bytes = fs.readFileSync(artifact);
  const aab = /\.aab$/i.test(artifact);
  requireCondition(
    aab || /\.apk$/i.test(artifact),
    'Expected APK or AAB artifact',
  );
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'taskthread-release-'));
  try {
    const entries = readZip(bytes, !aab);
    requireCondition(
      entries.some(e => isNativeLibrary(e.name)),
      'No packaged native ELF libraries found',
    );
    verifyDexEntries(entries, args.edition);
    const bundles = entries.filter(e =>
      /(?:^|\/)index\.android\.bundle$/.test(e.name),
    );
    requireCondition(
      bundles.length === 1,
      'Expected exactly one readable compiled JS bundle',
    );
    const bundle = path.join(temp, 'index.android.bundle');
    fs.writeFileSync(bundle, bundles[0].data);
    verifyBundle(bundles[0].data, args.edition, bundle);
    if (!aab) {
      const signer = run(sdkTool('apksigner'), [
        'verify',
        '--verbose',
        '--print-certs',
        artifact,
      ]);
      verifyCertificate(signer, args['certificate-sha256']);
      const manifest = run(sdkTool('aapt2'), [
        'dump',
        'xmltree',
        artifact,
        '--file',
        'AndroidManifest.xml',
      ]);
      // aapt2 xmltree is a typed tree rather than XML; obtain decoded values
      // from badging, and explicitly reject unreadable debuggable attributes.
      const badging = run(sdkTool('aapt2'), ['dump', 'badging', artifact]);
      verifyApkMetadata(manifest, badging, args);
    } else {
      const jar = process.env.BUNDLETOOL_JAR;
      requireCondition(
        jar && fs.statSync(jar).isFile(),
        'BUNDLETOOL_JAR is required for AAB verification',
      );
      const signature = run('jarsigner', [
        '-verify',
        '-verbose',
        '-certs',
        artifact,
      ]);
      requireCondition(
        /jar verified\./i.test(signature) &&
          !/jar is unsigned|unsigned entries|not signed/i.test(signature),
        'AAB signature missing or incomplete',
      );
      verifyCertificate(
        run('keytool', ['-printcert', '-jarfile', artifact]),
        args['certificate-sha256'],
      );
      verifyMetadata(
        run('java', [
          '-jar',
          jar,
          'dump',
          'manifest',
          `--bundle=${artifact}`,
          '--module=base',
        ]),
        args,
      );
      const config = JSON.parse(
        run('java', ['-jar', jar, 'dump', 'config', `--bundle=${artifact}`]),
      );
      requireCondition(
        config?.optimizations?.uncompressNativeLibraries?.alignment ===
          'PAGE_ALIGNMENT_16K',
        'AAB configuration does not request 16 KB native ZIP alignment',
      );
      // Only packaging/alignment is inspected in these derived APKs. Use a
      // disposable local key so bundletool never reads or creates ~/.android
      // signing state, and never needs access to the publisher's private key.
      const temporaryKey = path.join(temp, 'inspection.p12');
      run('keytool', [
        '-genkeypair',
        '-keystore',
        temporaryKey,
        '-storetype',
        'PKCS12',
        '-storepass',
        'inspection-only',
        '-keypass',
        'inspection-only',
        '-alias',
        'inspection',
        '-keyalg',
        'RSA',
        '-keysize',
        '2048',
        '-validity',
        '1',
        '-dname',
        'CN=Disposable artifact alignment inspection',
        '-noprompt',
      ]);
      const apks = path.join(temp, 'generated.apks');
      run('java', [
        '-jar',
        jar,
        'build-apks',
        `--bundle=${artifact}`,
        `--output=${apks}`,
        '--mode=universal',
        `--ks=${temporaryKey}`,
        '--ks-pass=pass:inspection-only',
        '--key-pass=pass:inspection-only',
        '--ks-key-alias=inspection',
      ]);
      const generated = readZip(fs.readFileSync(apks), false).filter(e =>
        /\.apk$/.test(e.name),
      );
      requireCondition(
        generated.length > 0,
        'AAB alignment requires bundletool-generated APKs; none readable',
      );
      for (const apk of generated)
        requireCondition(
          readZip(apk.data, true).some(e => isNativeLibrary(e.name)),
          'Generated APK has no native libraries',
        );
    }
    return `Verified ${args.edition} ${path.basename(artifact)}: identity, version, signer, bundle markers, ELF and native ZIP alignment`;
  } finally {
    fs.rmSync(temp, {recursive: true, force: true});
  }
}
if (require.main === module) {
  Promise.resolve()
    .then(() => verify(parseArgs(process.argv.slice(2))))
    .then(message => console.log(message))
    .catch(error => {
      console.error(`Release verification failed: ${error.message}`);
      process.exitCode = 1;
    });
}
module.exports = {
  verifyElf,
  inspectDex,
  verifyDexEntries,
  readZip,
  verifyBundle,
  verifyMetadata,
  verifyApkMetadata,
  verifyCertificate,
  parseArgs,
  verify,
};
