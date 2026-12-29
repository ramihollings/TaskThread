# Documents and Android sharing

Task Thread keeps an app-private document shelf with PDF, UTF-8 TXT and DOCX body text. Search runs locally against the extracted words. Selected search excerpts become chat context with document, page and chunk references; chat sources open the exact extracted page. Projects can link documents without copying their contents.

PDF extraction uses PDFBox Android 2.0.27.0 on Android API 24+ and PDFKit on iOS. The Android port is the latest published upstream release checked on 2026-11-16; its old Bouncy Castle dependencies are explicitly upgraded to 1.87. The upstream PDFBox license and NOTICE are shipped in Android assets/licenses. No PDF actions, links, embedded scripts or external resources are executed. iOS source requires macOS and device verification before an iOS release.

## Honest limits

- Up to 100 documents, 500 MiB of original files, 20 MiB per file, 500 PDF pages and one million extracted characters per document.
- Scans without selectable text show an OCR-needed explanation. The document parser needs a text layer. Separate features include Android [image text recognition](../living-threads.md#find-an-image-again) and optional local semantic search.
- PDF page numbers are retained. TXT and DOCX use one text section; printed DOCX pages are not guessed. Complex PDF columns and tables can read out of order.
- Precise questions use local full-text ranking. No matching excerpts means no supporting evidence. Explicit overview requests sample first, middle and last chunks and include a partial-coverage note; they do not imply the whole file was read by the model.
- Original and extracted files are local, excluded from Android cloud backup/device transfer and marked excluded from iOS backup. Local storage is not a promise of application-level encryption. A cloud chat can receive selected excerpts only through the app's normal explicit context/privacy controls.

Imports stream through native bounded file copying, independently of a content provider's reported file size. Cancellation is forwarded to the worker; callers wait for its operation to settle before cleaning files. Metadata publication uses serialized versioned atomic renames. Failed imports retain the old index; deletion tombstones retry file cleanup after interruption. Removing a source document does not remove excerpts already saved in chats.

## Share to Thread on Android

Android's Share sheet accepts plain text, images, PDF, DOCX and audio. Cold launches and `onNewIntent` both queue a temporary local copy while the source grants access. Choose what to keep in the review sheet before saving a permanent copy.

- Text can open an editable draft, enter the reading inbox, or become a reviewed knot.
- An image can be read on the device. Check the extracted text before saving. Keeping an image preview is optional.
- Documents enter the local shelf and open in its reader.
- Audio enters Capture as a saved original. The user chooses when to transcribe it.

The temporary Android share queue holds five items, at most 512 MiB total. Audio allows 256 MiB per item; documents allow 20 MiB; text allows 100,000 characters. Completed/dismissed copies are removed, and pending copies expire after 24 hours. Android can remove cache files sooner when storage is low. Unsupported, missing-grant and oversized inputs produce reviewable errors. File URIs from other apps are rejected; inbound files must use granted `content://` URIs. Native copies enforce byte limits while reading and use cancellation/timeouts for unresponsive providers. The iOS share extension is not implemented.

## Device acceptance checks

Cloud checks cover storage rollback, cancellation, scope/provenance, bounded context, DOCX ordering, unsupported input, and review-only handoffs. Native Android compilation validates registration and codegen. Before public release, test on a physical API 24+ and current Android device:

1. Import a selectable two-page PDF, scanned PDF, password-protected PDF, UTF-8 TXT and a DOCX with tables/breaks. Verify exact source pages and scan/error states.
2. Search a distinctive phrase, open its citation, ask a precise question, request an excerpt overview, and try an unrelated question.
3. Cancel a large import, interrupt the app, fill storage, remove a source and reopen the shelf. Existing documents must remain readable; incomplete files must be cleaned or show a retry notice.
4. Share text, PDF and audio with the app cold and already open. Confirm an editable draft, local document import and saved audio with no automatic transcription or model request.
5. Deny/revoke the source grant, share a malformed file, fill the five-item inbox and dismiss a pending item. Repeat with a cloud document provider and while another meeting/model operation is busy.
6. In Stay on this device mode, repeat import/search/share and verify no provider content request is made. The controls must remain usable with large text and narrow screens.
