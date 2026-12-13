# Подставляет иконку игры (лиса) в Android-проект вместо стандартной иконки Capacitor.
# Берёт icon-512.png (обычная) и icon-512-maskable.png (с запасом по краям для адаптивной иконки).
import os
from PIL import Image, ImageDraw

res = 'android/app/src/main/res'
full = Image.open('www/icon-512.png').convert('RGBA')
safe = Image.open('www/icon-512-maskable.png').convert('RGBA')

# старые телефоны (до Android 8): квадратная и круглая иконки
for d, s in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    folder = f'{res}/mipmap-{d}'
    os.makedirs(folder, exist_ok=True)
    sq = full.resize((s, s), Image.LANCZOS)
    sq.save(f'{folder}/ic_launcher.png')
    mask = Image.new('L', (s * 4, s * 4), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, s * 4 - 1, s * 4 - 1), fill=255)
    mask = mask.resize((s, s), Image.LANCZOS)
    rd = sq.copy(); rd.putalpha(mask)
    rd.save(f'{folder}/ic_launcher_round.png')

# Android 8+: адаптивная иконка (чёрный фон + лиса с запасом по краям, лаунчер сам вырежет форму)
for d, s in {'mdpi': 108, 'hdpi': 162, 'xhdpi': 216, 'xxhdpi': 324, 'xxxhdpi': 432}.items():
    safe.resize((s, s), Image.LANCZOS).save(f'{res}/mipmap-{d}/ic_launcher_foreground.png')
os.makedirs(f'{res}/mipmap-anydpi-v26', exist_ok=True)
xml = ('<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n'
       '  <background android:drawable="@color/ic_launcher_background"/>\n'
       '  <foreground android:drawable="@mipmap/ic_launcher_foreground"/>\n</adaptive-icon>\n')
for n in ('ic_launcher.xml', 'ic_launcher_round.xml'):
    open(f'{res}/mipmap-anydpi-v26/{n}', 'w', encoding='utf-8').write(xml)
os.makedirs(f'{res}/values', exist_ok=True)
open(f'{res}/values/ic_launcher_background.xml', 'w', encoding='utf-8').write(
    '<?xml version="1.0" encoding="utf-8"?>\n<resources>\n  <color name="ic_launcher_background">#000000</color>\n</resources>\n')
print('icons ok')
