# Thread artwork

`thread-icon-master.png` is the opaque app/store master. `thread-icon-foreground.png` is the transparent adaptive foreground, with space for launcher masks. They were generated from the owner's supplied champagne-filament knot references; they are derivatives, not copies of the original uploads. The originals remain in the conversation.

Run `node scripts/generate-thread-icons.js` with ImageMagick installed to package Android legacy/round/adaptive/themed assets, the shared in-app logo, and the 512px Google Play icon. This is an offline resizing/packaging operation; it does not regenerate the design. Check launcher masks on a device after artwork changes. Native iOS assets are outside this Google Play task.

Do not restore the former yellow, B, or neural-network marks. The old `make-novamind-icons.py` entry point delegates to the current packager.
