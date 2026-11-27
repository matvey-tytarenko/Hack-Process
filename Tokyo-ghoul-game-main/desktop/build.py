"""Собирает NightGhoul.exe через PyInstaller (один файл, без консоли)."""
import os
import subprocess
import sys

import eel

HERE = os.path.dirname(os.path.abspath(__file__))
os.chdir(HERE)

subprocess.check_call([sys.executable, 'prepare.py'])

eel_js = os.path.join(os.path.dirname(eel.__file__), 'eel.js')
sep = os.pathsep   # ; на Windows
args = [
    'main.py',
    '--noconfirm', '--clean',
    '--onefile', '--windowed',
    '--name', 'NightGhoul',
    '--icon', 'icon.ico',
    '--hidden-import', 'bottle_websocket',
    '--add-data', eel_js + sep + 'eel',
    '--add-data', 'web' + sep + 'web',
]
import PyInstaller.__main__ as pyi
pyi.run(args)
exe = os.path.join(HERE, 'dist', 'NightGhoul.exe')
# кладём копию в папку игры download/ — на неё ведёт кнопка «Скачать игру для ПК» на сайте
if os.path.exists(exe):
    import shutil
    dl = os.path.join(os.path.dirname(HERE), 'download')
    os.makedirs(dl, exist_ok=True)
    shutil.copy2(exe, os.path.join(dl, 'NightGhoul.exe'))
    print('Копия для сайта: ' + os.path.join(dl, 'NightGhoul.exe'))
print('\nГотово! Файл игры: ' + exe)
