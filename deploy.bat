@echo off
cd /d "%~dp0"
echo Staging all updated Silent Key production files...
git add -A
git commit -m "Silent Key v11.2.3 production update (E2EE, unified chat info button, mobile ad showcase, 1-tap themes)"
echo Pushing to GitHub...
git push origin main
echo Done! Cloudflare Pages is now deploying your update.
pause
