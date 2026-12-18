#!/usr/bin/env bash
# ------------------------------------------------------------------
# make-loop.sh — turn any video into web-ready looping media
#   (MP4 + WebM + optimized GIF) for showreel / hub / thumbnails.
#
# Usage:
#   ./tools/make-loop.sh <input> [start] [duration] [width]
#
# Examples:
#   ./tools/make-loop.sh showreel.mov            # first 8s, 1280px
#   ./tools/make-loop.sh showreel.mov 0:12 8     # from 0:12, 8 seconds
#   ./tools/make-loop.sh plugin-demo.mp4 0 6 960
#
# Output goes next to the input: <name>-loop.mp4 / .webm / .gif / -poster.jpg
# Requires ffmpeg (brew install ffmpeg)
# ------------------------------------------------------------------
set -euo pipefail

IN="${1:?Usage: make-loop.sh <input> [start] [duration] [width]}"
START="${2:-0}"
DUR="${3:-8}"
WIDTH="${4:-1280}"

BASE="${IN%.*}-loop"
SCALE="scale=${WIDTH}:-2:flags=lanczos"

echo "→ MP4 (H.264, no audio)…"
ffmpeg -y -loglevel error -ss "$START" -t "$DUR" -i "$IN" -an \
  -vf "$SCALE,fps=30" -c:v libx264 -preset slow -crf 26 -pix_fmt yuv420p \
  -movflags +faststart "${BASE}.mp4"

echo "→ WebM (VP9, no audio)…"
ffmpeg -y -loglevel error -ss "$START" -t "$DUR" -i "$IN" -an \
  -vf "$SCALE,fps=30" -c:v libvpx-vp9 -b:v 0 -crf 38 -row-mt 1 "${BASE}.webm" || echo "  (skipped: libvpx not available)"

echo "→ GIF (palette-optimized, 15fps, max 800px)…"
GW=$(( WIDTH < 800 ? WIDTH : 800 ))
ffmpeg -y -loglevel error -ss "$START" -t "$DUR" -i "$IN" \
  -vf "fps=15,scale=${GW}:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle" \
  "${BASE}.gif"

echo "→ Poster frame…"
ffmpeg -y -loglevel error -ss "$START" -i "$IN" -frames:v 1 -vf "$SCALE" -q:v 3 "${BASE}-poster.jpg"

echo ""
ls -lh "${BASE}".* "${BASE}-poster.jpg" 2>/dev/null | awk '{print "  " $5 "\t" $9}'
echo ""
echo "Tip: upload the .mp4 in the dashboard — it looks like a GIF but is much lighter."
