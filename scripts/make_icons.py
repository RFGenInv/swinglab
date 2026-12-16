"""Draws the SwingLab app icons (original design: baseball + swing arc)."""
import math
import cairocffi as cairo

NAVY = (0.06, 0.10, 0.22)
ORANGE = (1.0, 0.45, 0.05)
RED = (0.85, 0.08, 0.12)


def draw(size, path, maskable=False, rounded=False):
    s = cairo.ImageSurface(cairo.FORMAT_ARGB32, size, size)
    c = cairo.Context(s)
    c.scale(size / 512, size / 512)
    # background
    if rounded:
        r = 110
        c.new_sub_path()
        c.arc(512 - r, r, r, -math.pi / 2, 0)
        c.arc(512 - r, 512 - r, r, 0, math.pi / 2)
        c.arc(r, 512 - r, r, math.pi / 2, math.pi)
        c.arc(r, r, r, math.pi, 3 * math.pi / 2)
        c.close_path()
    else:
        c.rectangle(0, 0, 512, 512)
    c.set_source_rgb(*NAVY)
    c.fill()

    k = 0.78 if maskable else 1.0  # keep art inside the safe zone for maskable icons
    c.translate(256, 256)
    c.scale(k, k)
    c.translate(-256, -256)

    # swing arc
    c.set_line_width(34)
    c.set_line_cap(cairo.LINE_CAP_ROUND)
    c.set_source_rgb(*ORANGE)
    c.arc(256, 280, 175, math.radians(200), math.radians(335))
    c.stroke()

    # ball
    cx, cy, br = 256, 300, 118
    c.arc(cx, cy, br, 0, 2 * math.pi)
    c.set_source_rgb(1, 1, 1)
    c.fill()
    # stitches (two curved seams)
    c.set_source_rgb(*RED)
    c.set_line_width(9)
    for side in (-1, 1):
        c.save()
        c.arc(cx + side * 175, cy, 120, math.radians(150 if side == 1 else -30),
              math.radians(210 if side == 1 else 30))
        c.stroke()
        c.restore()
        for i in range(-3, 4):
            ang = math.radians((180 if side == 1 else 0) + i * 9)
            x = cx + side * 175 + 120 * math.cos(ang)
            y = cy + 120 * math.sin(ang)
            c.set_line_width(7)
            c.move_to(x - 12, y - 6 + side * 0)
            c.line_to(x + 12, y + 6)
            c.stroke()
    s.write_to_png(path)


draw(512, "public/icons/icon-512.png")
draw(192, "public/icons/icon-192.png")
draw(512, "public/icons/maskable-512.png", maskable=True)
draw(180, "public/icons/apple-touch-icon.png")
draw(64, "public/favicon.png", rounded=True)
print("icons done")
