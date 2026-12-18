"""Exercise the public demo with Python Playwright against the Hosting emulator."""
import json
import os
from pathlib import Path
import shutil
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ORIGIN = os.getenv("REVIEW_ORIGIN", "http://127.0.0.1:5000").rstrip("/")
DEMO = ORIGIN + "/demo/"
ARCHIVE = json.loads((Path(__file__).parent / "public/demo/replays.json").read_text())
TAKES = {record["take"]: record for record in ARCHIVE["takes"]}
CASES = {
    "A": ("change", "Mismatch", "moves to the teal moon", "Draft correction"),
    "B": ("match", "Matched", "moves to the amber sun", "Review approval"),
    "C": ("ask", "Unclear", "stays between", "Draft a question"),
}


def until(page, expression, arg=None):
    # Poll from the test process. The demo disallows eval under its real CSP.
    for _ in range(100):
        if page.evaluate(expression, arg):
            return
        page.wait_for_timeout(60)
    raise AssertionError(expression)


def review(browser, width, height):
    page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
    page.add_init_script("Object.defineProperty(navigator, 'doNotTrack', {value: '1'})")
    page.set_default_timeout(7000)
    errors, requests = [], []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("request", lambda request: requests.append((request.method, request.url)))
    page.goto(DEMO + "?private=discard#take=A")
    expect(page.locator("#results")).to_be_hidden()
    page.click("#about")
    expect(page.locator("#instructions")).to_be_visible()
    page.keyboard.press("Escape")
    page.click("#proof")
    expect(page.locator("#detail")).to_be_visible()
    page.click("#dismiss")

    for code, (choice, status, movement, action) in CASES.items():
        expect(page.locator('[data-take][aria-pressed="true"]')).to_have_text("Take " + code)
        expect(page.locator("#results")).to_be_hidden()
        page.click("#play")
        until(page, "document.querySelector('video').currentTime > 0.1")
        until(page, "document.querySelector('track').track.cues?.length === 3")
        page.click("#transcript")
        expect(page.locator("#lines")).to_contain_text(movement)
        page.locator("#lines button").nth(1).click()
        until(page, "document.querySelector('video').currentTime >= 2.34")
        page.click('[data-choice="' + choice + '"]')
        expect(page.locator("#explanation")).to_contain_text("You got it.")
        expect(page.locator("#archive")).to_be_visible()
        expect(page.locator("#prompt")).to_contain_text("Astra")
        expect(page.locator("#guide")).to_be_hidden()
        expect(page.locator("#listen")).to_have_text("Hear Thread")
        page.click("#listen")
        expect(page.locator("#listen")).to_have_text("Stop voice")
        until(page, "voice.currentTime > 0 && clip.paused")
        assert page.evaluate("voice.currentSrc").endswith("thread-" + code + ".mp3")
        page.click("#listen")
        until(page, "voice.paused")
        page.click("#listen")
        expect(page.locator("#listen")).to_have_text("Stop voice")
        expect(page.locator("#archive-detail")).to_contain_text("GPT-6.3 Astra")
        expected = {"A": "Discrepancy", "B": "Matched", "C": "Needs clarification"}[code]
        expect(page.locator("#citations strong")).to_have_text([expected, "Matched", "Matched"])
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        for i, row in enumerate(TAKES[code]["suggestions"]):
            detail = page.locator("#citations details").nth(i)
            expect(detail.locator("summary")).to_contain_text(row["term"])
            detail.locator("summary").click()
            expect(detail.locator("p").first).to_be_visible()
            for key in ["source", "location", "observation", "next"]:
                if row[key]:
                    expect(detail).to_contain_text(row[key])
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            detail.locator("summary").click()
            page.locator("#citations button").nth(i).click()
            until(page, "voice.paused")
            until(page, """([start, end]) => {
                const clip = document.querySelector('video');
                return !clip.seeking && clip.currentTime >= start && clip.currentTime < end;
            }""", arg=[row["startMs"]/1000, row["endMs"]/1000])
        page.click("#switch-list")
        expect(page.locator("#prompt")).not_to_contain_text("Astra")
        expect(page.locator("#guide")).to_be_visible()
        expect(page.locator("#listen")).to_be_hidden()
        expect(page.locator("#finding")).to_have_text(status)
        expect(page.locator(".checks strong")).to_have_text([status, "Matched", "Matched"])
        expect(page.locator("#draft")).to_have_text(action)
        expect(page.locator("#transfer")).to_have_attribute("href", "/demo/check#clip=" + code)
        page.click("#decision")
        until(page, "document.querySelector('video').currentTime > 3.15")
        expect(page.locator("#cue-note")).to_contain_text(movement)
        for cue in ["brand", "roast", "design"]:
            page.click('button[data-cue="' + cue + '"]')
            expect(page.locator("#spot")).to_have_attribute("data-cue", cue)
            expect(page.locator("#spot")).to_be_visible()
            until(page, """time => {
              const clip = document.querySelector('video');
              return !clip.seeking && clip.currentTime >= time && clip.currentTime < time + 1.5;
            }""", arg={"design": 2.7, "brand": 5.95, "roast": 6.97}[cue])
        page.click("#draft")
        expect(page.locator("#note")).not_to_have_value("")
        page.fill("#note", "   ")
        expect(page.locator("#save")).to_be_disabled()
        page.fill("#note", "<b>Private edit " + code + "</b>")
        page.click("#save")
        expect(page.locator("#saved")).to_contain_text("<b>Private edit " + code + "</b>")
        expect(page.locator("#saved b")).to_have_count(0)
        page.click("#share-demo")
        expect(page.locator("#url")).to_have_value(DEMO + "#take=" + code)
        page.click("#dismiss")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert page.evaluate("!localStorage.length && !sessionStorage.length")
        page.click("#next-take")

    until(page, "document.querySelector('video').readyState >= 1")
    page.click('[data-choice="ask"]')
    expect(page.locator("#explanation")).to_contain_text("You picked")
    expect(page.locator("#saved")).to_contain_text("Private edit A")
    page.click("#again")
    expect(page.locator("#results")).to_be_hidden()
    page.goto(DEMO + "#take=C")
    page.reload()
    expect(page.locator('[data-take][aria-pressed="true"]')).to_have_text("Take C")
    page.click("#play")
    until(page, "document.querySelector('video').currentTime > 0.1")
    page.click('[data-choice="ask"]')
    expect(page.locator("#saved")).to_be_hidden()
    assert not errors, errors
    for method, url in requests:
        assert method == "GET" and url.startswith((DEMO, "blob:" + ORIGIN + "/")), (method, url)
        assert "Private" not in url
    page.close()
    print(f"Passed {width} × {height} with all takes, local notes, evidence and sharing")


def missing(browser, filename):
    page = browser.new_page()
    page.add_init_script("Object.defineProperty(navigator, 'doNotTrack', {value: '1'})")
    page.route("**/demo/" + filename, lambda route: route.abort())
    page.goto(DEMO)
    expect(page.locator("#missing")).to_be_visible()
    expect(page.locator('[data-choice="match"]')).to_be_disabled()
    expect(page.locator("#results")).to_be_hidden()
    if filename.endswith(".mp4"):
        page.click("#read")
        expect(page.locator("#lines")).to_contain_text("teal moon")
        page.click("#dismiss")
        page.click('[data-take="B"]')
        page.click("#play")
        until(page, "document.querySelector('video').currentTime > 0.1")
        expect(page.locator('[data-choice="match"]')).to_be_enabled()
    page.close()
    print("Blocked incomplete check for", filename)


def saved_review(browser):
    # A synthetic response exists only in this browser test, never in Hosting.
    page = browser.new_page(viewport={"width": 360, "height": 780})
    page.add_init_script("Object.defineProperty(navigator, 'doNotTrack', {value: '1'})")
    page.set_default_timeout(6500)
    requests, errors = [], []
    page.on("request", lambda r: requests.append((r.method, r.url)))
    page.on("pageerror", lambda error: errors.append(str(error)))
    row = dict(term="Switch the symbol", source="<b>Pointing</b>", status="Discrepancy",
               location="Center", observation="Amber sun", next="Choose the moon", startMs=3010, endMs=4200)
    take = dict(take="A", model="gpt-6.3-astra", durationMs=9825,
                clipSha256="a2af0c0243896ff5bee93550444ca451da598162ea89300bb99499958149bf95",
                proofSha256="80b569650211d19191436e0a69695cd78bcdc1339749cb2e27de70e827b739a0",
                capturedAt="2026-10-10T11:12:13.000Z", suggestions=[row])
    records = [take]
    page.route("**/demo/replays.json", lambda route: route.fulfill(json={"version": 1, "takes": records}))
    page.goto(DEMO)
    expect(page.locator("#archive")).to_be_hidden()
    page.click('[data-choice="change"]')
    expect(page.locator("#archive-title")).to_have_text("Saved Astra review")
    expect(page.locator("#archive-detail")).to_contain_text("2026-10-10")
    page.click("#citations summary")
    expect(page.locator("#citations")).to_contain_text("<b>Pointing</b>")
    expect(page.locator("#citations b")).to_have_count(0)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.click("#citations button")
    until(page, "document.querySelector('video').currentTime >= 3.01")
    until(page, "document.querySelector('video').paused && document.querySelector('video').currentTime < 5")
    page.click("#switch-list")
    expect(page.locator("#guide")).to_be_visible()
    expect(page.locator("#citations")).to_be_hidden()
    page.click("#switch-list")
    expect(page.locator("#citations")).to_be_visible()
    page.click('[data-take="B"]')
    page.click('[data-choice="match"]')
    expect(page.locator("#archive")).to_be_hidden()
    expect(page.locator("#guide")).to_be_visible()
    # A failed background proof check must always fall back to the guide,
    # including when the clip is already stale and a new take is selected.
    def block_hash(route):
        if route.request.resource_type == "fetch":
            route.abort()
        else:
            route.continue_()

    page.route("**/demo/revision.png", block_hash)
    for invalid in [dict(clipSha256="stale"), {}]:
        records[0] = dict(take, **invalid)
        page.goto(DEMO + "?blocked=" + str(len(invalid)) + "#take=A", wait_until="networkidle")
        page.click('[data-choice="change"]')
        expect(page.locator("#archive")).to_be_hidden()
        expect(page.locator("#guide")).to_be_visible()
    page.unroute("**/demo/revision.png", block_hash)
    # Deliberately disagree with the answer key. The heading must follow
    # the selected source and never substitute the scripted outcome.
    records[0] = dict(take, suggestions=[dict(row, status="Needs clarification")])
    page.goto(DEMO + "?changed#take=A", wait_until="networkidle")
    page.click('[data-choice="ask"]')
    expect(page.locator("#prompt")).to_have_text("Astra needs clarification.")
    expect(page.locator("#listen")).to_be_hidden()
    expect(page.locator("#explanation")).to_contain_text("You got it.")
    page.click("#switch-list")
    expect(page.locator("#explanation")).to_contain_text("You picked")
    page.click("#again")
    page.click('[data-choice="ask"]')
    expect(page.locator("#citations")).to_be_visible()
    invalid_records = [dict(clipSha256="stale"), dict(proofSha256="stale"),
                       dict(suggestions=[dict(row, endMs=9920)])]
    for i, invalid in enumerate(invalid_records):
        records[0] = dict(take, **invalid)
        page.goto(DEMO + f"?invalid={i}#take=A", wait_until="networkidle")
        page.click('[data-choice="change"]')
        expect(page.locator("#archive")).to_be_hidden()
        expect(page.locator("#guide")).to_be_visible()
    assert not errors, errors
    for method, url in requests:
        assert method == "GET" and url.startswith((DEMO, "blob:" + ORIGIN + "/")), (method, url)
    page.close()
    print("Passed saved citations, timestamp replay, changed media, stale take and no model calls")


def verify():
    with sync_playwright() as tool:
        proxy = {"server": os.environ["REVIEW_PROXY"]} if os.getenv("REVIEW_PROXY") else None
        if os.getenv("DEMO_BROWSER") == "webkit":
            browser = tool.webkit.launch(proxy=proxy)
        else:
            browser = tool.chromium.launch(proxy=proxy, executable_path=shutil.which("chromium"))
        request = tool.request.new_context(proxy=proxy)
        assert '/demo/' in request.get(ORIGIN).text()
        assert request.get(DEMO + "replays.json").json() == ARCHIVE
        assert len(ARCHIVE["takes"]) == 3 and set(TAKES) == set(CASES)
        for record in TAKES.values():
            assert record["model"] == "gpt-6.3-astra" and len(record["suggestions"]) == 3
        for path in ["demo/", "demo/index.html"]:
            response = request.get(ORIGIN + "/" + path)
            assert response.ok
            assert "microphone=()" in response.headers["permissions-policy"]
            assert "default-src 'none'" in response.headers["content-security-policy"]
        assert urlsplit(request.get(ORIGIN + "/demo").url).path == "/demo/"
        if os.getenv('STATIC_DEMO') == '1':
            for path in ('/review.html', '/v1/evidence', '/v1/agreements', '/v1/ai/generate'):
                assert request.get(ORIGIN + path).status == 404
        else:
            assert "no-store" in request.get(ORIGIN + "/review.html").headers["cache-control"]
        for size in [(1280, 835), (390, 844)]:
            review(browser, *size)
        for filename in ["review-A.mp4", "revision.png"]:
            missing(browser, filename)
        saved_review(browser)
        browser.close()


if __name__ == "__main__":
    verify()
