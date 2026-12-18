# Loop & Knot

[Version 4](versions/loop-knot-v4/manifest.json) brings the live avatar to Android, the Play store icon and the in-app logo. The 1024px master uses a navy background. Android adaptive icons place the transparent foreground in the safe region. The themed vector cuts out the eyes so they remain visible when the launcher chooses a single color.

Run `node scripts/generate-thread-icons.js` with ImageMagick and Inkscape to package all five densities. The avatar itself still uses the live procedural renderer. The Android design has a [vector source](versions/loop-knot-v4/loop.svg) and a [themed counterpart](versions/loop-knot-v4/themed.svg). Check the result under round, square and themed launcher masks before publishing. The iOS icon set has its own release cycle.

[Filament](versions/thread-filament-v1/), [ribbon](versions/thread-ribbon-v2/) and [avatar studies](versions/thread-avatar-v3/) remain available for reference.
