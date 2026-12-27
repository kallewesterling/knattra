#!/usr/bin/env bash
# Makes the Mac download: signed with a Developer ID and notarized by Apple. For a Mac with that certificate, and Xcode
# signed in to the same team. Check out the release's tag first; the script installs the packages. It asks for no password
# or key. The files end up in release/: Knattra.dmg to download, and Knattra.zip with latest-mac.yml, which installed apps
# update themselves from.
set -euo pipefail
cd "$(dirname "$0")/.."
[[ -z $(git status --porcelain) ]] || { echo "Commit first: the download must be made from a commit." >&2; exit 1; }
team=$(security find-identity -v -p codesigning | sed -n 's/.*"Developer ID Application: .*(\([A-Z0-9]*\))"/\1/p' | head -1)
[[ $team ]] || { echo "There is no Developer ID certificate here." >&2; exit 1; }
version=$(node -p 'require("./package.json").version')
git tag --points-at HEAD | grep -qxF "v$version" || { echo "Check out the tag v$version first: the download must be made from it." >&2; exit 1; }
work=release/notarize archive=release/notarize/Knattra.xcarchive

# What an earlier build left is not in Git, and would be signed too. No package may run a script of its own on this computer.
rm -rf release dist lock/macos/knattra-lock lock/macos/knattra-lock-* lock/windows/knattra-lock.exe
npm ci --ignore-scripts
npm run build
npx electron-builder --mac dir --universal --publish never
app=release/mac-universal/Knattra.app
codesign --verify --deep --strict "$app"
[[ -f $app/Contents/Resources/app-update.yml ]] || { echo "It would never find a newer version." >&2; exit 1; }

# Xcode sends archives of its own kind, so the app is wrapped in one.
mkdir -p "$archive/Products/Applications"
cp -R "$app" "$archive/Products/Applications/"
plutil -create xml1 "$archive/Info.plist"
put() { plutil -insert "$1" "-$2" "$3" "$archive/Info.plist"; }
put ArchiveVersion integer 2
put CreationDate date "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
put Name string Knattra
put SchemeName string Knattra
plutil -insert ApplicationProperties -dictionary "$archive/Info.plist"
put ApplicationProperties.ApplicationPath string Applications/Knattra.app
put ApplicationProperties.CFBundleIdentifier string nu.westerling.knattra
put ApplicationProperties.CFBundleShortVersionString string "$version"
put ApplicationProperties.CFBundleVersion string "$version"
put ApplicationProperties.Team string "$team"
plutil -create xml1 "$work/options.plist"
for pair in method=developer-id destination=upload signingStyle=manual "signingCertificate=Developer ID Application" "teamID=$team"; do
  plutil -insert "${pair%%=*}" -string "${pair#*=}" "$work/options.plist"
done
echo "Sending it to Apple..."
xcodebuild -exportArchive -archivePath "$archive" -exportOptionsPlist "$work/options.plist" -exportPath "$work/sent" >"$work/send.log" 2>&1 ||
  { tail -20 "$work/send.log" >&2; exit 1; }
echo "Waiting for Apple's answer, mostly a few minutes..."
for ((i = 0; i < 60; i++)); do
  xcodebuild -exportNotarizedApp -archivePath "$archive" -exportPath "$work/back" >"$work/back.log" 2>&1 && break
  sleep 20
done
ready=$work/back/Knattra.app
xcrun stapler validate "$ready"
spctl --assess --type execute --verbose "$ready"

npx electron-builder --mac dmg zip --universal --publish never --prepackaged "$ready"
echo "Made from $(git rev-parse --short HEAD):"
(cd release && shasum -a 256 Knattra.dmg Knattra.zip)
