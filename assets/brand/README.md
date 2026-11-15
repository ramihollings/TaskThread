# Thread artwork

The current artwork version is **`thread-ribbon-v2`**, recorded in [current.json](current.json). Its [version manifest](versions/thread-ribbon-v2/manifest.json) records the source base, dimensions and SHA-256 hashes of both masters. Broader champagne ribbons and a clear central opening make the knot easier to read at launcher size. The earlier [filament v1](versions/thread-filament-v1/manifest.json) remains preserved for comparison and rollback.

| Master                       | Purpose                                                                 | Versioned source                                                             |
| ---------------------------- | ----------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `thread-icon-master.png`     | Opaque app/store artwork, 1254 × 1254                                   | [Ribbon v2](versions/thread-ribbon-v2/thread-icon-master.png)                |
| `thread-icon-foreground.png` | Transparent adaptive foreground with launcher-mask spacing, 1254 × 1254 | [Ribbon v2 foreground](versions/thread-ribbon-v2/thread-icon-foreground.png) |

The root-level master files are the packager's current inputs and match v2's snapshots byte for byte. They are generated derivatives of the owner's champagne-knot direction. The originals remain in the conversation. The adaptive foreground has genuine transparency through the openings and generous safe spacing. The live avatar remains a procedural SVG with user-controlled density, pattern, dimension and motion, rather than a bitmap animation.

## Package the current artwork

With ImageMagick installed:

```sh
node scripts/generate-thread-icons.js
```

This packages Android legacy/round/adaptive/themed icons, the 1024px shared in-app logo and the 512px Play icon. To package the iOS app-icon catalog separately:

```sh
node scripts/generate-thread-icons.js --ios-only
```

These are offline sizing/format operations using the existing artwork. Native iOS source icons and launch colors/labels use the Thread identity; Xcode and device validation remain separate. Check launcher masks and startup visuals on devices before release.

## Change or restore a version

1. Preserve existing version directories. Create a new version directory for replacement artwork, with both masters and a manifest containing their dimensions and SHA-256 hashes.
2. Point `current.json` to the new version and copy those masters into the root-level input paths.
3. Run the relevant packager, inspect its outputs and record the artwork version with the next test release. To restore an earlier version, copy its masters back to the input paths and update `current.json` before packaging.

The [earlier screenshots and original visual reference](../../doc/screenshots/README.md) are retained separately. Do not restore the former yellow, B or neural-network marks as the current brand. The legacy `make-novamind-icons.py` entry point delegates to the current packager.

## Personal avatar, version 3

The live avatar now uses a six-loop Signature weave, shared appearance settings and precomputed SVG geometry. [Filament, ribbon and signal studies](versions/thread-avatar-v3/) are versioned with exact configurations and source hashes in [their manifest](versions/thread-avatar-v3/manifest.json). These are exports of the renderer, not app screenshots. They document the procedural artwork; the current launcher and store icon remains ribbon v2. Existing saved avatar configurations are preserved, with the new Signature available in the studio or through Reset.
