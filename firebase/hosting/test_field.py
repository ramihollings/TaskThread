"""Exercise both field decisions and check that demo edits never leave the tab."""
import os
from pathlib import Path
import shutil

from playwright.sync_api import expect, sync_playwright

origin = os.getenv("REVIEW_ORIGIN", "http://127.0.0.1:5000").rstrip("/")
engine = os.getenv("DEMO_BROWSER", "chromium")
proxy = {"server": os.environ["REVIEW_PROXY"]} if os.getenv("REVIEW_PROXY") else None
screens = os.getenv("REVIEW_SCREENSHOTS")
with sync_playwright() as tool:
    browser = (tool.webkit.launch(proxy=proxy) if engine == "webkit"
               else tool.chromium.launch(proxy=proxy, executable_path=shutil.which("chromium")))
    for width in (320, 390, 768, 1024, 1366):
        page = browser.new_page(viewport={"width": width, "height": 880}, reduced_motion="reduce")
        page.add_init_script("Object.defineProperty(navigator, 'doNotTrack', {value: '1'})")
        errors, requests = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("request", lambda req: requests.append((req.method, req.url)))
        page.goto(origin + "/demo/", timeout=60000)
        assert page.locator('.companion').bounding_box()['width'] >= 72
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.locator(".demo-link").click()
        expect(page.locator("#quoted")).to_have_text("$660")
        expect(page.locator("#billed")).to_have_text("$810")
        expect(page.locator("#finding-box")).to_be_hidden()
        assert page.locator(".fence span").count() == 10
        assert page.locator(".fence .extra").count() == 2
        page.click("#compare")
        expect(page.locator("#verdict")).to_have_text("$150 needs approval")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        if screens and width in (390, 1366):
            page.screenshot(path=str(Path(screens) / f"field-{engine}-{width}.png"), full_page=True)
        page.fill("#draft-text", "Private question")
        page.click("#amend")
        expect(page.locator("#change")).to_be_visible()
        expect(page.locator("#verdict")).to_have_text("Matches revised order")
        assert "ten panels" in page.input_value("#draft-text")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.fill("#draft-text", "Private follow-up")
        page.click("#amend")
        expect(page.locator("#change")).to_be_hidden()
        expect(page.locator("#draft-text")).to_have_value("Private question")
        page.click("#amend")
        expect(page.locator("#draft-text")).to_have_value("Private follow-up")
        page.click("#reset")
        page.click("#compare")
        assert "Private" not in page.input_value("#draft-text")
        assert page.evaluate("!localStorage.length && !sessionStorage.length")
        assert not errors, errors
        assert all(method == "GET" and url.startswith((origin + "/demo/", "blob:" + origin + "/")) and "Private" not in url
                   for method, url in requests), requests
        print(engine, width, "field review OK")
        page.close()
    page = browser.new_page()
    page.add_init_script("Object.defineProperty(navigator, 'doNotTrack', {value: '1'})")
    page.route("**/fence.json", lambda route: route.fulfill(json={"quantity": -5}))
    page.goto(origin + "/demo/field/")
    expect(page.locator("#loading")).to_contain_text("couldn’t load")
    expect(page.locator("#job")).to_be_hidden()
    browser.close()
