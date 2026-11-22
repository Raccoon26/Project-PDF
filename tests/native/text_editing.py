"""DEV-07 real offline Tauri/WebKitGTK; no production automation commands."""
import json
import base64
import subprocess
import tempfile
import time
from pathlib import Path
import viewer as v


def click(label):
    v.js("[...document.querySelectorAll('button')].find(b=>b.textContent.trim().endsWith("+json.dumps(label)+")).click();return true")


def fill_text(value):
    v.js("const e=document.querySelector('.text-inspector textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,"+json.dumps(value)+");e.dispatchEvent(new Event('input',{bubbles:true}));return true")


def ready():
    v.wait("return [...document.querySelectorAll('button')].some(b=>b.textContent.trim().endsWith('Save a copy')&&!b.disabled)")


def save(path):
    click('Save a copy')
    for _ in range(100):
        windows=subprocess.run([v.XDOTOOL,'search','--onlyvisible','--name','^Save PDF as$'],capture_output=True,text=True)
        if windows.returncode==0 and windows.stdout.strip():
            v.key('windowfocus',windows.stdout.strip().splitlines()[-1]);break
        time.sleep(.15)
    else: raise AssertionError('No native Save As dialog')
    v.key('key','ctrl+l');time.sleep(.4);v.key('key','ctrl+a')
    v.key('type','--clearmodifiers','--delay','20',str(path));time.sleep(.4);v.key('key','Return')
    for _ in range(100):
        if path.exists():break
        time.sleep(.15)
    else: raise AssertionError('No saved PDF')
    ready()


passed=[]
v.start()
try:
    v.wait("return document.querySelector('.viewer-toolbar button') !== null")
    assert v.js('return location.origin')=='tauri://localhost'
    v.choose(v.ROOT/'tests/fixtures/generated/pages-12.pdf');ready()
    original=Path('/tmp/dev01-native.pdf').read_bytes()
    click('Add text')
    v.wait("return document.querySelector('.text-placement') !== null")
    v.js("const e=document.querySelector('.text-placement'),r=e.getBoundingClientRect();e.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.left+80,clientY:r.top+120}));return true")
    value='日本語 한국어 English e\u0301'
    fill_text(value)
    v.wait("return [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Apply text'&&!b.disabled)")
    click('Apply text');v.wait("return document.querySelector('.text-object path')?.getAttribute('d').length > 0")
    (v.ROOT/'test-results').mkdir(exist_ok=True)
    (v.ROOT/'test-results/native-text-editing.png').write_bytes(base64.b64decode(v.request('/session/'+v.session+'/screenshot')))
    passed+=['offline font Worker and vector preview','JA/KO/EN combining text commit']
    click('Edit text');fill_text(value+' changed');click('Cancel text edit')
    assert 'changed' not in v.js("return document.querySelector('.text-object').getAttribute('aria-label')")
    passed.append('draft edit cancellation')
    click('Duplicate text');v.wait("return document.querySelectorAll('.pdf-page[data-page=\"1\"] .text-object').length===2")
    click('Undo');v.wait("return document.querySelectorAll('.pdf-page[data-page=\"1\"] .text-object').length===1")
    click('Redo');v.wait("return document.querySelectorAll('.pdf-page[data-page=\"1\"] .text-object').length===2")
    click('Delete text');v.wait("return document.querySelectorAll('.pdf-page[data-page=\"1\"] .text-object').length===1")
    passed.append('shared object duplicate/delete/Undo/Redo')
    click('Select PDF text')
    v.wait("return document.querySelector('.pdf-page[data-page=\"1\"] .textLayer').textContent.includes('한국어')")
    selected=v.js("const e=[...document.querySelectorAll('.textLayer span')].find(e=>e.textContent.includes('한국어'));const r=document.createRange();r.selectNodeContents(e);getSelection().removeAllRanges();getSelection().addRange(r);return getSelection().toString()")
    assert selected==value
    passed.append('pre-save selectable original Unicode')
    with tempfile.TemporaryDirectory(prefix='pdfneko-dev07-') as directory:
        output=Path(directory)/'text.pdf';save(output)
        subprocess.run(['qpdf','--check',str(output)],check=True,capture_output=True)
        actual=subprocess.check_output(['pdftotext','-enc','UTF-8',str(output),'-'],text=True)
        assert '日本語 한국어 English' in actual and 'Local PDF fixture' in actual, repr(actual[:1024])
        listing=subprocess.check_output(['pdffonts',str(output)],text=True)
        assert 'NotoSansCJKjp-Regular' in listing
        assert Path('/tmp/dev01-native.pdf').read_bytes()==original
        passed+=['native Save As','independent qpdf/Poppler text and embedded font','original file unchanged']
        v.choose(output);ready()
        v.wait("return document.querySelector('[data-text-state=ready]') !== null")
        assert '한국어' in v.js("return document.querySelector('.textLayer').textContent")
        assert v.js("return document.querySelectorAll('.text-object').length")==0
        passed.append('saved vector PDF reopen as normal source text')
    click('Close document');v.wait("return document.querySelectorAll('canvas,.textLayer,.text-object').length===0")
    assert v.js("return [...document.fonts].filter(f=>f.family.startsWith('PDFNekoEditor')).length")==0
    passed.append('close font/Canvas/TextLayer cleanup')
    result={'native':'bundled Tauri/WebKitGTK','passed':passed,'networkRoutes':Path('/proc/net/route').read_text(),'limitations':'Linux only. Synthetic composition events/browser clipboard are separate tests; real Windows/WebView2, hardware IME and screen reader remain unverified.'}
    (v.ROOT/'test-results').mkdir(exist_ok=True)
    (v.ROOT/'test-results/native-text-editing.json').write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps(result))
finally:
    v.request('/session/'+v.session,method='DELETE')
