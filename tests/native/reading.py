"""DEV-06 actual offline Linux Tauri/WebKitGTK reading, no privileged testing API."""
import json
from pathlib import Path
import viewer as v


def click(label):
    v.js("[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==="+json.dumps(label)+").click();return true")


def fill(selector, value):
    v.js("const e=document.querySelector("+json.dumps(selector)+");Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,"+json.dumps(value)+");e.dispatchEvent(new Event('input',{bubbles:true}));return true")


passed=[]
v.start()
try:
    v.wait("return document.querySelector('.viewer-toolbar button') !== null")
    assert v.js('return location.origin') == 'tauri://localhost'
    v.choose(v.ROOT/'tests/fixtures/generated/reading-multilingual.pdf')
    original=Path('/tmp/dev01-native.pdf').read_bytes()
    v.wait("return document.querySelector('[data-text-state=ready]') !== null")
    for text in ['日本語のPDFテスト。','한국어 PDF 테스트.','English PDF fixture 0123456789']:
        assert text in v.js("return document.querySelector('.textLayer').textContent")
    passed.append('JA/KO/EN official TextLayer content')
    selected=v.js("const e=[...document.querySelectorAll('.textLayer span')].find(e=>e.textContent==='English PDF fixture 0123456789');const r=document.createRange();r.selectNodeContents(e);getSelection().removeAllRanges();getSelection().addRange(r);return getSelection().toString()")
    assert selected=='English PDF fixture 0123456789'
    passed.append('actual DOM selection string')
    click('Zoom in')
    assert v.js('return getSelection().toString()')==selected
    passed.append('selection survives zoom')
    click('Search document')
    for query in ['日本語','한국어','fixture','multi line search content']:
        fill('input[type=search]',query)
        v.wait("return document.querySelector('output[aria-label=\"Search results\"]').textContent.includes('Search complete')")
        assert '1 / 1' in v.js("return document.querySelector('output[aria-label=\"Search results\"]').textContent")
        assert v.js("return document.querySelectorAll('.text-match.active').length")>0
    passed+=['JA/KO/EN actual search','multiline search','search highlight']
    click('Close search')
    assert v.js("return document.querySelectorAll('.text-match').length")==0
    passed.append('search cleanup')
    click('Actual Print Size')
    width=v.js("return document.querySelector('.pdf-page').getBoundingClientRect().width")
    assert abs(width-595*4/3)<1
    click('Calibrate screen');fill('.calibration-panel input','80');click('Apply calibration')
    assert abs(v.js("return document.querySelector('.pdf-page').getBoundingClientRect().width")-595*4/3*1.25)<1
    assert v.js("return localStorage.getItem('pdfneko.print-calibration.v1')")
    click('Reset calibration')
    assert v.js("return localStorage.getItem('pdfneko.print-calibration.v1')") is None
    passed+=['physical-point estimate','local ruler calibration','calibration reset']
    assert 'Unsaved changes' not in v.js("return document.querySelector('.document-name').textContent")
    assert Path('/tmp/dev01-native.pdf').read_bytes()==original
    passed.append('view-only original and dirty state preservation')
    v.choose(v.ROOT/'tests/fixtures/generated/pages-100.pdf')
    click('Last page');v.wait("return document.querySelector('.page-form input').value==='100'")
    click('First page');v.wait("return document.querySelector('.page-form input').value==='1'")
    passed.append('first/last virtual navigation')
    click('Close document');v.wait("return document.querySelectorAll('.textLayer,canvas').length===0")
    passed.append('document close DOM/canvas cleanup')
    result={'native':'bundled Tauri/WebKitGTK','passed':passed,'networkRoutes':Path('/proc/net/route').read_text(),'limitations':'Linux only; not Windows/WebView2 or physical ruler certification. Native clipboard context-menu and screen reader hardware remain manual checks.'}
    (v.ROOT/'test-results').mkdir(exist_ok=True)
    (v.ROOT/'test-results/native-reading.json').write_text(json.dumps(result,indent=2)+'\n')
    print(json.dumps(result))
finally:
    v.request('/session/'+v.session,method='DELETE')
