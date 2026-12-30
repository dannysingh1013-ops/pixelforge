#!/bin/bash
# Run on a Mac with the release team's Developer ID Application identity.
set -euo pipefail
[[ $(uname -s) == Darwin ]] || { echo 'Requires macOS and Xcode tools.' >&2; exit 1; }
: "${APPLE_TEAM_ID:?Set the Apple Developer team ID}"
: "${NOTARY_PROFILE:?Set a notarytool keychain profile name}"
: "${SIGN_IDENTITY:?Set the full Developer ID Application certificate name}"
[[ $SIGN_IDENTITY == "Developer ID Application: "* && $SIGN_IDENTITY == *"($APPLE_TEAM_ID)" ]] || exit 1
src="${1:?Pass the hardened, signed .app path}"
version="${2:?Pass the expected release version}"
[[ -d "$src/Contents" && "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || exit 1
actual=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$src/Contents/Info.plist")
[[ $actual == "$version" ]] || { echo "Expected $version, got $actual" >&2; exit 1; }
codesign --verify --deep --strict --verbose=2 "$src"
info=$(codesign -dv --verbose=4 "$src" 2>&1)
grep -Fqx "TeamIdentifier=$APPLE_TEAM_ID" <<<"$info"
grep -Fqx "Authority=$SIGN_IDENTITY" <<<"$info"
grep -q 'flags=.*runtime' <<<"$info"
out="$PWD/PixelForge-$version-notarized.dmg"
[[ ! -e $out ]] || { echo 'Output already exists.' >&2; exit 1; }
work=$(mktemp -d)
trap 'rm -r "$work"' EXIT
mkdir "$work/dist"
app="$work/dist/PixelForge.app"
ditto "$src" "$app"
ditto -c -k --keepParent "$app" "$work/app.zip"
notarize() {
  local status
  status=$(xcrun notarytool submit "$1" --keychain-profile "$NOTARY_PROFILE" --wait --output-format plist | plutil -extract status raw -)
  [[ "$status" == Accepted ]] || { echo "Apple status: $status" >&2; exit 1; }
}
notarize "$work/app.zip"
xcrun stapler staple "$app"
xcrun stapler validate "$app"
spctl --assess --type execute --verbose "$app"
ln -s /Applications "$work/dist/Applications"
hdiutil create -srcfolder "$work/dist" -volname PixelForge -format UDZO "$work/package.dmg"
codesign --timestamp --sign "$SIGN_IDENTITY" "$work/package.dmg"
notarize "$work/package.dmg"
xcrun stapler staple "$work/package.dmg"
xcrun stapler validate "$work/package.dmg"
spctl --assess --type open --context context:primary-signature --verbose "$work/package.dmg"
mv "$work/package.dmg" "$out"
shasum -a 256 "$out"
