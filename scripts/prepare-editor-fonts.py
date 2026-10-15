"""Offline asset preparation only (FontTools 4.61.1); never runs on user documents.
Usage: python3 scripts/prepare-editor-fonts.py /path/NotoSansCJKjp-VF.ttf assets/fonts
Source: notofonts/noto-cjk f8d157532fbfaeda587e826d4cd5b21a49186f7c
Sans/Variable/TTF/NotoSansCJKjp-VF.ttf (SIL OFL 1.1). No network code.
"""
import hashlib
import sys
from pathlib import Path
import fontTools
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

source, destination = Path(sys.argv[1]), Path(sys.argv[2])
assert fontTools.__version__ == '4.61.1', 'Use the reviewed FontTools version'
assert hashlib.sha256(source.read_bytes()).hexdigest() == '240c9b83bf7b386edbae39995ae7e068ed4583f484d92e4a74c34158b5f27b1a', 'Source checksum mismatch'
destination.mkdir(parents=True, exist_ok=True)
for weight, style in [(400, 'Regular'), (700, 'Bold')]:
    font = TTFont(source, recalcTimestamp=False)
    instantiateVariableFont(font, {'wght': weight}, inplace=True)
    family = 'PDFNeko Noto Sans CJK'
    names = {1: family, 2: style, 3: family+' '+style, 4: family+' '+style, 6: 'PDFNekoNotoSansCJK-'+style}
    for record in font['name'].names:
        if record.nameID in names:
            record.string = names[record.nameID].encode(record.getEncoding())
    # fontkit 1.1.1 short-loca subset rounds offsets to two bytes. Variable-font
    # instantiation can leave odd glyph lengths: pad losslessly, never simplify outlines.
    font['glyf'].padding = 4
    path = destination / ('NotoSansCJKjp-'+style+'.ttf')
    font.save(path)
    check = TTFont(path)
    assert all(offset % 4 == 0 for offset in check['loca'].locations)
    assert 'fvar' not in check
with (destination/'SHA256SUMS').open('w') as sums:
    for path in sorted(destination.glob('*.ttf')):
        sums.write(hashlib.sha256(path.read_bytes()).hexdigest()+'  '+path.name+'\n')
