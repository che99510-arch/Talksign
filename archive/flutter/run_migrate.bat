@echo off
cd /d c:\Users\mike\Desktop\Talksign\tokSign\backend
python manage.py migrate
echo EXIT CODE: %ERRORLEVEL%
pause
