"""Run every existing browser regression, partitioned across CI workers."""
import argparse
import functools
import http.server
import json
import os
from pathlib import Path
import subprocess
import threading


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--shard', type=int, required=True)
    parser.add_argument('--shards', type=int, default=8)
    parser.add_argument('--list', action='store_true')
    args = parser.parse_args()
    if not 0 <= args.shard < args.shards:
        parser.error('The shard must be between zero and shards - 1.')
    root = Path(__file__).resolve().parents[1]
    suites = json.loads((root / '.github/browser-suites.json').read_text(encoding='utf-8'))
    failed = []
    server = None
    environment = dict(os.environ)
    if not args.list:
        server = http.server.ThreadingHTTPServer(
            ('127.0.0.1', 0), functools.partial(QuietHandler, directory=str(root)))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        base = f'http://127.0.0.1:{server.server_port}'
        environment.update(GAME_BASE_URL=base, GAME_BASE=base)
    try:
        for index, suite in enumerate(suites):
            if index % args.shards != args.shard:
                continue
            print('::group::' + suite['name'], flush=True)
            print(suite['run'], flush=True)
            if not args.list:
                command = ([os.environ.get('COMSPEC', 'cmd.exe'), '/d', '/c', suite['run']]
                           if os.name == 'nt' else ['bash', '-e', '-o', 'pipefail', '-c', suite['run']])
                result = subprocess.run(command,
                                        cwd=root, env=environment)
                if result.returncode:
                    failed.append(suite['name'])
            print('::endgroup::', flush=True)
    finally:
        if server:
            server.shutdown()
            server.server_close()
    if failed:
        raise SystemExit('Browser suites failed: ' + ', '.join(failed))


if __name__ == '__main__':
    main()
