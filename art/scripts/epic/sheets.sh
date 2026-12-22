#!/bin/sh
# The maps and skylines in docs/art/epic, for docs/EPIC_ISLANDS.md: node and Python (Pillow). Run from the repository.
T=$(mktemp -d); mkdir -p docs/art/epic
for k in "veilcrown 253" "choir 140" "rainshelf 160" "emberhorn 220" "longsorrow 186" "blank 253"; do
    set -- $k
    node art/scripts/epic/map.mjs $1 $T/$1-map.png --px=520 && node art/scripts/epic/map.mjs $1 $T/$1-view.png --view=$2 --km=10 --px=900 --eye=420
    python -c "import sys;from PIL import Image;[Image.open(f'{sys.argv[1]}/{sys.argv[2]}-{k}.png').save(f'docs/art/epic/{sys.argv[2]}-{k}.webp',quality=82) for k in ('map','view')]" $T $1
done
rm -rf $T
