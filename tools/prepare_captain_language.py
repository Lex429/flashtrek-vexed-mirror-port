"""Materialize the pinned, same-origin MiniLM files for local play or release staging."""
import argparse
import hashlib
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile
from urllib.request import Request, urlopen

GAME = Path('html-games/broken-mirror-port')
LOCK = 'captain-language/assets.json'


def prepare(game):
    game = Path(game)
    manifest = json.loads((game / LOCK).read_text(encoding='utf-8'))
    folder = game / 'captain-language' / 'v1'
    for item in manifest:
        target = (folder / item['file']).resolve()
        if not target.is_relative_to(folder.resolve()):
            raise ValueError('Invalid captain asset path')
        target.parent.mkdir(parents=True, exist_ok=True)
        if target.is_file() and hashlib.sha256(target.read_bytes()).hexdigest() == item['sha256']:
            continue
        req = Request(item['url'], headers={'User-Agent': 'VexedMirror-asset-builder/1'})
        with NamedTemporaryFile(dir=target.parent, delete=False) as scratch:
            temp = Path(scratch.name)
        try:
            with urlopen(req, timeout=90) as source, temp.open('wb') as out:
                digest = hashlib.sha256()
                size = 0
                while chunk := source.read(1024 * 1024):
                    size += len(chunk)
                    if size > item['bytes']:
                        raise ValueError('Oversized captain asset: ' + item['file'])
                    digest.update(chunk)
                    out.write(chunk)
            if size != item['bytes'] or digest.hexdigest() != item['sha256']:
                raise ValueError('Incorrect captain asset: ' + item['file'])
            temp.chmod(0o644)
            os.replace(temp, target)
        finally:
            temp.unlink(missing_ok=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('game', type=Path, nargs='?', default=Path(__file__).resolve().parents[1] / GAME)
    prepare(parser.parse_args().game)
