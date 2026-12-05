#!/usr/bin/env bash
# Build the demo video from REAL screenshots of the running app.
# Usage: ./scripts/make-video.sh
# Inputs (all must be real captures of the live app, see screenshots/CAPTURE.md):
#   screenshots/01-empty.png  02-usdc.png  03-bonk.png  04-buy-2000.png
#   screenshots/05-how-it-works.png (the scoring table, from the README)
#   screenshots/06-low-score.png (OPTIONAL: the low-score counterexample,
#   captured live at recording time — see DEMO_SCRIPT.md)
# Output: demo.mp4 (1280x720, 150s, or 165s with the 6th frame;
# no audio — captions carry the story).
# The script never invents frames: if a required screenshot is missing
# it stops and says which one, instead of substituting a mockup.
set -euo pipefail
cd "$(dirname "$0")/.."
for f in screenshots/01-empty.png screenshots/02-usdc.png screenshots/03-bonk.png screenshots/04-buy-2000.png screenshots/05-how-it-works.png; do
  if [ ! -f "$f" ]; then echo "MISSING: $f — capture it first (see screenshots/CAPTURE.md)"; exit 1; fi
done
# The 6th frame is optional; its caption must be written AFTER the
# low-score check is recorded (real mint, real score — never invented).
if [ -f screenshots/06-low-score.png ]; then HAS6=1; else HAS6=0; fi
command -v ffmpeg >/dev/null || { echo "ffmpeg not found"; exit 1; }
FONT=/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT
printf '%s' "1. One input, one button - paste a mint, or type a name like BONK" > "$TMP/c1.txt"
printf '%s' "2. USDC: 90/100 - Looks OK, every deduction explained" > "$TMP/c2.txt"
printf '%s' "3. BONK: 80/100 - mint revoked, holders 40.8 percent" > "$TMP/c3.txt"
printf '%s' "4. Buying 2000 dollars of BONK moves the price about 2.3 percent" > "$TMP/c4.txt"
printf '%s' "5. Thin, day-old pools score low for exactly these reasons" > "$TMP/c5.txt"
# c6 is generic on purpose: it claims no score, so it stays true for
# whatever real low-score frame was captured. If the frame shows a
# specific score, edit this line to name it before building.
if [ "$HAS6" = 1 ]; then
  printf '%s' "6. A thin, day-old pool scores low - this is what the tool stops you from buying" > "$TMP/c6.txt"
fi
# Caption helper: drawtext from a text file (colons in the text would
# break the filter syntax if passed inline).
cap() { echo "drawtext=fontfile=$FONT:textfile=$TMP/c$1.txt:fontcolor=white:fontsize=26:box=1:boxcolor=black@0.6:x=(w-text_w)/2:y=h-64"; }
CAP1=$(cap 1); CAP2=$(cap 2); CAP3=$(cap 3); CAP4=$(cap 4); CAP5=$(cap 5)
if [ "$HAS6" = 1 ]; then CAP6=$(cap 6); fi
# 5 shots x 30s = 150s (2:30), or 165s (2:45) with the optional 6th
# frame (15s) — both under the 3-minute limit.
if [ "$HAS6" = 1 ]; then
  INPUT6="-loop 1 -t 15 -i screenshots/06-low-score.png"
  CHAIN6="[5:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=25,$CAP6[v5]; "
  CONCAT="[v0][v1][v2][v3][v4][v5]concat=n=6:v=1:a=0[out]"
else
  INPUT6=""
  CHAIN6=""
  CONCAT="[v0][v1][v2][v3][v4]concat=n=5:v=1:a=0[out]"
fi
ffmpeg -y -loglevel error \
  -loop 1 -t 30 -i screenshots/01-empty.png \
  -loop 1 -t 30 -i screenshots/02-usdc.png \
  -loop 1 -t 30 -i screenshots/03-bonk.png \
  -loop 1 -t 30 -i screenshots/04-buy-2000.png \
  -loop 1 -t 30 -i screenshots/05-how-it-works.png \
  $INPUT6 \
  -filter_complex "\
[0:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=25,$CAP1[v0]; \
[1:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=25,$CAP2[v1]; \
[2:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=25,$CAP3[v2]; \
[3:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=25,$CAP4[v3]; \
[4:v]scale=1280:720:force_original_aspect_ratio=decrease,pad=1280:720:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=25,$CAP5[v4]; \
$CHAIN6$CONCAT" \
  -map "[out]" -c:v libx264 -pix_fmt yuv420p -r 25 demo.mp4
echo "Wrote demo.mp4"
ffprobe -v error -show_entries format=duration -of csv=p=0 demo.mp4
