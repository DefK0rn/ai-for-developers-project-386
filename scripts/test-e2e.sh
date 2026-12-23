#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/../frontend"

# Playwright's Chromium needs a few system libraries that are not always
# installed on minimal Linux environments. CI installs them with
# `playwright install --with-deps`, but locally we can unpack the Ubuntu
# packages into the user cache without requiring root privileges.
if [ "$(uname -s)" = "Linux" ] && command -v ldconfig >/dev/null 2>&1; then
  missing_libs=0
  for lib in libnspr4.so libnss3.so libasound.so.2; do
    if ! ldconfig -p 2>/dev/null | grep -q "$lib"; then
      missing_libs=1
      break
    fi
  done

  if [ "$missing_libs" -eq 1 ] && command -v apt-get >/dev/null 2>&1 && command -v dpkg-deb >/dev/null 2>&1; then
    libs_root="${XDG_CACHE_HOME:-$HOME/.cache}/calendar-booking-playwright-libs"
    lib_dir="$libs_root/usr/lib/x86_64-linux-gnu"
    if [ ! -f "$lib_dir/libnspr4.so" ] || [ ! -f "$lib_dir/libnss3.so" ] || [ ! -f "$lib_dir/libasound.so.2" ]; then
      echo "Downloading missing Playwright browser libraries into $libs_root" >&2
      tmp_dir="$(mktemp -d)"
      trap 'rm -rf "$tmp_dir"' EXIT
      (
        cd "$tmp_dir"
        apt-get download libnspr4 libnss3 libasound2t64
      )
      for package in "$tmp_dir"/*.deb; do
        dpkg-deb -x "$package" "$libs_root"
      done
    fi
    export LD_LIBRARY_PATH="$lib_dir${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
  fi
fi

exec npm run test:e2e
