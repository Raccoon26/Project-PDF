"""DEV-02 native integration. Use a fresh tauri-driver process for this suite.
Needs the same isolated Linux desktop/tauri-driver setup as viewer.py. Synthetic files only.
"""
import ctypes
import ctypes.util
import json
from pathlib import Path
import subprocess
import tempfile
import time
import viewer as v

v.start()

def click(label, scope='document'):
    v.js(f"[...{scope}.querySelectorAll('button')].find(b=>b.textContent.trim().endsWith({json.dumps(label)})).click();return true")

def editable():
    v.wait("return [...document.querySelectorAll('button')].some(b=>b.textContent.trim().endsWith('Save a copy')&&!b.disabled)")

def select(number, control=False):
    v.wait(f'return document.querySelector(\'.thumbnail[aria-label="Page {number}"]\') !== null')
    v.js(f"document.querySelector('.thumbnail[aria-label=\"Page {number}\"]').dispatchEvent(new MouseEvent('click',{{bubbles:true,ctrlKey:{str(control).lower()}}}));return true")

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

def save(path, extract=False):
    click('Extract selected' if extract else 'Save a copy')
    for _ in range(100):
        windows=subprocess.run([v.XDOTOOL,'search','--onlyvisible','--name','^Save PDF as$'],capture_output=True,text=True)
        if windows.returncode==0 and windows.stdout.strip():
            v.key('windowfocus',windows.stdout.strip().splitlines()[-1]);break
        time.sleep(.15)
    else: raise AssertionError(v.js('return document.body.innerText'))
    v.key('key','ctrl+l');time.sleep(.4);v.key('key','ctrl+a')
    v.key('type','--clearmodifiers','--delay','20',str(path));time.sleep(.4);v.key('key','Return')
    for _ in range(100):
        if path.exists(): break
        time.sleep(.15)
    else: raise AssertionError('native Save As produced no file')
    editable()
    assert path.read_bytes().startswith(b'%PDF-')
    subprocess.run([str(Path('/workspace/.toolchains/sysroot/usr/bin/qpdf')),'--check',str(path)],check=True,capture_output=True)

with tempfile.TemporaryDirectory(prefix='pdfneko-dev02-native-') as directory:
    folder=Path(directory)
    try:
        v.wait("return document.querySelector('.viewer-toolbar button') !== null")
        v.choose(v.ROOT/'tests/fixtures/generated/mixed.pdf');editable()
        original=Path('/tmp/dev01-native.pdf').read_bytes()
        select(1);select(3,True)
        v.js("document.querySelector('.page-tools details').open=true;return true")
        click('Move to end');click('Rotate right');click('Duplicate')
        assert v.js("return document.querySelector('.page-form span').textContent")=='of 7'
        extracted=folder/'extracted.pdf';save(extracted,True)
        assert 'Unsaved changes' in v.js("return document.querySelector('.document-name').textContent")
        click('Delete');click('Delete',"document.querySelector('dialog[open]')")
        v.wait("return document.querySelector('.page-form span').textContent==='of 5'")
        click('Undo');click('Redo');click('Undo')
        output=folder/'edited.pdf';save(output)
        inspection=subprocess.check_output(['node','--input-type=module','-e',"import {PDFDocument} from 'pdf-lib';import {readFile} from 'node:fs/promises';const p=await PDFDocument.load(await readFile(process.argv[1]));console.log(JSON.stringify(p.getPages().map(p=>[p.getWidth(),p.getRotation().angle])));",str(output)],cwd=v.ROOT,text=True)
        assert json.loads(inspection)==[[842,0],[800,0],[300,270],[595,90],[595,90],[420,180],[420,180]]

        assert Path('/tmp/dev01-native.pdf').read_bytes()==original
        assert 'Unsaved changes' not in v.js("return document.querySelector('.document-name').textContent")
        v.choose(output);editable()
        assert v.js("return document.querySelector('.page-form span').textContent")=='of 7'
        select(1);click('Rotate left');request_window_close()
        v.wait("return document.querySelector('dialog[open]')?.textContent.includes('unsaved changes')")
        click('Cancel',"document.querySelector('dialog[open]')")
        click('Close document');click('Discard changes',"document.querySelector('dialog[open]')")
        v.wait("return document.querySelectorAll('canvas').length===0")
        denied=v.request('/session/'+v.session+'/execute/async',{'script':"const done=arguments[arguments.length-1];window.__TAURI_INTERNALS__.invoke('write_output',{id:'ungranted',bytes:[37,80,68,70,45]}).then(()=>done(false),()=>done(true));",'args':[]})
        assert denied
        result={'native':'Tauri bundled WebKitGTK','passed':['native picker','multi-selection','reorder','rotate','duplicate','delete confirmation','undo/redo','extract native Save As','full native Save As','qpdf output validation','output order/size/rotation validation','original unchanged','reopen output','native window close intercepted and canceled','dirty close discard','unknown output grant rejected'],'networkRoutes':Path('/proc/net/route').read_text(),'outputBytes':output.stat().st_size,'extractedBytes':extracted.stat().st_size,'limitations':'Linux GUI only; Windows/macOS remain release matrix checks.'}
        (v.ROOT/'test-results/native-page-management.json').write_text(json.dumps(result,indent=2)+'\n')
        print(json.dumps(result))
    except Exception:
        subprocess.run(['import','-window','root',str(v.ROOT/'test-results/native-page-management-failure.png')],check=False)
        raise
    finally:
        v.request('/session/'+v.session,method='DELETE')
