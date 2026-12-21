# The skeleton of a definition, both sides, parents first. Shared by the rig (Blender) and the fit (scipy).
from creature_core import P


def joints(D):
    """{name: position}, {name: parent}, in order, both sides."""
    pos, par = {}, {}
    for n, (p, *c) in D.J.items():
        pos[n], par[n] = P(*c), p
        if n.endswith('.L'):
            r = n[:-1] + 'R'; pos[r] = pos[n] * [-1, 1, 1]; par[r] = p[:-1] + 'R' if p.endswith('.L') else p
    # parents before children
    order, left = [], list(pos)
    while left:
        for n in list(left):
            if par[n] is None or par[n] in order: order.append(n); left.remove(n)
    return {n: pos[n] for n in order}, {n: par[n] for n in order}
