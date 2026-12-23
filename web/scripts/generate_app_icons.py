"""Resize the approved source artwork into Android and web icon resources."""
from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
source = root / 'resources' / 'barberia-icon-source.png'
image = Image.open(source).convert('RGB')
res = root / 'android' / 'app' / 'src' / 'main' / 'res'
background = '#171513'

for density, size, foreground_size in [
    ('mdpi', 48, 108), ('hdpi', 72, 162), ('xhdpi', 96, 216),
    ('xxhdpi', 144, 324), ('xxxhdpi', 192, 432),
]:
    target = res / f'mipmap-{density}'
    target.mkdir(parents=True, exist_ok=True)
    square = image.resize((size, size), Image.Resampling.LANCZOS)
    square.save(target / 'ic_launcher.png')
    round_icon = square.convert('RGBA')
    mask = Image.new('L', (size, size), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, size - 1, size - 1), fill=255)
    round_icon.putalpha(mask)
    round_icon.save(target / 'ic_launcher_round.png')
    # Android crops the outer adaptive canvas. Inset the complete artwork so
    # its scissors and calendar survive both circular and squircle masks.
    foreground = Image.new('RGB', (foreground_size, foreground_size), background)
    inset_size = round(foreground_size * 0.76)
    inset = image.resize((inset_size, inset_size), Image.Resampling.LANCZOS)
    offset = (foreground_size - inset_size) // 2
    foreground.paste(inset, (offset, offset))
    foreground.save(target / 'ic_launcher_foreground.png')

public = root / 'public'
public.mkdir(exist_ok=True)
for name, size in [('app-icon.png', 512), ('favicon.png', 64), ('apple-touch-icon.png', 180)]:
    image.resize((size, size), Image.Resampling.LANCZOS).save(public / name)

print('Generated 15 Android icons and 3 web icons.')
