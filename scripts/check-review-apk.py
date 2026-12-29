"""Verify the knowledge workspace, standalone privacy and native review media."""

import hashlib
import json
from pathlib import Path
import sys
from zipfile import ZipFile


def digest(data):
    return hashlib.sha256(data).hexdigest()


def require(ok, message):
    if not ok:
        raise SystemExit(message)


root = Path(__file__).resolve().parents[1]
notices = root / "android/app/src/main/assets/licenses"
require((notices / "task-thread-MIT.txt").read_bytes() == (root / "LICENSE").read_bytes(),
        "Refresh the in-app MIT notice to match LICENSE")
demo = root / "firebase" / "hosting" / "public" / "demo"
archive = json.loads((demo / "replays.json").read_text())
proof_hash = digest((demo / "revision.png").read_bytes())
verdicts = {"A": "Discrepancy", "B": "Matched", "C": "Needs clarification"}
require(archive["version"] == 1 and [r["take"] for r in archive["takes"]] == list(verdicts),
        "Expected three saved takes in A/B/C order")
media = {}
for recording in archive["takes"]:
    take = recording["take"]
    for filename in [f"review-{take}.mp4", f"thread-{take}.mp3"]:
        data = (demo / filename).read_bytes()
        require(len(data) > 0, f"Empty media file {filename}")
        media[filename] = digest(data)
    require(recording["model"] == "gpt-6.3-astra" and recording["proofSha256"] == proof_hash
            and recording["clipSha256"] == media[f"review-{take}.mp4"],
            f"Stale saved analysis for take {take}")
    rows = recording["suggestions"]
    require([r["status"] for r in rows] == [verdicts[take], "Matched", "Matched"],
            f"Review the verdict and draft for take {take}")
    for row in rows:
        require(0 <= row["startMs"] < row["endMs"] <= recording["durationMs"]
                and all(row[key].strip() for key in ("term", "source", "location", "observation")),
                f"Incomplete evidence for take {take}")
print("Verified 9 saved findings against 3 clips and the delivered proof.")
if len(sys.argv) > 1:
    with ZipFile(sys.argv[1]) as apk:
        # Resource names are shortened in release packages. Compare bytes instead.
        packaged = {digest(apk.read(name)) for name in apk.namelist()
                    if name.endswith((".mp3", ".mp4"))}
        for filename, expected in media.items():
            require(expected in packaged, f"Missing or stale APK media: {filename}")
        for notice in notices.glob("*.txt"):
            require(apk.read("assets/licenses/" + notice.name) == notice.read_bytes(),
                    f"Missing or stale notice: {notice.name}")
        bundle = apk.read("assets/index.android.bundle")
        require(b"task-thread-e8aad" not in bundle and b"task-thread-e8aad" not in apk.read("resources.arsc"),
                "Unexpected publisher Firebase configuration")
        # The native evidence player still bundles the sample media checked
        # above. The knowledge workspace no longer imports the launch replay UI.
        for label in (b"explore-screen", b"knowledge-backup", b"openai-setup",
                      b"personal-cloud-sync", b"Connect Link", b"Use invitation",
                      b"knowledge-map-all", b"reading-inbox", b"inbox-search",
                      b"add-to-thread", b"Reading options",
                      b"Review knot", b"Ask privately", b"Mail & newsletters",
                      b"MCP server", b"Thread matches", b"Pin to Home", b"Focus reading",
                      b"Wide line spacing", b"task-thread-MIT.txt"):
            require(label in bundle, f"Missing Android feature: {label!r}")
        # If a build includes the optional replay viewer, require its full archive.
        if b"Saved Astra review" in bundle:
            for recording in archive["takes"]:
                require(recording["clipSha256"].encode() in bundle, "Stale Android replay archive")
    print("Verified Android knowledge workspace and all six native review media files.")
