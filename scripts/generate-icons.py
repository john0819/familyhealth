"""Generate the code-native sunshine app icons; no external packages required."""
from pathlib import Path
import math
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1] / "public" / "icons"
BASE = (76, 107, 133)
CREAM = (247, 249, 251)


def segment_distance(x, y, ax, ay, bx, by):
    t = max(0, min(1, ((x-ax)*(bx-ax)+(y-ay)*(by-ay))/((bx-ax)**2+(by-ay)**2)))
    return math.hypot(x-ax-t*(bx-ax), y-ay-t*(by-ay))


def color(x, y):
    ink = CREAM if math.hypot(x-96, y-96) <= 43 else BASE
    for i in range(8):
        angle = i*math.pi/4
        if segment_distance(x, y, 96+56*math.cos(angle), 96+56*math.sin(angle),
                            96+68*math.cos(angle), 96+68*math.sin(angle)) <= 4:
            ink = CREAM
    if min(math.hypot(x-82, y-90), math.hypot(x-110, y-90)) <= 4:
        ink = BASE
    if y >= 108 and abs(math.hypot(x-96, y-97)-18) <= 2.5:
        ink = BASE
    return ink


def chunk(kind, data):
    return struct.pack("!I", len(data)) + kind + data + struct.pack("!I", zlib.crc32(kind+data) & 0xffffffff)


for name, size in [("icon-192.png", 192), ("icon-512.png", 512),
                   ("maskable-512.png", 512), ("apple-touch-icon.png", 180)]:
    rows = []
    for y in range(size):
        row = bytearray([0])
        for x in range(size):
            row.extend(color((x+.5)*192/size, (y+.5)*192/size))
        rows.append(row)
    (ROOT / name).write_bytes(b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack("!2I5B", size, size, 8, 2, 0, 0, 0))
                             + chunk(b"IDAT", zlib.compress(b"".join(rows))) + chunk(b"IEND", b""))
