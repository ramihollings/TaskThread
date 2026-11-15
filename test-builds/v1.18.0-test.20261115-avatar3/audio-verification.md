# Independent native audio APK inspection

Result: **PASS** for both 1.18.0/code3 DEBUG editions.

| Edition | Package | APK SHA-256 |
| --- | --- | --- |
| prod | com.taskthread.app | b1c34a25e5f2ffca8c1cea8789f434ab8ec6834872385810ad5c60550cf7cd6c |
| sideload | com.taskthread.app.sideload | 4cc87b9be7a74aec5dc3d2f36a8716a622bb0400ef4148838e9d0bed61886a82 |

Decoded packaged DEX proves MainApplication constructs AudioNormalizerPackage and adds that same instance to its package list; the package dispatches AudioNormalizer to AudioNormalizerModule; the module extends generated NativeAudioNormalizerSpec. Both normalizeAudio and cancelAudioNormalization have the expected Promise method descriptors, actual implementations, and generated ReactMethod annotations. Module/package definitions are in classes19.dex; the generated spec is in classes21.dex.

Manifest-linked compiled Android backup XML explicitly excludes file/meetings/ and file/stt/ from both cloud backup and device transfer. Legacy include-only policy also omits these directories. The cloud encryption-capability guard remains enabled.

Both APKs retain the expected development signer and debuggable=true state. The production-release metadata gate correctly rejects them with: `Artifact is debuggable or value unreadable`.

This checks packaged wiring and backup policy. Device audio recording, codec behavior, native cancellation timing, iOS, and production release acceptance are not certified.

Full machine-readable evidence: audio-artifact-inspection.json. Decoded evidence: audio-{prod,sideload}-{module,package,spec,application-host}.smali and audio-{prod,sideload}-backup-{legacy,modern}-tree.txt.
