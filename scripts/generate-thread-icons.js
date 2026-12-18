#!/usr/bin/env node
/** Package the source-controlled Thread artwork. Requires ImageMagick and Inkscape. */
const {spawnSync} = require('child_process');
const path = require('path');
const fs = require('fs');

const root = path.resolve(__dirname, '..');
const master = path.join(root, 'assets/brand/thread-icon-master.png');
const monochrome = path.join(root, 'assets/brand/versions/loop-knot-v4/themed.svg');
const foreground = path.join(root, 'assets/brand/thread-icon-foreground.png');
function convert(args) {
  const result = spawnSync('convert', args, {encoding: 'utf8'});
  if (result.error || result.status !== 0) {
    throw new Error(
      result.error?.message || result.stderr || 'ImageMagick conversion failed',
    );
  }
}
function resize(source, size, output) {
  fs.mkdirSync(path.dirname(output), {recursive: true});
  convert([source, '-resize', `${size}x${size}!`, '-strip', output]);
}
if (process.argv.includes('--ios-only')) {
  if (!fs.existsSync(master)) {
    throw new Error(
      'The Thread icon master must exist before packaging iOS icons.',
    );
  }
  const dir = path.join(
    root,
    'ios/TaskThread/Images.xcassets/AppIcon.appiconset',
  );
  const manifest = path.join(dir, 'Contents.json');
  const contents = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  for (const image of contents.images) {
    const scale = parseFloat(image.scale || '1x');
    const [width, height] = image.size
      .split('x')
      .map(value => Number(value) * scale);
    image.filename =
      image.filename || `thread-icon-${image.size}-${image.scale || '1x'}.png`;
    convert([
      master,
      '-resize',
      `${width}x${height}!`,
      '-alpha',
      'off',
      '-strip',
      `PNG24:${path.join(dir, image.filename)}`,
    ]);
  }
  fs.writeFileSync(manifest, `${JSON.stringify(contents, null, 2)}\n`);
  console.log('Packaged iOS app icons from the Thread master.');
  process.exit(0);
}
if (!fs.existsSync(master) || !fs.existsSync(foreground)) {
  throw new Error(
    'Both Thread brand masters must exist before packaging icons.',
  );
}
resize(master, 1024, path.join(root, 'src/assets/taskthread-logo.png'));
resize(
  master,
  512,
  path.join(root, 'fastlane/metadata/android/en-US/images/icon.png'),
);
const res = path.join(root, 'android/app/src/main/res');
for (const [density, scale] of Object.entries({
  mdpi: 1,
  hdpi: 1.5,
  xhdpi: 2,
  xxhdpi: 3,
  xxxhdpi: 4,
})) {
  const dir = path.join(res, `mipmap-${density}`);
  const size = 48 * scale;
  resize(master, size, path.join(dir, 'ic_launcher.png'));
  convert([
    '-size',
    `${size}x${size}`,
    'xc:none',
    '-fill',
    'white',
    '-draw',
    `circle ${size / 2},${size / 2} ${size / 2},0`,
    '-write',
    'mpr:round-mask',
    '+delete',
    master,
    '-resize',
    `${size}x${size}!`,
    'mpr:round-mask',
    '-alpha',
    'off',
    '-compose',
    'CopyOpacity',
    '-composite',
    '-strip',
    path.join(dir, 'ic_launcher_round.png'),
  ]);
  resize(foreground, 108 * scale, path.join(dir, 'ic_launcher_foreground.png'));
  // Themed launchers use only alpha. Preserve the eyes as cutouts.
  const render = spawnSync('inkscape', [
    monochrome,
    '--export-width=' + 108 * scale,
    '--export-height=' + 108 * scale,
    '--export-filename=' + path.join(dir, 'ic_launcher_monochrome.png'),
  ], {encoding: 'utf8'});
  if (render.error || render.status !== 0) {
    throw new Error(render.error?.message || render.stderr);
  }
}
console.log(
  'Packaged Android launcher, adaptive/themed, in-app and Play icons from Thread masters.',
);
