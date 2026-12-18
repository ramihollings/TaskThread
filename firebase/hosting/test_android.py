"""Exercise the public Android feature tour locally or on deployed Hosting."""
import os
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

origin = os.getenv("REVIEW_ORIGIN", "http://127.0.0.1:5000").rstrip("/")
engine = os.getenv("DEMO_BROWSER", "chromium")
screens = os.getenv("REVIEW_SCREENSHOTS")
proxy = {"server": os.environ["REVIEW_PROXY"]} if os.getenv("REVIEW_PROXY") else None

with sync_playwright() as tool:
    browser = (tool.webkit.launch(proxy=proxy) if engine == "webkit"
               else tool.chromium.launch(proxy=proxy, executable_path=shutil.which("chromium")))
    for width in (320, 390, 768, 1024, 1366):
        page = browser.new_page(viewport={"width": width, "height": 860})
        requests, errors = [], []
        page.on("request", lambda req: requests.append(req.url))
        page.on("pageerror", lambda error: errors.append(str(error)))
        response = page.goto(origin + "/android/", timeout=60000)
        assert response.ok and "connect-src 'none'" in response.headers["content-security-policy"]
        assert "microphone=()" in response.headers["permissions-policy"]
        page.evaluate("document.fonts.ready")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        assert page.evaluate("Array.from(document.images).every(img => img.naturalWidth > 0)")
        assert page.locator("article h3").all_text_contents() == ["Home", "Activity", "Projects", "Explore"]
        assert page.locator(".takes a").evaluate_all("links => links.map(a => a.hash)") == [
            "#take=A", "#take=B", "#take=C"]
        assert page.locator(".download .primary").get_attribute("href").endswith(
            "/50362676985/artifacts/17258066210")
        assert "ChatGPT & OpenAI" in page.locator("#privacy").inner_text()
        assert "Coming soon" in page.locator("#privacy").inner_text()
        assert "Pre-release" in page.locator("#install").inner_text()
        assert page.locator('a[href="mailto:editor@mr.technology"]').count() == 1
        assert all(url.startswith(origin + "/") for url in requests) and not errors
        if screens and width in (390, 1366):
            page.screenshot(path=str(Path(screens) / f"android-{engine}-{width}.png"))
        page.locator("summary").click()
        assert page.locator("details li").count() == 4
        assert page.locator("details li").last.is_visible()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width
        for link in page.locator("nav a").all():
            link.click()
            assert page.locator(link.get_attribute("href")).is_visible()
        print(engine, width, "OK")
        page.close()
    browser.close()
