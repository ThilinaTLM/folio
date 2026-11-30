#!/bin/sh
# Install the folio CLI from the latest `cli-v*` GitHub release into ~/.local/bin (or $FOLIO_INSTALL_DIR).
#   curl -fsSL https://raw.githubusercontent.com/ThilinaTLM/folio/main/cli/install.sh | sh
# Env: FOLIO_REPO=owner/name, FOLIO_VERSION=0.1.0 (default: latest), FOLIO_INSTALL_DIR.
set -eu

REPO="${FOLIO_REPO:-ThilinaTLM/folio}"
DIR="${FOLIO_INSTALL_DIR:-$HOME/.local/bin}"

fail() { echo "install.sh: $*" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || fail "$1 is required"; }
need curl
need tar

case "$(uname -s)" in
  Linux) os=linux ;;
  Darwin) os=darwin ;;
  *) fail "unsupported OS $(uname -s); on Windows download the zip from the releases page" ;;
esac
case "$(uname -m)" in
  x86_64 | amd64) arch=x64 ;;
  arm64 | aarch64) arch=arm64 ;;
  *) fail "unsupported architecture $(uname -m)" ;;
esac
id="$os-$arch"
archive="folio-$id.tar.gz"

if [ -n "${FOLIO_VERSION:-}" ]; then
  tag="cli-v${FOLIO_VERSION#cli-v}"
else
  tag=$(curl -fsSL "https://api.github.com/repos/$REPO/releases?per_page=30" |
    grep -o '"tag_name": *"cli-v[^"]*"' | head -n 1 | sed 's/.*"\(cli-v[^"]*\)"/\1/') ||
    true
  [ -n "$tag" ] || fail "no cli-v* release found in $REPO"
fi

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
base="https://github.com/$REPO/releases/download/$tag"
echo "Downloading $archive ($tag)"
curl -fsSL -o "$tmp/$archive" "$base/$archive" || fail "download failed: $base/$archive"
curl -fsSL -o "$tmp/SHA256SUMS" "$base/SHA256SUMS" || fail "download failed: $base/SHA256SUMS"

expected=$(grep " \*\?$archive\$" "$tmp/SHA256SUMS" | head -n 1 | cut -d ' ' -f 1)
[ -n "$expected" ] || fail "SHA256SUMS has no entry for $archive"
if command -v sha256sum >/dev/null 2>&1; then
  actual=$(sha256sum "$tmp/$archive" | cut -d ' ' -f 1)
elif command -v shasum >/dev/null 2>&1; then
  actual=$(shasum -a 256 "$tmp/$archive" | cut -d ' ' -f 1)
else
  fail "sha256sum or shasum is required to verify the download"
fi
[ "$expected" = "$actual" ] || fail "checksum mismatch for $archive: refusing to install"

tar -xzf "$tmp/$archive" -C "$tmp"
mkdir -p "$DIR"
mv "$tmp/folio" "$DIR/folio.new"
chmod 755 "$DIR/folio.new"
mv "$DIR/folio.new" "$DIR/folio"
echo "Installed $DIR/folio"
case ":$PATH:" in *":$DIR:"*) ;; *) echo "Add $DIR to your PATH to use it." ;; esac
"$DIR/folio" --version
