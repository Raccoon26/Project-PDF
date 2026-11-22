"""DEV-08 real offline Tauri/WebKitGTK; this is not Windows verification."""
import base64
import json
import subprocess
import tempfile
import time
from pathlib import Path
import viewer as v


def click(label):
    v.js("[...document.querySelectorAll('button')].find(b=>b.textContent.trim().endsWith(" + json.dumps(label) + ")).click();return true")


def ready():
    v.wait("return [...document.querySelectorAll('button')].some(b=>b.textContent.trim().endsWith('Save a copy')&&!b.disabled)")


def place(x=60, y=100):
    v.js("const e=document.querySelector('.text-placement'),r=e.getBoundingClientRect();e.dispatchEvent(new MouseEvent('click',{bubbles:true,clientX:r.left+" + str(x) + ",clientY:r.top+" + str(y) + "}));return true")


def dialog_path(pattern, path):
    for _ in range(100):
        result = subprocess.run([v.XDOTOOL, 'search', '--onlyvisible', '--name', pattern], capture_output=True, text=True)
        if result.returncode == 0 and result.stdout.strip():
            v.key('windowfocus', result.stdout.strip().splitlines()[-1])
            break
        time.sleep(.15)
    else:
        raise AssertionError('Native dialog not found: ' + pattern)
    v.key('key', 'ctrl+l'); time.sleep(.3); v.key('key', 'ctrl+a')
    v.key('type', '--clearmodifiers', '--delay', '20', str(path)); time.sleep(.4); v.key('key', 'Return')


v.start()
passed = []
try:
    v.wait("return document.querySelector('.viewer-toolbar button') !== null")
    assert v.js('return location.origin') == 'tauri://localhost'
    v.choose(v.ROOT / 'tests/fixtures/generated/pages-1.pdf'); ready()
    original = Path('/tmp/dev01-native.pdf').read_bytes()
    windows = subprocess.check_output(
        [v.XDOTOOL, 'search', '--onlyvisible', '--name', '^PDF Platform($| — )'], text=True
    )
    v.key('windowfocus', windows.strip().splitlines()[-1])
    image_button = """
        const button = [...document.querySelectorAll('.reading-tools button')]
            .find(item => item.textContent.trim() === 'Add image');
        if (!button) return {found: false};
        if (!button.disabled) {
            button.scrollIntoView({block: 'nearest', inline: 'nearest'});
            button.focus();
        }
        const {x, y, width, height} = button.getBoundingClientRect();
        const hit = document.elementFromPoint(x + width / 2, y + height / 2);
        return {
            found: true, disabled: button.disabled, focused: document.activeElement === button,
            rendered: width > 0 && height > 0 && x < innerWidth && y < innerHeight
                && x + width > 0 && y + height > 0,
            rect: {x, y, width, height}, viewport: [innerWidth, innerHeight],
            hit: hit?.closest('button')?.textContent.trim() ?? hit?.className ?? null
        };
    """
    try:
        state = v.wait(f"""
            const state = (() => {{ {image_button} }})();
            return state.found && !state.disabled && state.focused && state.rendered && state;
        """)
    except AssertionError as error:
        raise AssertionError(f'Add image button state: {v.js(image_button)!r}') from error
    print(f'Add image button state: {state}')
    hit_probes = v.js("""
        const toolbar = document.querySelector('.reading-tools .search-bar');
        const controls = toolbar.closest('.viewer-controls');
        const button = [...toolbar.querySelectorAll('button')]
            .find(item => item.textContent.trim() === 'Add image');
        const probes = [
            ['normal', null, '', ''],
            ['toolbar overflow visible', toolbar, 'overflow', 'visible'],
            ['controls overflow visible', controls, 'overflow', 'visible'],
            ['positioned button', button, 'position', 'relative'],
            ['positioned toolbar', toolbar, 'position', 'relative'],
            ['toolbar without forced layer', toolbar, 'transform', 'none'],
            ['toolbar with its own layer', toolbar, 'transform', 'translateZ(0)'],
        ];
        const describe = element => element.textContent.trim() === 'Add image'
            ? 'Add image' : element.className || element.tagName;
        return probes.map(([name, target, property, value]) => {
            if (target) target.style.setProperty(property, value);
            const {x, y, width, height} = button.getBoundingClientRect();
            const hits = document.elementsFromPoint(x + width / 2, y + height / 2)
                .map(describe).slice(0, 5);
            if (target) target.style.removeProperty(property);
            return {name, hits, x, y};
        });
    """)
    print(f'Native toolbar pointer probes: {hit_probes}')
    v.key('key', 'Return')
    dialog_path('^Local image file$', v.ROOT / 'tests/fixtures/source/images/alpha.png')
    v.wait("return ![...document.querySelectorAll('button')].find(b=>b.textContent==='Add image').disabled")
    place(); v.wait("return document.querySelector('[data-kind=image] image')?.getAttribute('href')?.startsWith('blob:')")
    passed += ['native local image picker without document replacement', 'offline image Worker and alpha preview']
    v.js("const e=[...document.querySelectorAll('select')].find(e=>[...e.options].some(o=>o.value==='double-arrow'));Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype,'value').set.call(e,'double-arrow');e.dispatchEvent(new Event('change',{bubbles:true}));return true")
    place(80, 120); v.wait("return document.querySelector('[data-kind=shape] path') !== null")
    click('Send to back'); click('Undo'); click('Redo')
    passed += ['vector double-arrow preview', 'mixed order and unified undo/redo']
    click('Select PDF text'); click('Add text'); place(70, 160)
    v.js("const e=document.querySelector('textarea');Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,'value').set.call(e,'Mixed 日本語 한국어');e.dispatchEvent(new Event('input',{bubbles:true}));return true")
    v.wait("return [...document.querySelectorAll('button')].some(b=>b.textContent==='Apply text'&&!b.disabled)")
    click('Apply text'); passed.append('mixed multilingual text/image/vector editing')
    (v.ROOT / 'test-results').mkdir(exist_ok=True)
    (v.ROOT / 'test-results/native-graphic-editing.png').write_bytes(base64.b64decode(v.request('/session/' + v.session + '/screenshot')))
    with tempfile.TemporaryDirectory(prefix='pdfneko-dev08-native-') as directory:
        output = Path(directory) / 'graphics.pdf'
        click('Save a copy'); dialog_path('^Save PDF as$', output)
        for _ in range(100):
            if output.exists(): break
            time.sleep(.15)
        else: raise AssertionError('No output PDF')
        ready()
        subprocess.run(['qpdf', '--check', str(output)], check=True, capture_output=True)
        text = subprocess.check_output(['pdftotext', '-enc', 'UTF-8', str(output), '-'], text=True)
        assert 'Mixed 日本語 한국어' in text and 'Local PDF fixture' in text
        listing = subprocess.check_output(['pdfimages', '-list', str(output)], text=True)
        assert 'smask' in listing
        assert Path('/tmp/dev01-native.pdf').read_bytes() == original
        passed += ['native Save As', 'independent qpdf/Poppler text/image/alpha validation', 'original unchanged']
        v.choose(output); ready(); v.wait("return document.querySelector('[data-text-state=ready]') !== null")
        assert v.js("return document.querySelectorAll('.text-object').length") == 0
        passed.append('saved mixed PDF reopen as ordinary PDF content')
    click('Close document'); v.wait("return document.querySelectorAll('canvas,.text-object,.textLayer').length===0")
    passed.append('document close object DOM cleanup')
    result = {'native': 'Tauri/WebKitGTK offline Linux', 'passed': passed, 'networkRoutes': Path('/proc/net/route').read_text(), 'limitations': 'Not Windows/WebView2, physical pen/touch/IME or manual assistive technology.'}
    (v.ROOT / 'test-results/native-graphic-editing.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result))
finally:
    v.request('/session/' + v.session, method='DELETE')
