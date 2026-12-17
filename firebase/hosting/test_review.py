"""Run with Python Playwright against the local Hosting emulator or a deployed site."""
import os
import shutil
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ORIGIN = os.getenv("REVIEW_ORIGIN", "http://127.0.0.1:5000").rstrip("/")
PHOTO = Path(__file__).parent / "public/demo/revision.png"


def until(page, expression):
    # Poll in Python so we can leave the page's no-eval policy in place.
    for _ in range(100):
        if page.evaluate(expression):
            return
        page.wait_for_timeout(60)
    raise AssertionError(expression)


def fits(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.evaluate("!localStorage.length && !sessionStorage.length")


def sample(page):
    page.goto(ORIGIN + "/")
    expect(page.locator("#check")).to_be_in_viewport()
    page.click("#about")
    expect(page.locator("#help")).to_be_visible()
    page.keyboard.press("Escape")
    fits(page)
    page.focus("#check")
    page.keyboard.press("Enter")
    expect(page.locator("#report")).to_have_text("USD 450 higher.")
    expect(page.locator("#source .total dd")).to_have_text("USD 4,950")
    assert page.eval_on_selector("#source", "e => e.scrollHeight <= e.clientHeight + 1")
    expect(page.locator(".row")).to_have_count(4)
    expect(page.locator(".warn")).to_have_count(1)
    expect(page.locator("#progress")).to_have_text("0 of 4 reviewed")
    expect(page.locator("#outcome")).to_be_hidden()
    fits(page)
    page.click(".warn button:nth-child(2)")
    for button in page.locator(".row:not(.warn) button:first-child").all():
        button.click()
    expect(page.locator("#report")).to_have_text("1 item needs follow-up.")
    assert "corrected invoice" in page.input_value("#reply")
    page.click("#prices")
    assert "4,950" not in page.input_value("#reply")
    page.click("#prices")
    assert "4,950" in page.input_value("#reply")
    page.fill("#reply", "Private revision")
    page.click("#prices")
    page.click("#keep")
    expect(page.locator("#reply")).to_have_value("Private revision")
    expect(page.locator("#decisions")).to_be_hidden()
    page.click("#details")
    page.click(".warn button:first-child")
    page.click("#keep")
    expect(page.locator("#reply")).to_have_value("Private revision")
    page.click("#edit-inputs")
    page.click("#check")
    expect(page.locator("#reply")).to_have_value("Private revision")
    page.click("#recheck")
    expect(page.locator("#delivery")).to_have_value("")
    page.fill("#delivery", "Decaf labels 500 copies. Matte finish. January 15, 2027. USD 4,500.")
    page.click("#check")
    page.click("#check")
    expect(page.locator(".warn")).to_have_count(0)
    expect(page.locator("#progress")).to_have_text("0 of 4 reviewed")
    for button in page.locator(".choices button:first-child").all():
        button.click()
    assert "everything I reviewed looks right" in page.input_value("#reply")
    page.click("#trail summary")
    expect(page.locator("#trail")).to_contain_text("Private revision")
    with page.expect_download() as event:
        page.click("#download")
    output = event.value.path().read_text()
    assert "Review 1" in output and "Review 2" in output and "Private revision" in output
    fits(page)
    page.click("#reset")
    page.keyboard.press("Escape")
    expect(page.locator("#outcome")).to_be_visible()
    page.click("#reset")
    page.click("#clear")
    expect(page.locator("#brief")).to_have_value("")
    expect(page.locator("#reply")).to_have_value("")
    expect(page.locator("#trail")).to_be_empty()
    expect(page.locator("#source")).to_be_empty()


def custom(page):
    page.goto(ORIGIN + "/#new")
    page.click("#check")
    expect(page.locator("#notice")).to_contain_text("original brief")
    page.fill("#brief", "Pay $50. Ship by January 7. Print 15 copies.")
    page.click("#check")
    expect(page.locator("#notice")).to_contain_text("delivery note")
    note = 'Private note <img src="/leak">. $55. January 10. 10 copies.'
    page.fill("#delivery", note)
    page.click("#check")
    expect(page.locator("#question")).to_contain_text("year")
    expect(page.locator("#question")).to_contain_text("currency")
    assert len(page.input_value("#items").splitlines()) == 3
    page.click("#check")
    expect(page.locator(".warn")).to_have_count(3)
    expect(page.locator("#source img")).to_have_count(0)
    expect(page.locator("#source")).to_have_text(note)
    page.locator(".row").nth(0).get_by_text("Matches", exact=True).click()
    page.locator(".row").nth(1).get_by_text("Needs a fix").click()
    page.locator(".row").nth(2).get_by_text("Ask first").click()
    reply = page.input_value("#reply")
    assert "January 7" in reply and "15 copies" in reply
    assert "$50" not in reply and "Private" not in reply and "10 copies" not in reply
    page.click("#edit-inputs")
    page.fill("#delivery", "USD 50")
    page.click("#check")
    page.click("#clear")
    expect(page.locator("#progress")).to_have_text("0 of 3 reviewed")
    fits(page)


def files(page):
    page.reload()
    page.goto(ORIGIN + "/#new")
    upload = page.locator("#brief-file")
    upload.set_input_files({"name": "large.txt", "mimeType": "text/plain", "buffer": b"a"*16385})
    expect(page.locator("#notice")).to_contain_text("16 KB")
    upload.set_input_files({"name": "sample.md", "mimeType": "text/markdown", "buffer": b"Use the moon"})
    expect(page.locator("#brief")).to_have_value("Use the moon")
    upload.set_input_files({"name": "sample.txt", "mimeType": "text/plain", "buffer": b"Ignore"})
    page.click("#keep")
    expect(page.locator("#brief")).to_have_value("Use the moon")
    photo = page.locator("#delivery-file")
    photo.set_input_files({"name": "broken.png", "mimeType": "image/png", "buffer": b"oops"})
    expect(page.locator("#notice")).to_contain_text("readable")
    photo.set_input_files(PHOTO)
    expect(page.locator("#photo")).to_be_visible()
    page.click("#remove")
    expect(page.locator("#photo")).to_be_hidden()
    photo.set_input_files(PHOTO)
    page.click("#check")
    page.click("#check")
    expect(page.locator("#proof-photo img")).to_be_visible()
    expect(page.locator("#rows")).to_contain_text("Inspect the attached photo")
    page.click(".row button:nth-child(3)")
    with page.expect_download() as event:
        page.click("#download")
    text = event.value.path().read_text()
    assert "File omitted" in text and "blob:" not in text
    page.reload()
    expect(page.locator("#brief")).to_have_value("")
    expect(page.locator("#photo")).to_be_hidden()
    fits(page)


def clips(page):
    page.reload()
    page.goto(ORIGIN + "/#new")
    upload = page.locator("#clip-file")
    upload.set_input_files({"name": "bad.mp4", "mimeType": "video/mp4", "buffer": b"bad"})
    expect(page.locator("#notice")).to_contain_text("MP4 or WebM")
    upload.set_input_files(PHOTO.with_name("review-A.mp4"))
    expect(page.locator("#mark")).to_be_enabled()
    page.eval_on_selector("#player", "video => video.currentTime = 4.5")
    page.click("#mark")
    expect(page.locator("#brief")).to_have_value("[0:04] ")
    page.fill("#delivery", "We used the sun.")
    page.click("#check")
    page.click("#check")
    expect(page.locator("#notice")).to_contain_text("timestamp")
    page.fill("#items", "[0:04] Use the moon.")
    page.click("#check")
    expect(page.locator(".cue")).to_have_text("Replay 0:04")
    until(page, "document.getElementById('replay').readyState > 0")
    page.click(".cue")
    until(page, "document.getElementById('replay').currentTime >= 4")
    page.click(".choices button:nth-child(2)")
    assert "Use the moon" in page.input_value("#reply") and "0:04" not in page.input_value("#reply")
    with page.expect_download() as event:
        page.click("#download")
    text = event.value.path().read_text()
    assert "[0:04]" in text and "File omitted" in text and "blob:" not in text
    page.click("#reset")
    page.click("#clear")
    assert page.eval_on_selector_all("video", "nodes => nodes.every(e => !e.src && e.paused)")
    fits(page)


def practice(page):
    for name, request in (("A", "teal moon"), ("B", "amber sun"), ("C", "Confirm which symbol")):
        page.goto(ORIGIN + "/demo/check#clip=" + name)
        page.reload()
        expect(page.locator("#mark")).to_be_enabled()
        page.click("#check")
        page.click("#check")
        expect(page.locator(".cue")).to_have_count(3)
        expect(page.locator(".row").first).to_contain_text(request)
        expect(page.locator("#proof-photo img")).to_be_visible()
        until(page, "document.getElementById('replay').readyState > 0")
        page.locator(".cue").first.click()
        until(page, """() => {
          const v = document.querySelector('#replay');
          return !v.seeking && v.readyState >= 2 && v.currentTime >= 4 && v.currentTime < 5.8;
        }""")
        until(page, "document.querySelector('#replay track').track.cues?.length === 3")
        fits(page)


def prices(page):
    page.goto(ORIGIN + "/#new")
    page.fill("#brief", "Price USD 512")
    page.fill("#delivery", "Private contact. Invoice USD 692")
    page.click("#check")
    page.click("#check")
    page.click(".choices button:nth-child(2)")
    expect(page.locator("#prices")).not_to_be_checked()
    assert "692" not in page.input_value("#reply")
    page.click("#prices")
    reply = page.input_value("#reply")
    assert "692" in reply and "512" in reply and "Private" not in reply
    page.reload()
    for total, delivered, expected in [
        ("EUR 526.01", "EUR 525.10", "EUR 0.91 lower."),
        ("USD 500", "CAD 600", "Check the price."),
        ("USD 500", "USD 520 and USD 60", "Check the price."),
        ("$500", "$520", "Check the price."),
        ("USD 50,12", "USD 500", "Check the price."),
    ]:
        page.goto(ORIGIN + "/#new")
        page.fill("#brief", "Pay " + total)
        page.fill("#delivery", delivered)
        page.click("#check")
        page.click("#check")
        expect(page.locator("#report")).to_have_text(expected)
        page.reload()


def verify():
    with sync_playwright() as tool:
        proxy = {"server": os.environ["REVIEW_PROXY"]} if os.getenv("REVIEW_PROXY") else None
        if os.getenv("DEMO_BROWSER") == "webkit":
            browser = tool.webkit.launch(proxy=proxy)
        else:
            browser = tool.chromium.launch(proxy=proxy, executable_path=shutil.which("chromium"))
        client = tool.request.new_context(proxy=proxy)
        for path in ("/", "/index.html"):
            response = client.get(ORIGIN + path)
            assert response.ok
            assert "connect-src 'none'" in response.headers["content-security-policy"]
            assert "microphone=()" in response.headers["permissions-policy"]
        for width, height in [(1280, 800), (768, 1024), (390, 844), (320, 640)]:
            page = browser.new_page(viewport={"width": width, "height": height}, reduced_motion="reduce")
            page.set_default_timeout(8000)
            errors, requests = [], []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("request", lambda req: requests.append((req.method, req.url)))
            sample(page)
            custom(page)
            files(page)
            if width == 1280:
                prices(page)
            clips(page)
            if width == 1280:
                practice(page)
            assert not errors, errors
            for method, url in requests:
                assert method == "GET" and url.startswith((ORIGIN + "/", "blob:" + ORIGIN + "/")), url
                assert not urlsplit(url).query and "Private" not in url and "/leak" not in url
            page.close()
            print("Passed private browser review at", width, "×", height)
        browser.close()


if __name__ == "__main__":
    verify()
