"""Exercise browser inference with a replay and a virtual camera, never a physical device."""
from playwright.sync_api import sync_playwright
from pathlib import Path
Path('.work').mkdir(exist_ok=True)
with sync_playwright() as p:
    browser=p.chromium.launch(channel="chrome",args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream'])
    page=browser.new_page(viewport=dict(width=1400,height=880))
    page.on('pageerror',lambda e:print(str(e),flush=True))
    page.on('console',lambda e:print(e.text[:220],flush=True) if e.type=='error' else None)
    page.goto('http://127.0.0.1:8000/camera')
    page.get_by_text('Play dashcam demo').click()
    try:
        page.locator('.warn').wait_for(timeout=28000)
        print(page.locator('aside').inner_text(),flush=True)
        page.screenshot(path='.work/detection.png')
        page.get_by_text('Stop',exact=True).click()
        page.get_by_text('Start camera').click()
        page.get_by_text('Analysing',exact=False).first.wait_for(timeout=15000)
        track=page.locator('video').evaluate_handle('v=>v.srcObject.getVideoTracks()[0]')
        assert track.evaluate('t=>t.readyState')=='live'
        page.get_by_text('Stop',exact=True).click()
        page.get_by_text('Analysis off').wait_for()
        assert track.evaluate('t=>t.readyState')=='ended'
        print('Virtual camera started and released')
    finally:
        print(page.locator('.camera').inner_text()[:400])
        browser.close()
