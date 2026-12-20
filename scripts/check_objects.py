"""Run with a Y4M virtual webcam fixture cycling through a cup, cat and person."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import sys,time
fixture=Path(sys.argv[1]).resolve(strict=True)
with sync_playwright() as p:
    browser=p.chromium.launch(channel="chrome",args=[
        '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
        '--use-file-for-fake-video-capture='+str(fixture)])
    page=browser.new_page()
    page.on('pageerror',lambda err: print(err,flush=True))
    page.goto('http://127.0.0.1:8000/camera')
    page.get_by_text("Start camera",exact=True).click()
    for model in ['road','detail']:
        page.get_by_label("Detection model").select_option(model)
        page.get_by_text('Analysing',exact=False).first.wait_for(timeout=25000)
        seen=set()
        until=time.monotonic()+15
        while time.monotonic()<until:
            for line in page.locator('.detect span').all_inner_texts():
                name=line.rsplit(' ',1)[0]
                if name not in seen:
                    print(model,line,flush=True)
                    seen.add(name)
            if {'cat','cup','person'}<=seen:
                break
            page.wait_for_timeout(160)
        print(page.locator('.camera aside p').first.inner_text(),flush=True)
        assert {'cat','cup','person'}<=seen,seen
        page.get_by_label('Object categories').select_option('road')
        assert not page.locator('.detect span').filter(has_text='cup').count()
        page.get_by_label('Object categories').select_option('all')
    page.get_by_text("Stop",exact=True).click()
    browser.close()
