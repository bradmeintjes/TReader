#!/usr/bin/env python3
"""Build the small demo dictionary the browser build (and its tests) use instead of the
real one. It is real WordNet 3.1 entries for a few words from the demo books, in WordNet's
own file layout with the byte offsets renumbered, so the same lookup code reads it.

    python3 scripts/make-demo-dictionary.py path/to/wordnet-db/dict public/dictionary-demo
"""
import os
import sys

WORDS = """truth universally universal acknowledged acknowledge single man possession good fortune
wife fixed fix run neighbourhood neighborhood daughter feeling view family property rightful
consider heart nervous dreadfully dreadful mad""".split()
POS = ['noun', 'verb', 'adj', 'adv']
HEADER = '  1 Demo subset of WordNet 3.1. WordNet Release 3.1 (c) 2011 Princeton University.\n'


def main(src, out):
    os.makedirs(out, exist_ok=True)
    for pos in POS:
        index = {}
        with open(os.path.join(src, 'index.' + pos), encoding='utf-8') as f:
            for line in f:
                if line.startswith(' '):
                    continue
                lemma = line.split(' ', 1)[0]
                if lemma in WORDS:
                    index[lemma] = line.rstrip('\n')
        data_path = os.path.join(src, 'data.' + pos)
        wanted = []
        for line in index.values():
            t = line.split()
            wanted += [int(x) for x in t[-int(t[2]):][:5]]
        lines = {}
        with open(data_path, 'rb') as f:
            for off in sorted(set(wanted)):
                f.seek(off)
                lines[off] = f.readline().decode('utf-8').rstrip('\n')
        new_off = {}
        body = HEADER
        for off in sorted(lines):
            new_off[off] = len(body.encode('utf-8'))
            rest = lines[off][8:]
            body += '%08d%s\n' % (new_off[off], rest)
        with open(os.path.join(out, 'data.' + pos), 'w', encoding='utf-8') as f:
            f.write(body)
        idx = HEADER
        for lemma in sorted(index):
            t = index[lemma].split()
            n = int(t[2])
            offs = [x for x in t[-n:] if int(x) in new_off][:5]
            head = t[:-n]
            head[2] = str(len(offs))
            idx += ' '.join(head + ['%08d' % new_off[int(x)] for x in offs]) + '  \n'
        with open(os.path.join(out, 'index.' + pos), 'w', encoding='utf-8') as f:
            f.write(idx)


if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
