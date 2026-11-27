"""Ночной гуль — настольное приложение (Python + Eel).

Eel поднимает игру на локальном сервере и открывает её в отдельном окне
Chrome или Edge без адресной строки. Закрыл окно — приложение закрылось.
Собрать .exe: запусти build.bat (подробно — в файле КАК_СОБРАТЬ.txt).
Если .exe лежит в папке игры (или в desktop/ внутри неё), он берёт свежие файлы игры оттуда.
"""
import os
import socket
import sys

import eel

PORT = 8777          # постоянный порт: от него зависит, где браузер хранит прогресс игры
WEB_FOLDER = 'web'   # сюда prepare.py копирует файлы игры (копия внутри .exe)


def live_game_folder():
    """Если .exe (или main.py) лежит внутри папки с игрой — берём файлы прямо оттуда,
    тогда обновления игры видны сразу, без пересборки. Иначе — копия внутри .exe."""
    base = os.path.dirname(sys.executable if getattr(sys, 'frozen', False) else os.path.abspath(__file__))
    up = base
    for _ in range(3):   # сам, desktop/, desktop/dist/
        if os.path.basename(up) != 'web' and os.path.isfile(os.path.join(up, 'index.html')) and os.path.isfile(os.path.join(up, 'js', 'game.js')):
            return up
        up = os.path.dirname(up)
    return None


def port_is_free(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        return s.connect_ex(('127.0.0.1', port)) != 0


def message(text: str) -> None:
    """Окно с сообщением (в .exe без консоли print не видно)."""
    try:
        import ctypes
        ctypes.windll.user32.MessageBoxW(0, text, 'Ночной гуль', 0x40)
    except Exception:
        print(text)


def main() -> None:
    if not port_is_free(PORT):
        message('Игра уже запущена — посмотри на панели задач.')
        return

    # .html сканируем на eel-функции, большие .js (three.min.js) — нет, так быстрее
    eel.init(live_game_folder() or WEB_FOLDER, allowed_extensions=['.html'])

    args = [
        '--disable-http-cache',
        '--autoplay-policy=no-user-gesture-required',   # музыка босса без лишнего клика
        '--start-maximized',
    ]
    # сначала Chrome, если его нет — Edge (он есть в любой Windows 10/11), потом обычный браузер
    for mode in ('chrome', 'edge', 'default'):
        try:
            eel.start('index.html', mode=mode, port=PORT, size=(1280, 800),
                      cmdline_args=args, shutdown_delay=4.0)
            return
        except EnvironmentError:
            continue
    message('Не нашёл ни Chrome, ни Edge. Установи один из них и запусти игру снова.')


if __name__ == '__main__':
    try:
        main()
    except (SystemExit, KeyboardInterrupt):
        pass
    except Exception as e:   # чтобы ошибка не терялась молча
        message('Ошибка запуска: %s' % e)
        sys.exit(1)
