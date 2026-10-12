"""Actual bundled Tauri local image conversion. OS dialogs, original protection and independent parsers."""
import ctypes
import ctypes.util
import json
from pathlib import Path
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
    else: raise AssertionError('native dialog missing: '+title+'\n'+v.js('return document.body.innerText'))
    if folder: v.key('key', 'alt+Home'); time.sleep(.3)
    v.key('key', 'ctrl+l'); time.sleep(.3); v.key('key', 'ctrl+a')
    v.key('type', '--clearmodifiers', '--delay', '10', str(path)); time.sleep(.3); v.key('key', 'Return')
    if folder: time.sleep(.5); v.key('key', 'alt+o')


def ready():
    v.wait("return [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Create PDF'&&!b.disabled)")


def saved():
    v.wait("return document.body.innerText.includes('Output saved.')")


def select(label, value):
    v.js("const l=[...document.querySelectorAll('label')].find(l=>l.firstChild.textContent.trim()==="+json.dumps(label)+");const e=l.querySelector('select');e.value="+json.dumps(value)+";e.dispatchEvent(new Event('change',{bubbles:true}));return true")


def request_window_close():
    # Send the standard window-manager close message; exercises Tauri's real close event.
    windows=subprocess.check_output([v.XDOTOOL,'search','--onlyvisible','--name','^PDF Platform'],text=True)
    window=int(windows.strip().splitlines()[-1])
    class Data(ctypes.Union):
        _fields_=[('l',ctypes.c_long*5),('b',ctypes.c_char*20)]
    class Client(ctypes.Structure):
        _fields_=[('type',ctypes.c_int),('serial',ctypes.c_ulong),('send_event',ctypes.c_int),('display',ctypes.c_void_p),('window',ctypes.c_ulong),('message_type',ctypes.c_ulong),('format',ctypes.c_int),('data',Data)]
    class Event(ctypes.Union):
        _fields_=[('client',Client),('pad',ctypes.c_long*24)]
    x=ctypes.CDLL(ctypes.util.find_library('X11'))
    x.XOpenDisplay.argtypes=[ctypes.c_char_p];x.XOpenDisplay.restype=ctypes.c_void_p
    x.XInternAtom.argtypes=[ctypes.c_void_p,ctypes.c_char_p,ctypes.c_int];x.XInternAtom.restype=ctypes.c_ulong
    x.XSendEvent.argtypes=[ctypes.c_void_p,ctypes.c_ulong,ctypes.c_int,ctypes.c_long,ctypes.POINTER(Event)]
    x.XFlush.argtypes=[ctypes.c_void_p];x.XCloseDisplay.argtypes=[ctypes.c_void_p]
    display=x.XOpenDisplay(None);assert display
    event=Event();event.client.type=33;event.client.display=display;event.client.window=window
    event.client.message_type=x.XInternAtom(display,b'WM_PROTOCOLS',0);event.client.format=32
    event.client.data.l[0]=x.XInternAtom(display,b'WM_DELETE_WINDOW',0)
    assert x.XSendEvent(display,window,0,0,ctypes.byref(event))
    x.XFlush(display);x.XCloseDisplay(display)

v.start()
with tempfile.TemporaryDirectory(prefix='pdfneko-dev05-native-') as directory:
    folder = Path(directory); passed = []
    try:
        v.wait("return document.querySelector('.tool-navigation') !== null")
        assert v.js('return location.origin') == 'tauri://localhost'
        click('Images to PDF')
        click('Add images'); time.sleep(1); v.key('key', 'Escape')
        v.wait("return [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Add images'&&!b.disabled)")
        assert v.js("return document.querySelectorAll('.image-list li').length")==0
        passed.append('native image picker cancellation')
        sources = [v.ROOT/'tests/fixtures/source/images'/name for name in ['orientation-6.jpg', 'alpha.png', 'quadrants.webp']]
        originals = [p.read_bytes() for p in sources]
        for index, source in enumerate(sources):
            click('Add images'); dialog_path('Add images', source)
            v.wait(f"return document.querySelectorAll('.image-list li').length==={index+1}"); ready()
        v.wait("return document.querySelectorAll('.image-list li').length===3")
        assert v.js("return document.querySelector('.conversion-preview img').naturalWidth>0")
        passed += ['native JPG/PNG/WebP picker', 'decoded local image preview']
        output = folder/'images.pdf'; click('Create PDF'); dialog_path('Create PDF', output); saved()
        subprocess.run(['qpdf', '--check', str(output)], check=True, capture_output=True)
        passed += ['native Image to PDF Save As', 'independent qpdf validation']
        click('PDF to images'); v.choose(output)
        v.wait("return [...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Export images'&&!b.disabled)")
        v.wait("return document.querySelector('.page-form span').textContent==='of 3'")
        passed.append('generated PDF reopened in native viewer')
        for format, suffix in [('png','png'),('jpeg','jpg'),('webp','webp')]:
            select('Image format', format)
            target = folder/('page.'+suffix); click('Export images'); dialog_path('Export images', target); saved()
            assert target.exists() and target.stat().st_size>100
            # Pillow is an independent installed local decoder, not part of production processing.
            from PIL import Image
            with Image.open(target) as image:
                image.load(); assert image.width>500 and image.height>500
            passed.append('native PDF to '+format+' Save As and independent decode')
        select('Pages to export','all'); outputs=folder/'batch';outputs.mkdir()
        click('Export images');dialog_path('Export images',outputs,folder=True)
        time.sleep(.5)
        if not list(outputs.glob('*.webp')):v.key('key','Return')
        saved();assert len(list(outputs.glob('*.webp')))==3
        passed.append('native image batch folder publication')
        assert [p.read_bytes() for p in sources]==originals
        assert not list(folder.rglob('*.tmp'))
        passed += ['original images unchanged','owned temporary files cleaned']
        click('Images to PDF'); click('Add images'); dialog_path('Add images', sources[0]); ready()
        request_window_close()
        v.wait("return document.querySelector('dialog[open]') !== null")
        click('Cancel')
        assert v.js("return document.querySelectorAll('.image-list li').length")==1
        passed.append('native unsaved image window-close Cancel preserves input')
        result={'native':'Tauri bundled WebKitGTK','passed':passed,'networkRoutes':Path('/proc/net/route').read_text(),'limitation':'Linux GUI only. Windows GUI/low-spec Windows hardware are unverified.'}
        (v.ROOT/'test-results').mkdir(exist_ok=True)
        (v.ROOT/'test-results/native-conversion.json').write_text(json.dumps(result,indent=2)+'\n')
        print(json.dumps(result))
    except Exception:
        print(v.js('return document.body.innerText'));raise
    finally:v.request('/session/'+v.session,method='DELETE')
