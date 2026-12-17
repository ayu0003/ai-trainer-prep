@echo off
chcp 65001 >nul
title AI 训练师三级备考工作台 · 局域网服务
node "%~dp0serve-lan.js"
if errorlevel 1 pause
