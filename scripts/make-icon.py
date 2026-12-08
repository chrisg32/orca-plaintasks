"""Draws the plugin icon (icon.png, 256x256): a PlainTasks ☐ with a green ✔ on the yellow page.

Pure Python (zlib + struct), so it needs no image library: `python3 scripts/make-icon.py`.
Colours are PlainTasks' default theme: page #efe9b7, done bullet #00723e.
"""

import math
import struct
import zlib

SIZE = 256
SS = 4  # supersampling per axis, for smooth edges

PAGE = (0xEF, 0xE9, 0xB7)
BAND = (0xE0, 0xDA, 0xA9)  # the project band: #00000010 over the page
BOX = (0x6B, 0x67, 0x50)
GREEN = (0x00, 0x72, 0x3E)


def round_box(px, py, cx, cy, half, radius):
    """Signed distance to a rounded square."""
    qx = abs(px - cx) - (half - radius)
    qy = abs(py - cy) - (half - radius)
    outside = math.hypot(max(qx, 0), max(qy, 0))
    inside = min(max(qx, qy), 0)
    return outside + inside - radius


def segment(px, py, ax, ay, bx, by):
    """Distance to the segment a-b."""
    dx, dy = bx - ax, by - ay
    t = max(0.0, min(1.0, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
    return math.hypot(px - (ax + t * dx), py - (ay + t * dy))


CHECK = [(82, 134), (118, 172), (200, 78)]


def sample(x, y):
    """RGBA of one sub-sample; alpha 0 outside the rounded page."""
    if round_box(x, y, 128, 128, 124, 44) > 0:
        return None
    color = PAGE
    if 44 <= y <= 64 or 192 <= y <= 212:
        color = BAND
    # the checkbox outline
    if abs(round_box(x, y, 122, 132, 66, 12)) <= 8:
        color = BOX
    # the check mark, drawn over the box
    d = min(segment(x, y, *CHECK[0], *CHECK[1]), segment(x, y, *CHECK[1], *CHECK[2]))
    if d <= 14:
        color = GREEN
    return color


def render():
    rows = []
    for py in range(SIZE):
        row = bytearray([0])  # PNG filter type 0
        for px in range(SIZE):
            r = g = b = n = 0
            for sy in range(SS):
                for sx in range(SS):
                    c = sample(px + (sx + 0.5) / SS, py + (sy + 0.5) / SS)
                    if c is not None:
                        r, g, b, n = r + c[0], g + c[1], b + c[2], n + 1
            if n:
                row += bytes((r // n, g // n, b // n, round(255 * n / (SS * SS))))
            else:
                row += bytes((0, 0, 0, 0))
        rows.append(bytes(row))
    return b"".join(rows)


def chunk(kind, data):
    return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))


def main():
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", SIZE, SIZE, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(render(), 9))
    png += chunk(b"IEND", b"")
    with open("icon.png", "wb") as f:
        f.write(png)
    print(f"icon.png written ({len(png)} bytes)")


if __name__ == "__main__":
    main()
