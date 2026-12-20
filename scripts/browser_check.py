"""Run against a local production build with Playwright and Chrome."""

from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader"])
    page = browser.new_page(viewport={"width": 1360, "height": 860})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:8000")
    page.wait_for_selector(".hero .marker")
    page.get_by_role("button", name="Experience the Platform").first.click()
    # Module pages work on a planned route (needs Nominatim and OSRM online).
    for field, place in [("#pl-From", "Lonavala"), ("#pl-To", "Khandala")]:
        page.locator(field).fill(place)
        page.wait_for_selector(".suggest button", timeout=20000)
        page.locator(".suggest button").first.click()
    page.get_by_role("button", name="Plan route").click()
    page.wait_for_selector(".details", timeout=40000)
    top = page.locator(".list button").first
    first = top.locator("span").first.inner_text().split(". ")[1]
    top.click()
    assert first in page.locator(".details").inner_text()
    page.locator(".details .gold").click()
    page.get_by_text("Start approach").click()
    page.wait_for_function(
        "document.querySelector('.driver h1').textContent.includes('Caution')",
        timeout=15000,
    )
    page.wait_for_function(
        "document.querySelector('.driver h1').textContent.includes('Critical')",
        timeout=15000,
    )
    page.set_viewport_size(dict(width=390, height=844))
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.get_by_role("button", name="Menu").click()
    page.get_by_role("button", name="Reports", exact=True).click()
    for a in page.locator(".download").all():
        with page.expect_download() as dl:
            a.click()
        assert dl.value.failure() is None
    assert not errors, errors
    print("Browser checks passed")
    browser.close()
