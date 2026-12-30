"""Optional local smoke test. Install Playwright separately; no app dependencies."""
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


def check_keyboard(page):
    def button(name):
        return page.get_by_role("button", name=name, exact=True)

    source = page.get_by_role("textbox", name="Original text")
    result = page.get_by_role("textbox", name="Redacted text")
    status = page.get_by_role("status")
    actions = [button("Copy"), button("Download text"), button("Download JSON counts")]

    page.keyboard.press("Tab")  # Home link
    page.keyboard.press("Tab")
    expect(button("Load example")).to_be_focused()
    page.keyboard.press("Enter")
    controls = [
        source,
        page.get_by_label("Open local file"),
        page.get_by_role("checkbox", name="Include international phone-like numbers"),
        button("Clear"),
        button("Run preflight"),
    ]
    for control in controls:
        page.keyboard.press("Tab")
        expect(control).to_be_focused()
    page.keyboard.press("Space")
    expect(status).to_contain_text("5 replacement(s)")
    expect(result).not_to_have_value("")
    for action in actions:
        expect(action).to_be_enabled()

    for control in reversed(controls[:-1]):
        page.keyboard.press("Shift+Tab")
        expect(control).to_be_focused()
    page.keyboard.type("x")
    expect(status).to_contain_text("Input changed")
    expect(result).to_have_value("")
    for action in actions:
        expect(action).to_be_disabled()


def main():
    source = Path(__file__).resolve().parents[1].joinpath("index.html").as_uri()
    with sync_playwright() as playwright:
        launch = {}
        if os.environ.get("CHROMIUM_PATH"):
            launch["executable_path"] = os.environ["CHROMIUM_PATH"]
        if os.environ.get("CONTAINER_DISABLE_BROWSER_SANDBOX") == "1":
            # Only for isolated test containers, never for ordinary user browsing.
            launch["args"] = ["--no-sandbox", "--disable-dev-shm-usage"]
        browser = playwright.chromium.launch(**launch)
        for theme in ["light", "dark"]:
            for width in [320, 390, 768, 1440]:
                with browser.new_context(
                    viewport={"width": width, "height": 900},
                    color_scheme=theme,
                    accept_downloads=True,
                ) as context:
                    page = context.new_page()
                    seen, errors = [], []
                    page.on("request", lambda req: seen.append(req.url))
                    page.on("pageerror", lambda err: errors.append(str(err)))
                    page.goto(source)
                    check_keyboard(page)
                    page.locator("#example").click()
                    page.locator("#redact").click()
                    assert "[REDACTED:email]" in page.locator("#result").input_value()
                    assert page.locator("#total").inner_text() == "5 replacements"
                    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                    with page.expect_download() as download:
                        page.locator("#report").click()
                    assert download.value.suggested_filename == "redaction-counts.json"
                    page.locator("#source").fill("<img src=x onerror=alert(1)> example@example.test")
                    assert page.locator("#download").is_disabled()
                    page.locator("#redact").click()
                    assert page.locator("#result").input_value() == "<img src=x onerror=alert(1)> [REDACTED:email]"
                    page.locator("#clear").click()
                    assert page.locator("#result").input_value() == ""
                    assert page.locator("#copy").is_disabled()
                    page.locator("#file").set_input_files(
                        {"name": "fake.txt", "mimeType": "text/plain", "buffer": b"email=user@example.test"}
                    )
                    page.get_by_text("Local file loaded. Run preflight.").wait_for()
                    page.locator("#redact").click()
                    assert page.locator("#result").input_value() == "email=[REDACTED:email]"
                    assert all(url.startswith("file:") for url in seen), seen
                    assert not errors, errors
                    print("PASS", theme, width)
        browser.close()


if __name__ == "__main__":
    main()
