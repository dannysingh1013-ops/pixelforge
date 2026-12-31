#!/bin/bash
set -euo pipefail
[[ $(uname -s) == Darwin && $(uname -m) == arm64 ]]
base=$PWD
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
cd "$temp"
curl -fLsS --retry 3 https://github.com/dannysingh1013-ops/pixelforge/releases/download/v3.3.0/Pixelforge.Setup.3.3.0.exe -o setup.exe
echo "291e605cb7666d0baacdd39bfc18e5a91ac7ba6d1793432ea86f2266778164f3  setup.exe" | shasum -a 256 -c -
npm install --no-audit --no-fund @electron/asar@4 7zip-bin@5.2.0 electron@39 @electron/packager@19 @ffmpeg-installer/darwin-arm64 @ffprobe-installer/darwin-arm64
z=$(node -p "require('7zip-bin').path7za")
chmod +x "$z"
"$z" x setup.exe 'resources/*' -y
node_modules/.bin/asar extract resources/app.asar app
rm -rf app/node_modules app/vendor/oxipng/{win,linux} resources/video-ai/ffmpeg
cp -R resources/media app/media
mkdir -p resources/video-ai/ffmpeg
for bin in ffmpeg ffprobe; do
  src=node_modules/@$bin-installer/darwin-arm64/$bin
  cp "$src" resources/video-ai/ffmpeg/
  chmod +x resources/video-ai/ffmpeg/$bin
  resources/video-ai/ffmpeg/$bin -version
done
HOMEBREW_NO_AUTO_UPDATE=1 brew install oxipng
cp "$(command -v oxipng)" app/vendor/oxipng/macos/oxipng
chmod +x app/vendor/oxipng/macos/oxipng
if otool -L app/vendor/oxipng/macos/oxipng | grep -q /opt/homebrew; then echo 'Need standalone oxipng'; exit 1; fi
(cd app; npm install --ignore-scripts --include=optional --no-audit --no-fund --save-exact sharp@0.35.3 onnxruntime-node@1.20.1 image-q@4.0.0 fast-png@8.0.0 @jsquash/oxipng@2.3.0
node -e "require('sharp');require('onnxruntime-node');if(require('./package.json').version!=='3.3.0')process.exit(1)")
node_modules/.bin/electron-packager app PixelForge --platform=darwin --arch=arm64 --electron-version="$(node -p "require('electron/package.json').version")" --icon="$base/desktop/electron.icns" --app-bundle-id=com.pixelforge.app --out=dist --no-prune
bundle=dist/PixelForge-darwin-arm64/PixelForge.app
cp -R resources/{models,matting-ai-models,studio,media,video-ai} "$bundle/Contents/Resources/"
codesign --force --deep --sign - "$bundle"
codesign --verify --deep --strict "$bundle"
"$bundle/Contents/MacOS/PixelForge" >run.log 2>&1 &
pid=$!
sleep 12
kill -0 "$pid"
kill "$pid"
if grep -Ei 'uncaught exception|cannot find module|error launching app' run.log; then exit 1; fi
mkdir disk
mv "$bundle" disk/
ln -s /Applications disk/Applications
hdiutil create -imagekey zlib-level=2 -srcfolder disk -volname 'PixelForge' -format UDZO "$base/PixelForge-3.3.0-arm64.dmg"
hdiutil verify "$base/PixelForge-3.3.0-arm64.dmg"
