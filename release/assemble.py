"""Build the portable Windows release using the same verified files as VelaSetup."""
import gzip
import hashlib
from pathlib import Path
import struct
import sys
import zipfile
import shutil

repo = Path(__file__).resolve().parents[1]
pkg = repo / 'packages' / '0.3.2'
engine = Path(sys.argv[1]).resolve()
out = Path(sys.argv[2]).resolve()
out.mkdir(parents=True, exist_ok=True)

def check(data, expected):
    if hashlib.sha256(data).hexdigest() != expected:
        raise ValueError('Package hash does not match the published build')
    return data

with engine.open('rb') as f:
    if hashlib.file_digest(f, 'sha256').hexdigest() != 'ecd177071a451c969516cc945187ea1c9dcd5c95804c852081e8d36a994c7600':
        raise ValueError('Invalid Electron runtime')
app = check(gzip.decompress((pkg/'app.asar.gz').read_bytes()), '8e2d98aa83047a0588f6588902c87f1f0441704ee2a123c7f5ebf321023ba8cc')
def branded(original):
    with gzip.open(pkg/'brand.gz','rb') as ranges:
        length, = struct.unpack('<I', ranges.read(4))
        result = bytearray(original[:length])
        while field := ranges.read(8):
            pos, n = struct.unpack('<II',field)
            if pos + n > length:
                raise ValueError('Invalid Windows resource range')
            result[pos:pos+n] = ranges.read(n)
    return check(result,'004192310fe86b485d742bb7679938e4f6574c7f7c91d6f8e337f2a963e0a45a')

def put(z, name, data):
    info=zipfile.ZipInfo(name, (2026,12,31,0,0,0))
    info.create_system=0
    info.external_attr=32
    z.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=6)

with zipfile.ZipFile(engine) as src, zipfile.ZipFile(out/'Vela-0.3.2-Windows-x64.zip', 'w') as dest:
    for item in src.infolist():
        if item.is_dir() or item.filename=='resources/default_app.asar':
            continue
        name, data = item.filename, src.read(item)
        if name=='electron.exe':
            name, data = 'Vela.exe', branded(data)
        put(dest, 'Vela-0.3.2/'+name,data)
    put(dest,'Vela-0.3.2/resources/app.asar',app)

with zipfile.ZipFile(out/'Vela-0.3.2-Source.zip','w') as dest:
    for src in sorted((repo/'source').rglob('*')):
        if src.is_file() and 'node_modules' not in src.parts:
            put(dest, 'Vela-0.3.2-Source/'+src.relative_to(repo/'source').as_posix(), src.read_bytes())

for ext,expected in [('exe','5b51f6692a8206880d7eec017504310ddbcec657c9eaf224bfda54dc742d9d10'),
                     ('zip','13fe9d308b6f0b4e46c3ab5c35757eacd31e4c9e122035d06eef702e574d92fc')]:
    src=repo/'downloads'/('VelaSetup-0.3.2.'+ext)
    check(src.read_bytes(), expected)
    shutil.copyfile(src,out/src.name)
with (out/'SHA256SUMS.txt').open('w',encoding='ascii',newline='\n') as sums:
    for file in sorted(out.iterdir()):
        if file.suffix in ('.zip','.exe'):
            with file.open('rb') as stream:
                print(hashlib.file_digest(stream,'sha256').hexdigest(),file.name,sep='  ',file=sums)
