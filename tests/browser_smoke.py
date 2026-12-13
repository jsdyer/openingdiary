"""Check real UI behaviour and use controlled data for the external archive service."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
FILE = """[Event "Example"]
[White "Player"]
[Black "<unsafe>"]
[Result "1-0"]
[Date "2025.02.03"]

1. e4 c5 2. Nf3 d6 1-0"""
BASE = 'https://api.chess.com/pub/player/player/games/'

class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def main():
    shots = ROOT / "browser-checks"
    shots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "openingdiary")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=os.getenv('CHROME_BIN'))
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                errors, calls = [], []
                page.on("pageerror", lambda error: errors.append(str(error)))
                def api(route):
                    url=route.request.url
                    calls.append(url)
                    if url.endswith('/archives'):
                        payload={'archives':[BASE+'2025/01',BASE+'2025/02']}
                    else:
                        payload={'games':[{'pgn':FILE,'rules':'chess','time_class':'blitz',
                                           'end_time':1735689700 if url.endswith('01') else 1738368100}]}
                    route.fulfill(json=payload,headers={'Access-Control-Allow-Origin':'*'})
                page.route('https://api.chess.com/**', api)
                page.goto(f"http://127.0.0.1:{server.server_port}/openingdiary/")
                page.wait_for_selector('#rows button')
                assert page.locator('#board div').count()==64
                page.screenshot(path=str(shots/'desktop.png'),full_page=True)
                page.locator('#rows button').filter(has_text='Sicilian Defense').first.click()
                assert page.locator('#games').get_attribute('aria-pressed')=='true'
                assert '50%' in page.inner_text('#summary')
                page.click('#start')
                assert page.inner_text('#move')=='Start'
                page.click('#forward')
                assert 'e4' in page.inner_text('#move')
                page.click('#flip')
                page.set_viewport_size({"width": 360, "height": 820})
                page.click('#reset')
                page.click('#habits')
                page.locator('#rows button').filter(has_text='White').first.click()
                assert page.input_value('#side')=='White'
                page.screenshot(path=str(shots/'mobile.png'),full_page=True)
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.set_input_files('#file',{'name':'demo.pgn','mimeType':'text/plain','buffer':FILE.encode()})
                page.wait_for_selector('#person')
                assert '<unsafe>' in page.inner_text('#game-meta') and not page.locator('unsafe').count()
                assert not calls
                page.fill('#player','Player')
                page.click('#load')
                page.wait_for_selector('#apply:enabled')
                assert calls==[BASE+'archives',BASE+'2025/02']
                page.click('#all')
                page.click('#apply')
                page.wait_for_selector('#apply:enabled')
                assert calls[-1]==BASE+'2025/01' and len(calls)==3
                assert page.locator('#summary b').first.inner_text()=='2'
                page.fill('#search','unmatched')
                assert 'No matching games' in page.inner_text('#hint')
                page.click('#clear')
                assert not page.is_visible('#diary')
                assert not page.input_value('#player')
                assert not errors,errors
                browser.close()
            print('Passed diary, mobile, safe local PGN, replay and archive selection')
        finally:
            server.shutdown()


if __name__ == '__main__':
    main()
