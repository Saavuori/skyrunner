# Creatures, step 9: creatures.json (both exports) from the sidecars, and the web files' entries in assets/manifest.json.
#   python art/scripts/creature_index.py [--manifest]
import sys, os, json, subprocess
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from creature_paths import ROOT
ORDER = ['sauropod', 'sauropod_young', 'horned', 'armoured', 'duckbill', 'hunter', 'runner', 'skysail', 'marine', 'dolphin', 'humpback', 'bluewhale', 'dragon', 'iguana', 'iguana_shore', 'stag', 'buffalo', 'tortoise', 'sealion', 'penguin', 'penguinchick', 'orca', 'orcacow', 'hippo', 'elephant', 'giraffe', 'zebra', 'boar', 'boar_young', 'horse', 'camel', 'goat', 'seal', 'walrus']; PERCHES = ['boars', 'horses', 'camels', 'goats', 'seals', 'searock', 'driftlog']; ATLASES = ['giants', 'grazers', 'hunters', 'skysea', 'dolphins', 'whales', 'dragon', 'iguanas', 'meadow', 'cinder', 'penguins', 'orcas', 'river', 'plain', 'boars', 'horses', 'camels', 'goats', 'seals', 'searock', 'driftlog']
Q = os.path.join(ROOT, 'art', 'export', 'quest', 'creatures'); W = os.path.join(ROOT, 'assets', 'creatures')

if __name__ == '__main__':
    S = [json.load(open(os.path.join(Q, i, i + '.json'))) for i in ORDER + PERCHES if os.path.exists(os.path.join(Q, i, i + '.json'))]; at = [a for a in ATLASES if any(s['atlas'] == a for s in S)]
    top = dict(version=1, about='Prehistoric animals for the epic islands: numbers for behaviour, clips and drawing. See README.md. Distances in metres, speeds in m/s, masses in kg; glTF frame (+Y up, the animal faces +Z). Clip rows count texture rows in <id>_bones.bin.',
               materials={f'creatures.{a.capitalize()}': dict(color=f'{a}_color', normal=f'{a}_normal', orm=f'{a}_orm', used_by=[s['id'] for s in S if s['atlas'] == a]) for a in at}, creatures=[s for s in S if not s.get('perch')], perches=[s for s in S if s.get('perch')])        # (perches: what the lizards lie on, drawn as animals that never move)
    for p, ext, base in ((Q, 'png', 'textures/'), (W, 'webp', '')):
        d = json.loads(json.dumps(top))
        for m in d['materials'].values():
            for k in ('color', 'normal', 'orm'): m[k] = f'{base}{m[k]}.{ext}'
        for s in d['creatures'] + d['perches']: s['files'] = {k: (f"{s['id']}/{v}" if p == Q else v) for k, v in s['files'].items()}
        with open(os.path.join(p, 'creatures.json'), 'w', newline='\n') as f: json.dump(d, f, indent=1); f.write('\n')
    print(len(S), 'creatures', {s['id']: [l['triangles'] for l in s['lods']] for s in S})
    if '--manifest' in sys.argv:
        a = []; add = lambda *x: a.extend(([] if not a else ['--']) + list(x)); add('creature.data', 'creatures/creatures.json', 'json')
        for t in at:
            for k in ('color', 'normal', 'orm'): add(f'creature.tex.{t}_{k}', f'creatures/{t}_{k}.webp', 'texture', *([] if k == 'color' else ['color=false']))
        for s in S: add(f"creature.{s['id']}", f"creatures/{s['id']}.glb", 'gltf'); add(f"creature.{s['id']}.herd", f"creatures/{s['id']}_herd.glb", 'gltf'); add(f"creature.{s['id']}.bones", f"creatures/{s['id']}_bones.bin", 'binary')
        subprocess.run([sys.executable, os.path.join(ROOT, 'art', 'scripts', 'manifest_add.py')] + a, check=True)
