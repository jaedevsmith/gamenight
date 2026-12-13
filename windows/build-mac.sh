#!/bin/sh
# Builds the macOS version, dist/mac/Game Night/, from this app (the folder above).
# Needs Go 1.24+. Pass a Node.js darwin .tar.gz (checked against nodejs.org's SHASUMS256.txt first)
# to bundle Node so the Mac never has to download it:  sh windows/build-mac.sh node-v26.15.0-darwin-arm64.tar.gz
# Without one, the app downloads Node.js from nodejs.org on its first run.
set -e
cd "$(dirname "$0")"
NODE_TGZ="$1"
ARCH="${GOARCH:-arm64}"
rm -rf app && mkdir app
cp -r ../server.js ../games ../bots ../public app/
rm -f app/games/rummy.js app/bots/rummy.js app/public/games/rummy.js app/public/games/rummy-rules.js
OUT="dist/mac/Game Night"
rm -rf "$OUT" && mkdir -p "$OUT/GameNight-files/node"
# The Go linker signs darwin/arm64 binaries ad hoc, which Apple silicon requires to run them.
GOOS=darwin GOARCH="$ARCH" CGO_ENABLED=0 go build -trimpath -ldflags "-s -w" -o "$OUT/GameNight" .
rm -rf app
if [ -n "$NODE_TGZ" ]; then
  top=$(tar -tzf "$NODE_TGZ" | head -1 | cut -d/ -f1)
  tar -xzf "$NODE_TGZ" -C "$OUT/GameNight-files/node" --strip-components=2 "$top/bin/node"
  tar -xzf "$NODE_TGZ" -O "$top/LICENSE" > "$OUT/GameNight-files/node/LICENSE"
  echo "$top" | sed 's/^node-//' > "$OUT/GameNight-files/node/VERSION.txt"
  chmod 755 "$OUT/GameNight-files/node/node"
fi
cat > "$OUT/Start Game Night.command" <<'CMD'
#!/bin/sh
# Double-click to start Game Night. Close this window (or press Ctrl+C) to stop it.
cd "$(dirname "$0")" && exec ./GameNight "$@"
CMD
chmod 755 "$OUT/Start Game Night.command" "$OUT/GameNight"
if [ "$ARCH" = "arm64" ]; then CHIP="Macs with Apple silicon (M1 or newer)"; else CHIP="Intel Macs"; fi
sed "s/__CHIP__/$CHIP/" "Read me (Mac).txt" > "$OUT/Read me.txt"
ls -lR "dist/mac"
