#!/bin/sh
# Builds the portable Windows version, dist/GameNight.exe, from this app (the folder above).
# Needs only Go 1.24+; no network. Run from anywhere: sh windows/build.sh
set -e
cd "$(dirname "$0")"
rm -rf app && mkdir app
cp -r ../server.js ../games ../bots ../public app/
rm -f app/games/rummy.js app/bots/rummy.js app/public/games/rummy.js app/public/games/rummy-rules.js
mkdir -p dist
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o dist/GameNight.exe .
rm -rf app
ls -l dist/GameNight.exe
