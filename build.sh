#!/bin/zsh
set -euo pipefail
exec "$(cd "$(dirname "$0")" && pwd)/platforms/macos/build.sh" "$@"
