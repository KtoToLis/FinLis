# Подставляет иконку игры в Android-проект (вместо стандартной иконки Capacitor).
import os, shutil
from PIL import Image
src = Image.open('www/icon-512.png').convert('RGBA')
res = 'android/app/src/main/res'
for d, s in {'mdpi': 48, 'hdpi': 72, 'xhdpi': 96, 'xxhdpi': 144, 'xxxhdpi': 192}.items():
    for name in ('ic_launcher.png', 'ic_launcher_round.png'):
        src.resize((s, s), Image.LANCZOS).save(f'{res}/mipmap-{d}/{name}')
shutil.rmtree(f'{res}/mipmap-anydpi-v26', ignore_errors=True)
print('icons ok')
