"""Draws the large app-store icon and splash images in assets/, matching site/icons.

Run: python3 scripts/native_icons.py, then: npx @capacitor/assets generate
(that copies them into the Android and iPhone projects in every size they need).
"""
from PIL import Image, ImageDraw

NAVY, ICE, BLUE, GOLD = '#14213d', '#f6f3ec', '#28508f', '#e3ab2f'


def rink(d, cx, cy, s):
    # s = 1 draws the rink at the size it has in the 512px maskable icon.
    def b(x0, y0, x1, y1):
        return [cx + x0 * s, cy + y0 * s, cx + x1 * s, cy + y1 * s]
    d.rounded_rectangle(b(-154, -128, 154, 128), radius=104 * s, fill=ICE)
    for x in (-69, 52):
        d.rectangle(b(x, -128, x + 18, 128), fill=BLUE)
    d.rectangle(b(-9, -128, 9, 128), fill=GOLD)
    d.ellipse(b(-51, -51, 51, 51), outline=BLUE, width=round(12 * s))
    d.ellipse(b(-14, -14, 14, 14), fill=NAVY)


def draw(size, rink_scale, bg=NAVY, transparent=False):
    k = 4  # draw big, then shrink, for smooth edges
    im = Image.new('RGBA', (size * k, size * k), (0, 0, 0, 0) if transparent else bg)
    rink(ImageDraw.Draw(im), size * k / 2, size * k / 2, rink_scale * k)
    return im.resize((size, size), Image.LANCZOS)


if __name__ == '__main__':
    draw(1024, 2.0).convert('RGB').save('assets/icon-only.png')
    draw(1024, 2.0, transparent=True).save('assets/icon-foreground.png')
    Image.new('RGB', (1024, 1024), NAVY).save('assets/icon-background.png')
    draw(2732, 2.2).convert('RGB').save('assets/splash.png')
    draw(2732, 2.2).convert('RGB').save('assets/splash-dark.png')
