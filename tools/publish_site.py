"""Publish exact Git files over explicit FTPS, with SHA-256 deployment receipts."""
import argparse
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from ftplib import FTP_TLS, error_perm
import hashlib
import io
import json
import os
from pathlib import Path, PurePosixPath
import ssl
import subprocess
import sys
import tarfile
import tempfile
import threading
import time
from urllib.error import HTTPError
from urllib.parse import quote
from urllib.request import Request, urlopen
from uuid import uuid4

REPOSITORY = 'https://github.com/Lex429/flashtrek-vexed-mirror-port'
RECEIPT = 'deployment.json'
PENDING = '.vexed-publish-pending.json'
ENTRY = 'html-games/broken-mirror-port/index.html'
CACHE_WORKER = 'html-games/release-cache-worker.js'


def verification_paths(files, changed, verify_all=False):
    """Unchanged hashes inherit the last successful receipt's verification."""
    if verify_all:
        return set(files)
    return set(changed) | {name for name in files if name.endswith('.html') or name == CACHE_WORKER}


def public_path(name):
    path = PurePosixPath(name)
    return (not path.is_absolute() and '..' not in path.parts and
            '\\' not in name and not any(ord(c) < 32 for c in name) and
            (name == 'index.html' or (len(path.parts) > 1 and path.parts[0] == 'html-games')))


def digest(stream):
    result = hashlib.sha256()
    while block := stream.read(1024 * 1024):
        result.update(block)
    return result.hexdigest()


def prepare(repo, destination, ref='HEAD'):
    """Git archive avoids platform checkout conversions and uncommitted files."""
    destination = Path(destination)
    destination.mkdir(parents=True, exist_ok=True)
    if any(destination.iterdir()):
        raise ValueError('The staging directory must be empty.')
    commit = subprocess.check_output(['git', 'rev-parse', ref + '^{commit}'], cwd=repo, text=True).strip()
    process = subprocess.Popen(['git', '-c', 'core.autocrlf=false', '-c', 'core.eol=lf',
                                'archive', commit, '--', 'index.html', 'html-games'],
                               cwd=repo, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    try:
        with tarfile.open(fileobj=process.stdout, mode='r|') as archive:
            for member in archive:
                if member.isdir():
                    continue
                if not member.isfile() or not public_path(member.name):
                    raise ValueError('Unexpected archive member: ' + member.name)
                archive.extract(member, destination, filter='data')
    finally:
        process.stdout.close()
    error = process.stderr.read().decode(errors='replace')
    process.stderr.close()
    if process.wait():
        raise RuntimeError('git archive failed: ' + error)
    game = destination / Path(ENTRY).parent
    if (game / 'captain-language/assets.json').is_file():
        subprocess.run([sys.executable, str(Path(__file__).with_name('prepare_captain_language.py')),
                        str(game)], check=True)
    files = {}
    for path in sorted(destination.rglob('*')):
        if path.is_file():
            with path.open('rb') as stream:
                files[path.relative_to(destination).as_posix()] = {'sha256': digest(stream), 'bytes': path.stat().st_size}
    if ENTRY not in files or 'index.html' not in files:
        raise ValueError('The committed game entry points are missing.')
    receipt = {'schema': 1, 'repository': REPOSITORY, 'commit': commit,
               'created_at': datetime.now(timezone.utc).isoformat(), 'files': files}
    (destination / RECEIPT).write_text(json.dumps(receipt, sort_keys=True, indent=2) + '\n', encoding='utf-8')
    return receipt


def remote_digest(base, name, commit):
    # Separate comparison/verification requests also avoid a cached old body or
    # temporary host denial under the same release query.
    for attempt in range(7):
        url = (base.rstrip('/') + '/' + quote(name, safe='/') + '?deployment=' + commit +
               '&request=' + uuid4().hex)
        request = Request(url, headers={'Cache-Control': 'no-cache, no-store', 'Pragma': 'no-cache',
                                        'User-Agent': 'VexedMirror-Publisher/1'})
        retry_after = 0
        try:
            with urlopen(request, timeout=30) as response:
                return digest(response)
        except HTTPError as error:
            if error.code not in {403, 408, 429, 500, 502, 503, 504}:
                raise
            if attempt == 6:
                raise RuntimeError(f'Public request failed for {name} (HTTP {error.code})') from error
            try:
                retry_after = float((error.headers or {}).get('Retry-After', '0'))
            except ValueError:
                pass
        except OSError as error:
            if attempt == 6:
                raise RuntimeError(f'Public request failed for {name}: {error}') from error
        delay = min(60, max(min(30, 2 ** (attempt + 1)), retry_after))
        print(json.dumps({'phase': 'retry_public_request', 'path': name,
                          'attempt': attempt + 1, 'retry_in_seconds': delay}), flush=True)
        time.sleep(delay)


class Publisher:
    def __init__(self, stage, receipt, base, workers=4, verify_all=False):
        if workers < 1:
            raise ValueError('At least one publication worker is required.')
        self.stage, self.receipt, self.base = Path(stage), receipt, base
        self.workers, self.local = workers, threading.local()
        self.verify_all = verify_all
        self.connections, self.lock = [], threading.Lock()
        self.completed, self.last_report = 0, 0
        self.credentials = {key: os.environ.get('VEXED_FTP_' + key.upper(), '')
                            for key in ('host', 'username', 'password')}
        if not all(self.credentials.values()):
            raise ValueError('VEXED_FTP_HOST, VEXED_FTP_USERNAME and VEXED_FTP_PASSWORD must be set.')

    def connect(self):
        ftp = FTP_TLS(context=ssl.create_default_context(), timeout=90)
        ftp.connect(self.credentials['host'], 21)
        ftp.login(self.credentials['username'], self.credentials['password'])
        ftp.prot_p()
        ftp.voidcmd('TYPE I')
        ftp.cwd('/')
        with self.lock:
            self.connections.append(ftp)
        return ftp

    def connection(self):
        if not getattr(self.local, 'ftp', None):
            self.local.ftp = self.connect()
        return self.local.ftp

    def previous(self):
        content = io.BytesIO()
        try:
            self.connection().retrbinary('RETR ' + RECEIPT, content.write)
        except error_perm as error:
            if str(error).startswith('550'):
                return None
            raise
        previous = json.loads(content.getvalue())
        if previous.get('repository') != REPOSITORY or previous.get('schema') != 1:
            raise ValueError('The existing deployment receipt is not from this repository.')
        if not all(public_path(name) for name in previous.get('files', {})):
            raise ValueError('Unsafe path in the previous deployment receipt.')
        return previous

    def pending(self):
        """Recover every path a previous interrupted upload could have changed."""
        content = io.BytesIO()
        try:
            self.connection().retrbinary('RETR ' + PENDING, content.write)
        except error_perm as error:
            if str(error).startswith('550'):
                return set()
            raise
        pending = json.loads(content.getvalue())
        if pending.get('repository') != REPOSITORY or pending.get('schema') != 1:
            raise ValueError('The pending deployment is not from this repository.')
        paths = pending.get('files')
        if not isinstance(paths, list) or not all(isinstance(name, str) and public_path(name) for name in paths):
            raise ValueError('Unsafe paths in the pending deployment.')
        return set(paths)

    def report(self, phase, total):
        with self.lock:
            self.completed += 1
            now = time.monotonic()
            if now - self.last_report > 10 or self.completed == total:
                print(json.dumps({'phase': phase, 'completed': self.completed, 'total': total}), flush=True)
                self.last_report = now

    def parallel(self, phase, names, operation):
        names = sorted(names)
        self.completed, self.last_report = 0, time.monotonic()
        started = time.monotonic()
        print(json.dumps({'phase': phase, 'total': len(names), 'workers': self.workers}), flush=True)
        def run(name):
            operation(name)
            self.report(phase, len(names))
        with ThreadPoolExecutor(max_workers=self.workers) as pool:
            list(pool.map(run, names))
        print(json.dumps({'phase': phase, 'elapsed_seconds': round(time.monotonic() - started, 2)}), flush=True)

    def initial_match(self, name):
        for attempt in range(4):
            try:
                matched = remote_digest(self.base, name, self.receipt['commit']) == self.receipt['files'][name]['sha256']
                break
            except HTTPError as error:
                if error.code == 404:
                    matched = False
                    break
                if attempt == 3:
                    raise
                time.sleep(attempt + 1)
            except OSError:
                if attempt == 3:
                    raise
                time.sleep(attempt + 1)
        self.report('compare_existing_site', len(self.receipt['files']))
        return name, matched

    def upload(self, name):
        path_name = PurePosixPath(name)
        temporary = str(path_name.parent / ('.upload-' + self.receipt['commit'][:12] + '-' + path_name.name))
        for attempt in range(4):
            try:
                ftp = self.connection()
                path = self.stage / name
                with path.open('rb') as stream:
                    ftp.storbinary('STOR ' + temporary, stream, blocksize=262144)
                if ftp.size(temporary) != path.stat().st_size:
                    raise RuntimeError('Uploaded file length differs: ' + name)
                ftp.rename(temporary, name)
                return
            except Exception:
                if getattr(self.local, 'ftp', None):
                    self.local.ftp.close()
                    self.local.ftp = None
                if attempt == 3:
                    raise
                time.sleep(attempt + 1)

    def verify(self, name, expected=None):
        expected = expected or self.receipt['files'][name]['sha256']
        # Hosting may serve the previous receipt briefly after the atomic rename.
        # Allow that publication boundary to converge while retaining exact hashes.
        attempts = 7 if name == RECEIPT else 4
        for attempt in range(attempts):
            try:
                actual = remote_digest(self.base, name, self.receipt['commit'])
                if actual != expected:
                    raise RuntimeError(f'Public SHA-256 differs from Git: {name} (expected {expected}, got {actual})')
                return
            except Exception:
                if attempt == attempts - 1:
                    raise
                delay = min(30, 2 ** (attempt + 1)) if name == RECEIPT else 2 * (attempt + 1)
                print(json.dumps({'phase': 'retry_public_verification', 'path': name,
                                  'attempt': attempt + 1, 'retry_in_seconds': delay}), flush=True)
                time.sleep(delay)

    def deploy(self):
        started = time.monotonic()
        try:
            previous = self.previous()
            pending = self.pending()
            files = self.receipt['files']
            if previous:
                changed = [name for name, info in files.items() if previous['files'].get(name) != info]
            else:
                with ThreadPoolExecutor(max_workers=self.workers) as pool:
                    changed = [name for name, matched in pool.map(self.initial_match, files) if not matched]
            # A failed release may have replaced a file even when this release
            # reverts it to the last successful receipt's hash. Re-upload every
            # uncertain path; retain ownership of interrupted additions/deletions.
            changed = sorted(set(changed) | (pending & set(files)))
            removed = (set((previous or {}).get('files', {})) | pending) - set(files)
            marker = {'schema': 1, 'repository': REPOSITORY, 'commit': self.receipt['commit'],
                      'files': sorted(set(changed) | removed)}
            (self.stage / PENDING).write_text(json.dumps(marker) + '\n', encoding='utf-8')
            self.upload(PENDING)
            print(json.dumps({'phase': 'upload', 'commit': self.receipt['commit'],
                              'changed_files': len(changed), 'total_files': len(files)}), flush=True)
            # The initial comparison can outlast an idle FTP session.
            if getattr(self.local, 'ftp', None):
                self.local.ftp.close()
                self.local.ftp = None
            ftp = self.connection()
            directories = sorted({str(PurePosixPath(name).parent) for name in changed}, key=lambda p: (p.count('/'), p))
            created = set()
            for directory in directories:
                prefix = ''
                for part in PurePosixPath(directory).parts:
                    prefix = prefix + '/' + part if prefix else part
                    if prefix in created:
                        continue
                    try:
                        ftp.mkd(prefix)
                    except error_perm as error:
                        if not str(error).startswith('550'):
                            raise
                    created.add(prefix)
            assets = [name for name in changed if not name.endswith('.html')]
            self.parallel('upload_assets', assets, self.upload)
            # Publish entry pages after their dependencies, and the root last.
            for name in sorted(set(changed) - set(assets), key=lambda p: (p == 'index.html', p == ENTRY, p)):
                self.upload(name)
            # First publication compared every existing file. Subsequent runs
            # inherit verified unchanged hashes from the successful receipt and
            # check every changed file plus entry pages and the cache worker.
            # --verify-all explicitly audits the entire hosted snapshot.
            verify = verification_paths(files, changed, self.verify_all)
            self.parallel('verify_public_files', verify, self.verify)
            # Remove only files owned by the previous receipt or pending upload.
            if getattr(self.local, 'ftp', None):
                self.local.ftp.close()
                self.local.ftp = None
            ftp = self.connection()
            for name in sorted(removed):
                try:
                    ftp.delete(name)
                except error_perm as error:
                    if not str(error).startswith('550'):
                        raise
            self.upload(RECEIPT)
            expected = hashlib.sha256((self.stage / RECEIPT).read_bytes()).hexdigest()
            self.verify(RECEIPT, expected)
            self.connection().delete(PENDING)
            print(json.dumps({'status': 'published', 'commit': self.receipt['commit'], 'files': len(files),
                              'uploaded': len(changed), 'verified_this_run': len(verify),
                              'elapsed_seconds': round(time.monotonic() - started, 2),
                              'url': self.base.rstrip('/') + '/' + ENTRY}), flush=True)
        finally:
            for ftp in self.connections:
                try:
                    ftp.quit()
                except Exception:
                    ftp.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--repo', type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument('--base', default='https://vexedmirror.com')
    parser.add_argument('--prepare', type=Path, help='Prepare an exact Git snapshot without connecting to hosting.')
    parser.add_argument('--workers', type=int, default=4)
    parser.add_argument('--verify-all', action='store_true', help='Re-download and hash every public file, including unchanged assets.')
    args = parser.parse_args()
    if args.prepare:
        receipt = prepare(args.repo, args.prepare)
        print(json.dumps({'commit': receipt['commit'], 'files': len(receipt['files']), 'stage': str(args.prepare)}))
    else:
        with tempfile.TemporaryDirectory(prefix='vexed-publish-') as stage:
            receipt = prepare(args.repo, stage)
            Publisher(stage, receipt, args.base, workers=args.workers, verify_all=args.verify_all).deploy()


if __name__ == '__main__':
    main()
