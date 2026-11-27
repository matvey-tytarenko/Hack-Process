@echo off
chcp 65001 >nul
cd /d "%~dp0"
python -m pip install --upgrade eel >nul
python prepare.py
python main.py
