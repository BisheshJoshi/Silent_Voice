# End-to-end check: teach two phrases through the real page, then mouth them.  python3 tests/browser.py <out dir>
import sys, time, subprocess, pathlib
from playwright.sync_api import sync_playwright
root = pathlib.Path(__file__).parent.parent; out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp'); out.mkdir(exist_ok=True)
srv = subprocess.Popen([sys.executable, '-m', 'http.server', '8123', '-d', str(root / 'site')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1)
A, B, C = ('Can I have some water?', 'a i u o t a'), ('See you tomorrow', 'i u m o a o'), ('untaught', 'u a u a m e')
try:
  with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    pg = b.new_page(viewport={'width': 390, 'height': 844}, device_scale_factor=2); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
    pg.add_init_script(path=str(root / 'tests/fakecam.js')); pg.goto('http://localhost:8123'); time.sleep(1.2); pg.screenshot(path=out / '1-start.png')
    pg.click('#go'); pg.wait_for_function("!['Loading the face tracker','Starting the camera'].includes(document.getElementById('status').textContent)", timeout=90000); time.sleep(4)
    print('status:', pg.inner_text('#status')); pg.screenshot(path=out / '2-live.png')
    def mime(s): pg.evaluate('s=>mime(s)', s); pg.wait_for_function('!busy', timeout=30000); time.sleep(.7)
    for text, v in (A, B):
      pg.click('#add'); pg.fill('#text', text); pg.screenshot(path=out / '3-add.png'); pg.click('#addForm .solid'); time.sleep(1.5)
      for i in range(9):
        if not pg.is_visible('#teach'): break
        mime(v); 
        if i == 2: pg.screenshot(path=out / '4-teach.png')
      print('taught', text, 'teach open:', pg.is_visible('#teach')); 
      if pg.is_visible('#teach'): pg.click('#done')
    pg.wait_for_function("/self-test/.test(document.getElementById('score').textContent)", timeout=60000); print(pg.inner_text('#score'))
    for text, v in (A, B, A, B, B, A, C, C):
      n = pg.evaluate('spoken.length'); mime(v); time.sleep(.5); print(f'{text!r:28} spoke={pg.evaluate("n=>spoken.slice(n)", n)} line={pg.inner_text("#line")!r}')
      if text == A[0]: pg.screenshot(path=out / '5-spoke.png')
    pg.click('#openSettings'); pg.screenshot(path=out / '6-settings.png'); pg.click('#settings [data-close]')
    pg.reload(); pg.click('#go'); time.sleep(5); print('after reload:', pg.locator('#list li').count(), 'phrases'); pg.set_viewport_size({'width': 1280, 'height': 760}); time.sleep(1.5); pg.screenshot(path=out / '7-desktop.png')
    print('overflow', pg.evaluate('document.documentElement.scrollWidth>innerWidth'), 'errors', [e for e in errs if 'WebGL' not in e and 'I0000' not in e][:6]); b.close()
finally: srv.terminate()
