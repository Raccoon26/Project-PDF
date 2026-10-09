"""Real Linux native Merge/Split, folder transactions and offline validation. Synthetic files only."""
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import time
import viewer as v


def click(label):
    v.js(f"[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==={json.dumps(label)}).click();return true")


def dialog_path(title, path, folder=False):
    for _ in range(100):
        windows = subprocess.run([v.XDOTOOL, 'search', '--onlyvisible', '--name', '^'+title+'$'], capture_output=True, text=True)
        if windows.returncode == 0 and windows.stdout.strip():
            v.key('windowfocus', windows.stdout.strip().splitlines()[-1]); break
        time.sleep(.15)
    else: raise AssertionError('native dialog missing: '+title)
    if folder:
        v.key('key', 'alt+Home'); time.sleep(.4)
    v.key('key', 'ctrl+l'); time.sleep(.3); v.key('key', 'ctrl+a')
    v.key('type', '--clearmodifiers', '--delay', '10', str(path)); time.sleep(.3); v.key('key', 'Return')
    if folder:
        time.sleep(.5); v.key('key', 'alt+o')


def ready():
    v.wait("return [...document.querySelectorAll('button')].some(b=>['Merge and save','Save split files'].includes(b.textContent.trim())&&!b.disabled)")


def inspect(path):
    qpdf = Path('/workspace/.toolchains/sysroot/usr/bin/qpdf')
    subprocess.run([str(qpdf) if qpdf.exists() else 'qpdf', '--check', str(path)], check=True, capture_output=True)
    result = subprocess.check_output(['node', '--input-type=module', '-e', "import {PDFDocument} from 'pdf-lib';import {readFile} from 'node:fs/promises';const p=await PDFDocument.load(await readFile(process.argv[1]));console.log(JSON.stringify(p.getPages().map(p=>[p.getWidth(),p.getRotation().angle])));", str(path)], cwd=v.ROOT, text=True)
    return json.loads(result)

v.start()
with tempfile.TemporaryDirectory(prefix='pdfneko-dev03-native-') as directory:
    folder = Path(directory)
    source_folder = folder/'sources'; source_folder.mkdir()
    a = source_folder/'a.pdf'; b = source_folder/'b.pdf'
    shutil.copyfile(v.ROOT/'tests/fixtures/generated/mixed.pdf', a)
    shutil.copyfile(v.ROOT/'tests/fixtures/generated/pages-1.pdf', b)
    originals = [a.read_bytes(), b.read_bytes()]
    passed = []
    try:
        v.wait("return document.querySelector('.tool-navigation') !== null")
        click('Merge'); click('Open PDFs')
        # GTK chooser: navigate into a folder containing exactly two synthetic PDFs; select both.
        dialog_path('Open PDFs', str(source_folder)+'/')
        time.sleep(.5)
        v.key('key', 'ctrl+a'); v.key('key', 'Return')
        ready()
        v.wait("return document.querySelectorAll('.composition-sources li').length===2")
        passed.append('native multiple PDF chooser')
        v.wait("return document.querySelector('.composition-preview canvas[data-render-state=ready]') !== null")
        v.js("document.querySelectorAll('.composition-sources li')[1].querySelector('button').click();return true")
        out = folder/'merged.pdf'; click('Merge and save'); dialog_path('Save PDF as', out)
        v.wait("return document.body.innerText.includes('Files validated and saved.')")
        assert inspect(out) == [[595,0],[595,0],[842,0],[420,90],[800,0],[300,270]]
        passed += ['source reorder', 'native Merge Save As', 'exact order/count/rotation', 'qpdf reopen']
        click('View / Edit'); v.choose(out)
        v.wait("return document.querySelector('.page-form span').textContent==='of 6'")
        passed.append('native Viewer reopens merged output')
        click('Split'); click('Open PDF'); dialog_path('Open PDFs', a); ready()
        v.js("const e=document.querySelector('select[aria-label=\"Split method\"]'); e.value='page';e.dispatchEvent(new Event('change',{bubbles:true}));return true")
        outputs = folder/'outputs'; outputs.mkdir()
        click('Save split files'); dialog_path('Choose output folder', outputs, folder=True)
        # Folder chooser may navigate first; activate its Select button via Return once more if still open.
        time.sleep(.4)
        if not list(outputs.glob('*.pdf')): v.key('key', 'Return')
        v.wait("return document.body.innerText.includes('Files validated and saved.')")
        files = sorted(outputs.glob('*.pdf')); assert len(files)==5, files
        assert [inspect(file)[0] for file in files] == [[595,0],[842,0],[420,90],[800,0],[300,270]]
        assert not list(outputs.glob('.pdfneko-*'))
        passed += ['Split per-page preview', 'native folder chooser', 'five validated local writes', 'exact Split reopen', 'temporary cleanup']
        before = {file.name:file.read_bytes() for file in files}
        click('Save split files'); dialog_path('Choose output folder', outputs, folder=True); time.sleep(.4); v.key('key', 'Return')
        v.wait("return document.querySelector('[role=alert]') !== null")
        assert {file.name:file.read_bytes() for file in outputs.glob('*.pdf')} == before
        assert not list(outputs.glob('.pdfneko-*'))
        passed.append('existing destination collision refused without overwrite')
        click('Save split files')
        for _ in range(100):
            window = subprocess.run([v.XDOTOOL, 'search', '--onlyvisible', '--name', '^Choose output folder$'], capture_output=True, text=True)
            if window.returncode == 0 and window.stdout.strip():
                v.key('windowfocus', window.stdout.strip().splitlines()[-1]); v.key('key', 'Escape'); break
            time.sleep(.1)
        else: raise AssertionError('folder chooser missing for cancellation')
        v.wait("return [...document.querySelectorAll('[role=alert]')].some(e=>e.textContent.includes('canceled'))")
        assert {file.name:file.read_bytes() for file in outputs.glob('*.pdf')} == before
        assert not list(outputs.glob('.pdfneko-*'))
        passed.append('native folder cancellation leaves existing files unchanged')

        assert [a.read_bytes(), b.read_bytes()] == originals
        passed.append('original sources unchanged')
        denied = v.request('/session/'+v.session+'/execute/async', {'script': "const done=arguments[arguments.length-1];window.__TAURI_INTERNALS__.invoke('write_batch',{id:'ungranted',name:'x.pdf',size:5,offset:0,bytes:[37,80,68,70,45]}).then(()=>done(false),()=>done(true));", 'args': []})
        assert denied; passed.append('ungranted batch write rejected')
        click('Clear workspace')
        v.wait("return document.querySelectorAll('canvas').length===0")
        result = {'native':'Tauri bundled debug / WebKitGTK', 'passed':passed, 'networkRoutes':Path('/proc/net/route').read_text(),
            'limitations':['Linux only; Windows/macOS release GUI checks pending', 'physical OS drop not automated', 'batch publication atomic per file, partial failures explicitly reported']}
        (v.ROOT/'test-results').mkdir(exist_ok=True)
        (v.ROOT/'test-results/native-composition.json').write_text(json.dumps(result, indent=2)+'\n')
        print(json.dumps(result))
    except Exception:
        subprocess.run(['import', '-window', 'root', '/workspace/.cache/dev03-native-failure.png'], check=False)
        print(subprocess.run([v.XDOTOOL, 'search', '--onlyvisible', '--name', 'Save PDF as'], capture_output=True, text=True).stdout)
        print(v.js('return document.body.innerText'))
        raise
    finally: v.request('/session/'+v.session, method='DELETE')
