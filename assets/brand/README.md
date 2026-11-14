# Thread artwork

The current artwork version is **`thread-filament-v1`**, recorded in [current.json](current.json). Its [version manifest](versions/thread-filament-v1/manifest.json) records the source commit, dimensions and SHA-256 hashes of both masters. The versioned copies preserve the artwork used for the published Android test builds.

| Master                       | Purpose                                                                 | Versioned source                                                                 |
| ---------------------------- | ----------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| `thread-icon-master.png`     | Opaque app/store artwork, 1254 × 1254                                   | [Filament v1](versions/thread-filament-v1/thread-icon-master.png)                |
| `thread-icon-foreground.png` | Transparent adaptive foreground with launcher-mask spacing, 1254 × 1254 | [Filament v1 foreground](versions/thread-filament-v1/thread-icon-foreground.png) |

The root-level master files are the packager's current inputs. They match this version's snapshots byte for byte. They were generated from the owner's champagne-filament knot references; they are derivatives, not copies of the original uploads. The originals remain in the conversation.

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
