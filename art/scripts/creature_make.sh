#!/bin/sh
# One animal from its definition to its baked part of the atlas (Git Bash). ./creature_make.sh <id> [from step 1-5]
#   BLENDER, CREATURE_PY (a Python with numpy, scipy, opencv and Pillow) and CREATURE_BUILD may be set.
set -e
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.3/blender.exe}"; P="${CREATURE_PY:-python}"; S="$(dirname "$0")"; N="${2:-1}"
bl() { "$B" -b --factory-startup --python-exit-code 1 --python "$@" 2>&1 | grep -i "LOD\|uv range\|error\|line " | cut -c1-420; }
[ "$N" -le 1 ] && "$P" "$S/creature_sculpt.py" "$1"
[ "$N" -le 2 ] && bl "$S/creature_mesh.py" -- lods "$1"
[ "$N" -le 3 ] && "$P" "$S/creature_fit.py" fit "$1" | grep triangles && bl "$S/creature_mesh.py" -- unwrap "$1"
[ "$N" -le 4 ] && "$P" "$S/creature_fit.py" model "$1"
"$P" "$S/creature_skin.py" "$1"
