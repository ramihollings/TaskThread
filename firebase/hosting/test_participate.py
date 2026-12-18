"""Check feedback, shared verdicts, opt-out and private edits without counting test runs."""
import os
import shutil
from urllib.parse import parse_qs, urlsplit

from playwright.sync_api import expect, sync_playwright

origin = os.getenv("REVIEW_ORIGIN", "http://127.0.0.1:5000").rstrip("/")
engine = os.getenv("DEMO_BROWSER", "chromium")
proxy = {"server": os.environ["REVIEW_PROXY"]} if os.getenv("REVIEW_PROXY") else None


def setup(browser, width, signal=None):
    page = browser.new_page(viewport={"width": width, "height": 780}, reduced_motion="reduce")
    page.set_default_timeout(12000)
    if signal:
        page.add_init_script(f"Object.defineProperty(navigator, '{signal[0]}', {{value: {signal[1]}}})")
    if not os.getenv("STATIC_DEMO"):
        # The regular Hosting emulator lacks the Cloudflare-only package marker.
        def enable(route):
            response = route.fetch()
            markup = response.text().replace('</head>', '<meta name="sample-counter"></head>')
            route.fulfill(response=response, body=markup)
        for entry in ("/demo/", "/demo/field/"):
            page.route(origin + entry, enable)
    posts, errors = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def record(route):
        req = route.request
        posts.append((req.method, req.url, req.post_data, req.all_headers()))
        # A failed count must never block the review.
        route.abort() if req.url.endswith("/A") else route.fulfill(status=204)

    page.route("**/demo/complete/**", record)
    return page, posts, errors


def check_feedback(page):
    page.locator('#review-actions').get_by_text('Give feedback', exact=True).click()
    send = page.locator(".send-feedback")
    assert send.get_attribute("href") is None
    text = "I would ask first &bcc=test@example.invalid\nMore? #1"
    page.fill("#feedback-note", text)
    mail = urlsplit(send.get_attribute("href"))
    assert mail.scheme == "mailto" and mail.path == "editor@mr.technology"
    fields = parse_qs(mail.query)
    assert set(fields) == {"subject", "body"} and fields["body"] == [text]
    assert "Private" not in fields["subject"][0] or fields["subject"][0].endswith("Private checklist")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.keyboard.press("Escape")
    expect(page.locator("#feedback-note")).to_have_value("")


def check_link(page, path):
    page.locator('#review-actions').get_by_text('Share result', exact=True).click()
    expect(page.locator("#challenge-url")).to_have_value(origin + path)
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.keyboard.press("Escape")


with sync_playwright() as tool:
    browser = (tool.webkit.launch(proxy=proxy) if engine == "webkit" else
               tool.chromium.launch(proxy=proxy, executable_path=shutil.which("chromium")))
    page, posts, errors = setup(browser, 390)
    # Exercise native share and clipboard fallbacks without accessing real system services.
    page.add_init_script("""
        Object.defineProperty(navigator, 'share', {
            value: async data => { window.lastShare = data; }
        });
        Object.defineProperty(navigator, 'clipboard', {
            value: {writeText: async text => { window.lastCopy = text; }}
        });
    """)
    page.context.add_cookies([{"url": origin, "name": "test", "value": "private"}])
    page.goto(origin + "/demo/#take=C&pick=1")
    expect(page.locator("#count-toggle")).to_have_attribute("aria-checked", "true")
    expect(page.locator(".get-app")).to_have_attribute("href", "/android/#install")
    expect(page.locator(".get-thread a").last).to_have_attribute(
        "href", "https://github.com/ramihollings/TaskThread/blob/main/ROADMAP.md")
    expect(page.locator(".intro-copy")).to_contain_text("how you compare")
    expect(page.locator("#comparison")).to_be_hidden()
    assert not posts
    page.click("[data-choice=ask]")
    expect(page.locator("#comparison")).to_contain_text("They chose “Looks right”. You chose “Ask first”")
    expect(page.locator("#citations")).to_contain_text("Unclear")
    expect(page.locator("#aside-intent")).to_contain_text("Suggested")
    page.click("#confirm-aside")
    expect(page.locator("#aside-intent")).to_contain_text("Requested")
    page.click("#confirm-aside")
    expect(page.locator("#aside-intent")).to_contain_text("Suggested")
    page.click("#draft")
    page.fill("#note", "Private draft")
    page.click("#save")
    check_feedback(page)
    check_link(page, "/demo/#take=C&pick=3")
    page.locator("#review-actions").get_by_text("Share result", exact=True).click()
    page.click(".native-share")
    share = page.evaluate("window.lastShare")
    assert share["url"] == origin + "/demo/#take=C&pick=3"
    assert "Private" not in str(share) and "bcc=" not in str(share)
    page.click(".copy-action")
    assert page.evaluate("window.lastCopy") == share["url"]
    page.keyboard.press("Escape")
    page.click("#again")
    page.click("[data-choice=ask]")
    page.click("[data-take=A]")
    page.click("[data-choice=change]")
    expect(page.locator("#comparison")).to_be_hidden()
    check_link(page, "/demo/#take=A&pick=2")
    page.click("#count-toggle")
    page.click("[data-take=B]")
    page.click("[data-choice=match]")
    check_link(page, "/demo/#take=B&pick=1")
    page.goto(origin + "/demo/field/#case=signed")
    expect(page.locator("#comparison")).to_be_hidden()
    page.click("#compare")
    expect(page.locator("#comparison")).to_contain_text("Add it below")
    page.fill("#draft-text", "Private photo 22")
    check_link(page, "/demo/field/#case=quoted")
    page.click("#amend")
    expect(page.locator("#comparison")).to_contain_text("both found")
    check_link(page, "/demo/field/#case=signed")
    check_feedback(page)
    assert [row[1] for row in posts] == [origin + "/demo/complete/" + s for s in ("C", "A", "fence")], posts
    for method, url, body, headers in posts:
        assert method == "POST" and not body and not {"cookie", "referer"}.intersection(headers)
        assert headers.get("origin") == origin, headers
    assert not errors, errors
    page.close()
    # Never reflect extra URL parameters or an out-of-range prediction.
    page, posts, errors = setup(browser, 320)
    page.goto(origin + "/demo/?draft=Private#take=C&pick=9")
    page.click("[data-choice=match]")
    expect(page.locator("#comparison")).to_be_hidden()
    check_link(page, "/demo/#take=A&pick=1")
    assert not errors, errors
    page.close()

    for signal in [("globalPrivacyControl", "true"), ("doNotTrack", "'1'")]:
        page, posts, errors = setup(browser, 320, signal)
        page.goto(origin + "/demo/field/")
        expect(page.locator("#count-toggle")).to_be_disabled()
        page.click("#compare")
        check_feedback(page)
        assert not posts and not errors, (posts, errors)
        page.close()

    page, posts, errors = setup(browser, 320)
    requests = []
    page.on("request", lambda req: requests.append((req.url, req.method)))
    page.goto(origin + "/#new")
    page.fill("#brief", "Maybe make that button a bit bigger")
    page.fill("#delivery", "Private screenshot for the client")
    page.click("#check")
    page.click("#check")
    expect(page.locator(".row .intent")).to_have_text("Suggested")
    page.click(".row button:nth-child(2)")
    assert "Could you confirm" in page.input_value("#reply")
    assert "Please revise" not in page.input_value("#reply")
    check_feedback(page)
    expect(page.locator('#review-actions').get_by_text('Share result', exact=True)).to_have_count(0)
    # Leaving the tab would discard the private work.
    expect(page.locator('.get-thread a[target="_blank"][rel~="noopener"]')).to_have_count(2)
    assert all(url.startswith((origin + "/", "blob:" + origin + "/")) and method == "GET" and "Private" not in url
               for url, method in requests), requests
    assert not page.evaluate("localStorage.length || sessionStorage.length")
    assert not posts and not errors, (posts, errors)
    browser.close()
    print(engine, "challenge, feedback, content boundaries and count controls passed")
