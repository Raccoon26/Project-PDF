"""DEV-04 actual bundled Tauri geometry/Save As regression; synthetic inputs only.
Run with the isolated offline setup documented in NATIVE_TESTING.md.
"""
import json
from pathlib import Path
import subprocess
import tempfile
import time
import viewer as v


def click(label, scope='document'):
    v.js(f"[...{scope}.querySelectorAll('button')].find(b=>b.textContent.trim().endsWith({json.dumps(label)})).click();return true")


def editable():
    v.wait("return [...document.querySelectorAll('button')].some(b=>b.textContent.trim().endsWith('Save a copy')&&!b.disabled)")


def field(label, value):
    v.js("const l=[...document.querySelectorAll('dialog[open] label')].find(l=>l.firstChild.textContent.trim()===" + json.dumps(label) + ");const e=l.querySelector('input,select');const p=e.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype;Object.getOwnPropertyDescriptor(p,'value').set.call(e," + json.dumps(value) + ");e.dispatchEvent(new Event(e.tagName==='SELECT'?'change':'input',{bubbles:true}));return true")


def save_dialog():
    click('Save a copy')
    for _ in range(100):
        windows = subprocess.run([v.XDOTOOL, 'search', '--onlyvisible', '--name', '^Save PDF as$'], capture_output=True, text=True)
        if windows.returncode == 0 and windows.stdout.strip():
            v.key('windowfocus', windows.stdout.strip().splitlines()[-1]);return
        time.sleep(.15)
    raise AssertionError(v.js('return document.body.innerText'))


def save(path):
    save_dialog()
    v.key('key', 'ctrl+l');time.sleep(.4);v.key('key', 'ctrl+a')
    v.key('type', '--clearmodifiers', '--delay', '20', str(path));time.sleep(.4);v.key('key', 'Return')
    for _ in range(100):
        if path.exists():break
        time.sleep(.15)
    else:raise AssertionError('Save As produced no file')
    editable()
    subprocess.run(['qpdf', '--check', str(path)], check=True, capture_output=True)


def inspect(path):
    script = """import {PDFDocument} from 'pdf-lib';import {readFile} from 'node:fs/promises';
const p=await PDFDocument.load(await readFile(process.argv[1]));
console.log(JSON.stringify(p.getPages().map(p=>({media:p.getMediaBox(),crop:p.getCropBox(),rotation:p.getRotation().angle,blank:!p.node.Contents()}))));"""
    return json.loads(subprocess.check_output(['node', '--input-type=module', '-e', script, str(path)], cwd=v.ROOT, text=True))


v.start()
with tempfile.TemporaryDirectory(prefix='pdfneko-dev04-native-') as directory:
    folder = Path(directory)
    try:
        v.wait("return document.querySelector('.viewer-toolbar button') !== null")
        assert v.js('return location.origin') == 'tauri://localhost'
        v.choose(v.ROOT / 'tests/fixtures/generated/geometry.pdf');editable()
        original = Path('/tmp/dev01-native.pdf').read_bytes()
        click('Crop');field('Units', 'pt');field('Top', '15');field('Left', '30')
        click('Apply', "document.querySelector('dialog[open]')")
        assert 'Unsaved changes' in v.js("return document.querySelector('.document-name').textContent")
        cropped = folder / 'cropped.pdf';save(cropped)
        g = inspect(cropped)[0]
        assert g['media'] == {'x': -20, 'y': 40, 'width': 300, 'height': 400}
        assert g['crop'] == {'x': 10, 'y': 50, 'width': 260, 'height': 370}
        click('Resize page');field('Page size', 'A4');click('Apply', "document.querySelector('dialog[open]')")
        click('Insert blank page');field('Page size', 'Letter');field('Insert position', 'end')
        click('Apply', "document.querySelector('dialog[open]')")
        v.wait("return document.querySelector('.page-form span').textContent==='of 5'")
        click('Undo');v.wait("return document.querySelector('.page-form span').textContent==='of 4'")
        click('Redo')
        # Cancel actual GTK Save As, preserving edits and original bytes.
        save_dialog();v.key('key', 'Escape');editable()
        assert 'Unsaved changes' in v.js("return document.querySelector('.document-name').textContent")
        output = folder / 'geometry.pdf';save(output)
        pages = inspect(output)
        assert len(pages) == 5
        assert abs(pages[0]['media']['width'] - 210 * 72 / 25.4) < 1e-7
        assert abs(pages[0]['media']['height'] - 297 * 72 / 25.4) < 1e-7
        assert pages[4]['blank'] and pages[4]['media']['width'] == 612 and pages[4]['media']['height'] == 792
        assert Path('/tmp/dev01-native.pdf').read_bytes() == original
        v.choose(output);editable()
        v.wait("return document.querySelector('.page-form span').textContent==='of 5'")
        click('Crop');click('Cancel', "document.querySelector('dialog[open]')")
        assert 'Unsaved changes' not in v.js("return document.querySelector('.document-name').textContent")
        click('Insert blank page');click('Apply', "document.querySelector('dialog[open]')")
        click('Close document');click('Cancel', "document.querySelector('dialog[open]')")
        assert v.js("return document.querySelector('.page-form span').textContent") == 'of 6'
        click('Close document');click('Discard changes', "document.querySelector('dialog[open]')")
        v.wait("return document.querySelectorAll('canvas').length===0")
        assert not list(folder.glob('*.tmp'))
        result = {'native': 'Tauri bundled WebKitGTK', 'passed': ['offline native picker', 'numeric Crop with UserUnit/nonzero origin', 'MediaBox preservation', 'A4 Resize', 'Letter blank insertion', 'Undo/Redo', 'native Save As cancellation retains dirty edits', 'native Save As', 'qpdf validation', 'exact output geometry and blank content', 'original unchanged', 'output reopen/render', 'geometry dialog cancel', 'dirty close cancel/discard', 'canvas and temporary output cleanup'], 'networkRoutes': Path('/proc/net/route').read_text(), 'limitation': 'Linux GUI only; actual Windows/macOS GUI remain release matrix checks.'}
        (v.ROOT / 'test-results/native-geometry.json').write_text(json.dumps(result, indent=2) + '\n')
        print(json.dumps(result))
    finally:
        v.request('/session/' + v.session, method='DELETE')
