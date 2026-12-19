from playwright.sync_api import sync_playwright
from pathlib import Path
from PIL import Image
import sys

Path(".work").mkdir(exist_ok=True)
captions = {
    "home": "A driver approaches a bend near Pune. How much difference could rain make?",
    "dashboard": "A single speed sign cannot describe every bend. This demo uses mapped roads and simulated conditions.",
    "second": "Switch corridors to inspect a second route. Each coloured section covers about 100 metres.",
    "detail": "P1-013 has an estimated 84 m radius. The prototype gives 58 km/h dry and 43 km/h wet.",
    "shap": "Six factors determine the engineering score. The three strongest model contributions appear separately.",
    "ml": "XGBoost classified 73.4% of synthetic test cases correctly. Real crash prediction remains untested.",
    "driver": "The simulator starts 240 m before the same bend at 75 km/h. Watch the warning distance.",
    "warning": "The warning escalates as the simulated vehicle approaches without slowing.",
    "dry": "Back in the authority view, compare the dry day scores with a wet night.",
    "wet": "Changing conditions can move segments across the priority thresholds.",
    "ranking": "Engineers can inspect the highest scores and decide where a field survey is needed.",
    "reports": "Export a shortlist for site visits. Check geometry, friction, signs and sight distance on the ground.",
    "about": "Next step: validate a 50 to 100 km corridor with engineers before any real driving use.",
}
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", args=["--enable-unsafe-swiftshader"])
    ctx = browser.new_context(
        viewport=dict(width=1440, height=900),
        **(
            dict(
                record_video_dir=".work", record_video_size=dict(width=1440, height=900)
            )
            if "record" in sys.argv
            else {}
        ),
    )
    page = ctx.new_page()
    page.on("pageerror", lambda err: print(err, flush=True))
    page.set_default_timeout(12000)

    def shot(name, delay=1500):
        page.wait_for_timeout(delay)
        page.screenshot(path=".work/" + name + ".png")
        Image.open(".work/" + name + ".png").resize((576, 360)).save(
            ".work/" + name + "-sm.png"
        )
        if page.video:
            page.evaluate(
                """text=>{let d=document.createElement('aside');d.id='caption';d.style.cssText='position:fixed;bottom:0;left:0;right:0;text-align:center;background:#071426;color:#fff;padding:16px;font:22px Segoe UI;border-top:2px solid orange;z-index:9999';d.textContent=text;document.body.appendChild(d)}""",
                captions[name],
            )
            page.wait_for_timeout(
                6500 if name in ("home", "dashboard", "reports", "about") else 3800
            )
            page.evaluate("document.querySelector('#caption').remove()")

    def click(name):
        page.get_by_role("button", name=name, exact=True).first.click()

    page.goto("http://127.0.0.1:8000")
    page.wait_for_selector(".hero")
    shot("home", 3000)
    click("Authority")
    shot("dashboard")
    page.get_by_label("Corridor").select_option(index=1)
    shot("second")
    page.get_by_label("Corridor").select_option(index=0)
    page.locator(".list button").first.click()
    shot("detail")
    page.mouse.wheel(0, 570)
    shot("shap")
    click("Intelligence")
    shot("ml")
    page.locator(".details .gold").click()
    shot("driver")
    click("Start approach")
    shot("warning", 8500)
    assert "Critical" in page.locator(".driver").inner_text()
    click("Authority")
    click("Fit route")
    page.get_by_label("Weather").select_option("Dry day")
    shot("dry")
    page.get_by_label("Weather").select_option("Wet night")
    shot("wet")
    page.mouse.wheel(0, 600)
    shot("ranking")
    click("Reports")
    shot("reports")
    click("About")
    shot("about")
    if page.video:
        print(page.video.path(), flush=True)
    ctx.close()
    browser.close()
