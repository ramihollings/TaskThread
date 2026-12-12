# Local meeting capture

Capture combines foreground recording, audio import, editable Whisper transcripts,
and explicitly requested model summaries. It does not join calls, identify speakers,
or record while the app is in the background or the screen is locked.

`MeetingPcmRecorder` writes mono 16 kHz PCM16 WAV files as audio arrives. Files roll
every three minutes without restarting the microphone. Recording stops after sixty
minutes, on stream/write failures, or when the pending write queue exceeds 512 KiB.
The shared microphone lease prevents dictation from replacing the meeting listener.
The same lease covers meeting transcription so dictation cannot take its Whisper
context between segments.

Imported audio is streamed through the shared native bounded copier into the
capture's private directory. The 256 MiB limit is enforced while reading,
independent of provider-reported sizes; cancellation retains the source and removes
partial copies. The native
`AudioNormalizer` uses platform codecs to produce the same bounded WAV segments;
the input limit is 256 MiB and the decoded duration limit is sixty minutes. Builds
without that native module show an import error. Renaming compressed audio is never
used as conversion. Android/iOS codec support still depends on the device.

Capture and chat dictation share the same language setting and a choice of
[six local Whisper packs](../stt/NATIVE_SETUP.md#speech-packs). Fast (78 MB)
suits quick dictation, Detail (148 MB) suits everyday meetings, and Precision
(190 MB) uses quantized Whisper Small for detailed conversations. Precision is
opt-in and can take longer and use more memory. Each tier offers English and
multilingual versions. English packs force English. Multilingual packs can
detect the language or use an explicit selection.

The shared `WhisperEngine` blocks pack changes and removal while in use.
It verifies the file size and SHA-256 digest before installing a download. Transcription
creates and releases a context for each bounded WAV. Cancellation stops the active
native operation and waits for its result before releasing the context. Successful
audio segments remain available for retry after a transcription failure.

All capture content and metadata live under `DocumentDirectoryPath/meetings/`.
Directories are excluded from iOS backups; Android backup rules exclude the same
tree. The index contains at most 100 records and is published by renaming a fresh
JSON file. Transcript, summary and timestamp-review data are separate files,
written only by explicit Save. Review data is published alongside its transcript
in the same index commit, and remains optional for pre-upgrade captures. A failed index write preserves the previous saved text. Deleting a capture
removes its owned directory; storage/deletion failures are surfaced to the user.
Temporary/unpublished files can remain after process termination or failed cleanup;
deleting their capture removes its complete directory. Audio is not held for an
entire meeting in JS, and audio is never uploaded by this workflow.

Summaries use the currently selected completion engine without tools or automatic
cloud routing. They reserve the application's inference lease. Source sections are
bounded by a conservative UTF-8 byte budget and combined in bounded passes. Cloud
text sharing requires consent matching the exact selected model/endpoint snapshot.
Changing transcript text clears its draft summary. Saving to Memory and opening
text in chat are separate explicit actions. A meeting-linked project is resolved
before saving a Memory record, and its scope is included in the original write;
project memory cannot briefly enter global retrieval. Opening chat persists text locally and
does not start a model request; follow-up chat uses the normal chat settings.

Unit tests exercise byte-exact recording segmentation, write ordering, limits,
cancellation, resource ownership, download validation, metadata publication,
editable text persistence, retry behavior, and summary consent. Native microphone,
codec, interruption, storage-pressure, and long-meeting behavior must additionally
be tested on real devices. No device performance or background-recording claim is
implied by the JS tests.


## Review and follow-through

Whisper’s native centisecond timestamps are converted to milliseconds and offset
by each three-minute audio chunk. Playback owns a separate NitroSound instance,
serializes starts/seeks/stops, and maps an absolute timestamp back to its local WAV.
Playback stops when Capture loses drawer focus, closes, backgrounds, or starts
another capture operation. Microphone preparation awaits pending native playback
stops before taking ownership.
Native seek accuracy depends on the device player. Transcript edits retain original
timings with an explicit “original transcription” label; they never pretend to
re-align corrected words. Bookmarks (up to 100) save with transcript edits. Text
export includes the reviewed transcript, summary, original timestamps and bookmarks.

Only bullet lines under an explicit Action items section become suggestions. The
user chooses a suggestion, edits the title, optionally enters a calendar due date
and project, then explicitly creates the task. Source IDs and stable proposal IDs
retain provenance and prevent duplicate handoffs. No owner/date is inferred and no
notification is claimed. Meeting/project linking is a separate explicit action;
opening a linked meeting in chat preserves its project and source identity.

`importSharedAudio` is a separate safe handoff for Android share intake: it returns
a capture ID only after the original is copied and indexed locally, with no
normalization or transcription. The intake cache may then be released. Errors
reject, and unsaved capture edits must be saved first. The normal Import audio
workflow continues to normalize and transcribe in the foreground.

## Talk to Thread

The default controls record one local Whisper turn for review. **Start hands-free** requires a downloaded speech pack, a local language model, a downloaded neural voice and explicit confirmation each session. Sustained sound followed by a 1.5-second pause submits a turn locally. The microphone starts again only after the spoken reply finishes. No sound for 12 seconds or continuous noise for 45 seconds ends the session without submitting that recording. Stop, leaving this screen and backgrounding the app all cancel the session.

Both modes use only the loaded on-device language model. They bypass tools, routing and system voices. History is limited to six turns and trimmed to the active model’s context budget. Inference ownership covers preparation and native completion. Cancellation waits for settlement. Export turns or open the text as a chat draft before leaving. Voice conversation history stays in memory.

[`speechPacks.ts`](../stt/speechPacks.ts) pins all six packs to the official
[whisper.cpp revision](https://huggingface.co/ggerganov/whisper.cpp/tree/5359861c739e955e79d9a303bcbc70fb988958b1).
Models download separately from the APK. Both Precision downloads matched the
publisher's file sizes and SHA-256 digests. Transcription speed and accuracy
vary with the device and recording.
