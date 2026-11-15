Run `GRADLE_USER_HOME=<prepared Gradle cache> bash android/app/src/test/audio-normalizer/run.sh`.

This standalone JVM harness exercises the production streaming PCM decoder/resampler and WAV writer: byte/frame boundaries, stereo downmix, 8/16/24/32-bit integer and float PCM, 8–96kHz sample counts, chunk independence, anti-alias filtering, invalid formats/samples, WAV sizes/headers, segmentation, and cleanup limited to files the writer created.

It does not exercise MediaExtractor, MediaCodec, the React Native bridge, or iOS AVAudioFile/AVAudioConverter. Device acceptance remains required for m4a/AAC/MP3/WAV fixtures at different rates/channels; malformed/truncated files; metadata versus actual duration; cancel during decode/finalization; full storage; app backgrounding; retries; and confirming Whisper accepts each generated segment. iOS compilation requires macOS/Xcode.
