@echo off
rem Opens the console on this computer. It uses sample data.
title CheapSeek console
cd /d "%~dp0"
node scripts\console.mjs start --open
if errorlevel 1 pause
