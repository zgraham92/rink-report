"""Draws every copy of the app icon from one drawing: site/icons, plus the large icon and splash images in assets/.

Run: pip install resvg-py pillow, then python3 scripts/native_icons.py, then
npx @capacitor/assets generate --android --ios --iconBackgroundColor '#2a5294' --iconBackgroundColorDark '#2a5294' \
  --splashBackgroundColor '#14213d' --splashBackgroundColorDark '#14213d'
(that copies assets/ into the Android and iPhone projects in every size they need).
The logo in the header is the same drawing, with outlines, in site/index.html: change both together.
"""
import io

import resvg_py
from PIL import Image

NAVY, ICE, BLUE, GOLD, RED = '#14213d', '#f6f3ec', '#2a5294', '#e3ab2f', '#c8332e'

# "Spot on the ice", on a 512 square: a level rink seen from above and in front, with a map pin dropped on centre ice.
# The owner asked for the rink to be perfectly horizontal.
MARK = f'''<g transform="translate(256 315) scale(1 .8)">
<rect x="-206" y="-108" width="412" height="244" rx="104" fill="{NAVY}"/>
<rect x="-206" y="-122" width="412" height="244" rx="104" fill="{ICE}"/>
<path d="M-86 -122V122M86 -122V122" stroke="{BLUE}" stroke-width="22"/>
<path d="M0 -122V122" stroke="{RED}" stroke-width="22"/>
<circle r="60" fill="{ICE}" stroke="{BLUE}" stroke-width="18"/></g>
<g transform="translate(256 315) scale(.9) translate(-256 -346)"><path fill="{GOLD}" d="M256 44C188 44 138 94 138 158C138 236 220 284 256 346C292 284 374 236 374 158C374 94 324 44 256 44Z"/>
<circle cx="256" cy="160" r="52" fill="{NAVY}"/></g>'''


def draw(size, scale=1.0, bg=BLUE, radius=0):
    # The mark is a little high in its square, so it is centred on its own middle (256, 234).
    place = f'<g transform="translate(256 256) scale({scale}) translate(-256 -234)">{MARK}</g>'
    back = f'<rect width="512" height="512" rx="{radius}" fill="{bg}"/>' if bg else ''
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">{back}{place}</svg>'
    return Image.open(io.BytesIO(bytes(resvg_py.svg_to_bytes(svg_string=svg, width=size, height=size))))


if __name__ == '__main__':
    draw(192, radius=104).save('site/icons/icon-192.png')
    draw(512, radius=104).save('site/icons/icon-512.png')
    # Phones cut these two to their own shape. Android may cut to a circle, so the rink is smaller there.
    draw(180).convert('RGB').save('site/icons/apple-touch-icon.png')
    draw(512, 0.74).convert('RGB').save('site/icons/icon-maskable-512.png')
    draw(1024).convert('RGB').save('assets/icon-only.png')
    draw(1024, 0.8, bg=None).save('assets/icon-foreground.png')
    Image.new('RGB', (1024, 1024), BLUE).save('assets/icon-background.png')
    draw(2732, 0.3, bg=NAVY).convert('RGB').save('assets/splash.png')
    draw(2732, 0.3, bg=NAVY).convert('RGB').save('assets/splash-dark.png')
