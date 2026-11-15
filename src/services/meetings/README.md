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

Imported audio is copied into the capture's private directory. The native
`AudioNormalizer` uses platform codecs to produce the same bounded WAV segments;
the input limit is 256 MiB and the decoded duration limit is sixty minutes. Builds
without that native module show an import error. Renaming compressed audio is never
used as conversion. Android/iOS codec support still depends on the device.

The shared `WhisperEngine` uses the pinned English `tiny.en` model. Downloaded
weights are SHA-256/size checked before a temporary file is promoted. Transcription
creates and releases a context for each bounded WAV. Cancellation stops the active
native operation and waits for its result before releasing the context. Successful
audio segments remain available for retry after a transcription failure.

All capture content and metadata live under `DocumentDirectoryPath/meetings/`.
Directories are excluded from iOS backups; Android backup rules exclude the same
tree. The index contains at most 100 records and is published by renaming a fresh
JSON file. Transcript and summary text are separate files, written only by explicit
Save. A failed index write preserves the previous saved text. Deleting a capture
removes its owned directory; storage/deletion failures are surfaced to the user.
Temporary/unpublished files can remain after process termination or failed cleanup;
deleting their capture removes its complete directory. Audio is not held for an
entire meeting in JS, and audio is never uploaded by this workflow.

Summaries use the currently selected completion engine without tools or automatic
cloud routing. They reserve the application's inference lease. Source sections are
bounded by a conservative UTF-8 byte budget and combined in bounded passes. Cloud
text sharing requires consent matching the exact selected model/endpoint snapshot.
Changing transcript text clears its draft summary. Saving to Memory and opening
text in chat are separate explicit actions. Opening chat persists text locally and
does not start a model request; follow-up chat uses the normal chat settings.

Unit tests exercise byte-exact recording segmentation, write ordering, limits,
cancellation, resource ownership, download validation, metadata publication,
editable text persistence, retry behavior, and summary consent. Native microphone,
codec, interruption, storage-pressure, and long-meeting behavior must additionally
be tested on real devices. No device performance or background-recording claim is
implied by the JS tests.
