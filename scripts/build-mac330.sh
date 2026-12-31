#!/bin/bash
set -euo pipefail
[[ $(uname -s) == Darwin && $(uname -m) == arm64 ]]
base=$PWD
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
cd "$temp"
curl -fLsS --retry 3 https://github.com/dannysingh1013-ops/pixelforge/releases/download/v3.3.0/Pixelforge.Setup.3.3.0.exe -o setup.exe
echo "291e605cb7666d0baacdd39bfc18e5a91ac7ba6d1793432ea86f2266778164f3  setup.exe" | shasum -a 256 -c -
npm install --no-audit --no-fund @electron/asar@4 7zip-bin@5.2.0 electron@39 @electron/packager@19
z=$(node -p "require('7zip-bin').path7za")
chmod +x "$z"
"$z" x setup.exe 'resources/*' -y
node_modules/.bin/asar extract resources/app.asar app
rm -rf app/node_modules app/vendor/oxipng/{win,linux} resources/video-ai/ffmpeg
cp -R resources/media app/media
mkdir -p resources/video-ai/ffmpeg
export HOMEBREW_NO_AUTO_UPDATE=1
brew install libvpx opus zimg pkgconf
mkdir -p "$temp/deps/lib/pkgconfig"
for lib in libvpx opus zimg; do
  d=$(brew --prefix "$lib")
  cp "$d"/lib/*.a deps/lib/
  for pc in "$d"/lib/pkgconfig/*.pc; do
    sed "s|^libdir=.*|libdir=$temp/deps/lib|" "$pc" >"deps/lib/pkgconfig/$(basename "$pc")"
  done
done
export PKG_CONFIG_PATH="$temp/deps/lib/pkgconfig"
curl -fsSL --retry 3 https://ffmpeg.org/releases/ffmpeg-8.0.1.tar.xz -o ffmpeg.tar.xz
echo '05ee0b03119b45c0bdb4df654b96802e909e0a752f72e4fe3794f487229e5a41  ffmpeg.tar.xz' | shasum -a 256 -c -
tar xf ffmpeg.tar.xz
ff="$temp/resources/video-ai/ffmpeg"
(
 cd ffmpeg-8.0.1
 ./configure --disable-autodetect --disable-doc --disable-debug --disable-network --disable-ffplay --enable-shared --disable-static --disable-gpl --disable-nonfree --enable-zlib --enable-libvpx --enable-libopus --enable-libzimg --extra-libs=-lc++ --install-name-dir=@loader_path --prefix="$temp/ffinstall"
 make -j4 >buildlog
 make install >installlog
 cp COPYING.LGPLv2.1 LICENSE.md "$ff/"
)
cp ffinstall/bin/{ffmpeg,ffprobe} "$ff/"
for lib in ffinstall/lib/*.dylib; do
  name=$(basename "$(otool -D "$lib" | tail -1)")
  cp -L "$lib" "$ff/$name"
done
for bin in "$ff"/*;do
 if file "$bin"|grep -q Mach-O; then
  if otool -L "$bin"|grep -E '/opt/homebrew|/Users/'; then exit 1; fi
  codesign -fs - "$bin"
 fi
done
"$ff/ffmpeg" -version
"$ff/ffmpeg" -f lavfi -i testsrc2=s=128x128:d=1 -f lavfi -i sine=duration=1 -c:v libvpx-vp9 -c:a libopus test.webm
"$ff/ffprobe" -v error -show_format test.webm
cp ffmpeg.tar.xz "$ff/ffmpeg-8.0.1.tar.xz"
cp "$base/scripts/build-mac330.sh" "$ff/build-instructions.txt"
for lib in libvpx opus zimg; do
  root=$(brew --prefix "$lib")
  find "$root/" -maxdepth 1 -type f \( -iname 'license*' -o -iname 'copying*' -o -iname 'patents*' \) -exec sh -c 'cp "$1" "$2/$3-$(basename "$1")"' _ {} "$ff" "$lib" \;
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
