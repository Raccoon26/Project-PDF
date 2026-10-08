"""Opt-in real Linux Tauri smoke. Needs tauri-driver on :4444, DISPLAY and xdotool.
Run in an isolated network namespace with loopback only to establish offline evidence.
Only synthetic fixtures are used; no test-only command is added to the application.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import time
import urllib.error
import urllib.request

ROOT = Path(__file__).resolve().parents[2]
DIRECT_WEBKIT = os.environ.get('PDFNEKO_DIRECT_WEBKIT') == '1'
BASE = 'http://127.0.0.1:' + ('4445' if DIRECT_WEBKIT else '4444')
XDOTOOL = os.environ.get('XDOTOOL', 'xdotool')

def request(path, payload=None, method=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(BASE + path, data=data, method=method,
                                 headers={'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req, timeout=30) as response:
            result = json.load(response)['value']
    except urllib.error.HTTPError as error:
        raise AssertionError(error.read().decode()) from error
    if isinstance(result, dict) and 'error' in result:
        raise AssertionError(result)
    return result

session = ''

def start():
    global session
    for attempt in range(40):
        try:
            request('/status'); break
        except (OSError, AssertionError):
            time.sleep(.25)
    application = str(ROOT / 'target/debug/pdf-desktop')
    # Same Linux capability translation as tauri-driver, when bypassing its HTTP proxy.
    options = ({'webkitgtk:browserOptions': {'binary': application, 'args': []}}
               if DIRECT_WEBKIT else {'tauri:options': {'application': application}})
    session = request('/session', {'capabilities': {'alwaysMatch': options}})['sessionId']

def js(script):
    return request('/session/' + session + '/execute/sync', {'script': script, 'args': []})

def wait(script):
    for _ in range(100):
        value = js(script)
        if value:
            return value
        time.sleep(.15)
    raise AssertionError(js('return document.body.innerText'))

def key(*args):
    subprocess.run([XDOTOOL, *args], check=True, stdout=subprocess.DEVNULL)

def choose(path, ready=True):
    target = Path('/tmp/dev01-native.pdf')
    shutil.copyfile(path, target)
    js("document.querySelector('.viewer-toolbar button').click(); return true")
    for _ in range(100):
        windows = subprocess.run([XDOTOOL, 'search', '--onlyvisible', '--name', '^Choose a PDF$'], capture_output=True, text=True)
        if windows.returncode == 0 and windows.stdout.strip():
            key('windowfocus', windows.stdout.strip().splitlines()[-1]); break
        time.sleep(.15)
    else:
        raise AssertionError('native file dialog did not appear')
    key('key', 'ctrl+l')
    time.sleep(.5)
    key('key', 'ctrl+a')
    key('type', '--clearmodifiers', '--delay', '40', str(target))
    time.sleep(.5)
    key('key', 'Return')
    wait("return !document.querySelector('.viewer-toolbar button').disabled")
    if ready:
        wait("return document.querySelector('.pdf-page [data-render-state=ready]') !== null")

def run():
    start()
    try:
        wait("return document.querySelector('.viewer-toolbar button') !== null")
        assert js('return location.origin') == 'tauri://localhost'
        choose(ROOT / 'tests/fixtures/generated/pages-12.pdf')
        assert js("return document.querySelector('.page-form span').textContent") == 'of 12'
        js("[...document.querySelectorAll('button')].find(b=>b.textContent==='Next page').click();return true")
        wait("return document.querySelector('.page-form input').value === '2'")
        js("[...document.querySelectorAll('button')].find(b=>b.textContent==='Fit page').click();return true")
        wait("return document.querySelector('.pdf-page[data-page=\"2\"] [data-render-state=ready]') !== null")
        choose(ROOT / 'tests/fixtures/generated/multilingual.pdf')
        choose(ROOT / 'tests/fixtures/source/password.pdf', ready=False)
        wait("return document.querySelector('dialog').open")
        for value in ['wrong', 'viewer-test']:
            js("document.querySelector('input[type=password]').value=" + json.dumps(value) + ";document.querySelector('dialog form').requestSubmit();return true")
            if value == 'wrong':
                wait("return document.body.innerText.includes('Incorrect password. Try again.')")
            else:
                wait("return document.querySelector('.pdf-page [data-render-state=ready]') !== null")
        js("[...document.querySelectorAll('button')].find(b=>b.textContent==='Close document').click();return true")
        wait("return document.querySelectorAll('canvas').length === 0")
        # Verify revoked/unknown grants cannot become arbitrary local reads.
        denied = request('/session/' + session + '/execute/async', {'script': "const done=arguments[arguments.length-1];window.__TAURI_INTERNALS__.invoke('read_pdf_range',{id:'ungranted',offset:0,length:1}).then(()=>done(false),()=>done(true));", 'args': []})
        assert denied
        result = {'native': 'Tauri debug bundled assets / WebKitGTK', 'origin': 'tauri://localhost',
                  'passed': ['native picker', 'range IPC', 'first render', 'navigation', 'fit page',
                             'multilingual', 'replacement', 'password retry/unlock', 'close', 'unknown grant rejected'],
                  'networkRoutes': Path('/proc/net/route').read_text(),
                  'limitation': 'Linux GUI; Windows/macOS and native OS drag/drop automation remain manual release checks.'}
        (ROOT / 'test-results').mkdir(exist_ok=True)
        (ROOT / 'test-results/native-viewer.json').write_text(json.dumps(result, indent=2) + '\n')
        print(json.dumps(result))
    except Exception:
        subprocess.run(['import', '-window', 'root', str(ROOT / 'test-results/native-failure.png')], check=False)
        raise
    finally:
        request('/session/' + session, method='DELETE')

if __name__ == '__main__':
    run()
