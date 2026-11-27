@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo === Ночной гуль: сборка приложения для ПК ===
echo.
where python >nul 2>nul
if errorlevel 1 (
  echo Python не найден. Установи его с https://www.python.org/downloads/
  echo При установке поставь галочку "Add python.exe to PATH", потом запусти build.bat снова.
  pause
  exit /b 1
)
echo Ставлю библиотеки eel и pyinstaller...
python -m pip install --upgrade eel pyinstaller
if errorlevel 1 (
  echo Не получилось поставить библиотеки. Проверь интернет.
  pause
  exit /b 1
)
echo.
echo Собираю NightGhoul.exe, это займёт минуту-две...
python build.py
if errorlevel 1 (
  echo Сборка не удалась, пришли мне текст ошибки выше.
  pause
  exit /b 1
)
echo.
echo Готово! Игра лежит здесь: %~dp0dist\NightGhoul.exe
explorer "%~dp0dist"
pause
