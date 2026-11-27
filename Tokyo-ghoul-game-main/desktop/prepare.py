"""Копирует свежие файлы игры из папки выше в desktop/web и подключает eel.js.
Запускается автоматически из build.bat, но можно и вручную: python prepare.py"""
import os
import shutil

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.dirname(HERE)              # папка с игрой (на уровень выше desktop)
WEB = os.path.join(HERE, 'web')

FILES = ['index.html', 'manifest.webmanifest', 'sw.js']
DIRS = ['css', 'js', 'audio', os.path.join('assets', 'icons'), os.path.join('assets', 'story')]
SINGLE = [os.path.join('assets', f) for f in ('sprites.png', 'juuzou.png', 'arima.png', 'ayato.png', 'haise.png', 'nishiki.png', 'mado.png', 'shinohara.png')]


def main() -> None:
    if not os.path.exists(os.path.join(GAME, 'index.html')):
        raise SystemExit('Не нашёл index.html в ' + GAME + ' — папка desktop должна лежать внутри папки игры.')
    if os.path.exists(WEB):
        shutil.rmtree(WEB)
    os.makedirs(WEB)
    for f in FILES + SINGLE:
        src = os.path.join(GAME, f)
        if os.path.exists(src):
            os.makedirs(os.path.dirname(os.path.join(WEB, f)) or WEB, exist_ok=True)
            shutil.copy2(src, os.path.join(WEB, f))
    for d in DIRS:
        src = os.path.join(GAME, d)
        if os.path.isdir(src):
            shutil.copytree(src, os.path.join(WEB, d))
    # eel.js нужен, чтобы приложение узнало, что окно закрыли, и завершилось
    idx = os.path.join(WEB, 'index.html')
    with open(idx, encoding='utf-8') as fh:
        html = fh.read()
    if '/eel.js' not in html:
        html = html.replace('<script src="js/i18n.js"></script>', '<script src="/eel.js"></script>\n<script src="js/i18n.js"></script>', 1)
        with open(idx, 'w', encoding='utf-8') as fh:
            fh.write(html)
    n = sum(len(fs) for _, _, fs in os.walk(WEB))
    print('Готово: скопировано файлов игры —', n)


if __name__ == '__main__':
    main()
