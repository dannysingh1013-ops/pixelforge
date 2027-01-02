import struct, pathlib, hashlib
path = pathlib.Path('Windows/Pixelforge.exe')
with path.open('r+b') as exe, open('launcher.delta','rb') as delta:
    while offset := delta.read(4):
        exe.seek(struct.unpack('<I',offset)[0])
        exe.write(delta.read(4096))
assert hashlib.sha256(path.read_bytes()).hexdigest() == '70681e0e58a357c79199bdfcde67730f164314310c22eec9e94e34a2ebf86ce3'
