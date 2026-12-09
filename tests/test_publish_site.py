"""Deployment integrity checks use isolated Git repositories and fake FTPS."""
import importlib.util
import hashlib
import io
import json
import os
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import MagicMock, call, patch
from urllib.error import HTTPError

spec = importlib.util.spec_from_file_location('publish_site', Path(__file__).resolve().parents[1] / 'tools/publish_site.py')
publish_site = importlib.util.module_from_spec(spec)
spec.loader.exec_module(publish_site)


class PublishTests(unittest.TestCase):
    def test_incremental_publish_preserves_dependency_order_and_verifies_before_receipt(self):
        root, entry, worker = 'index.html', publish_site.ENTRY, publish_site.CACHE_WORKER
        changed, added, unchanged = 'html-games/changed.js', 'html-games/new.png', 'html-games/unchanged.js'
        unchanged_asset, removed = 'html-games/old.png', 'html-games/removed.js'
        files = {name: {'bytes': 3, 'sha256': 'same'} for name in
                 [root, entry, worker, changed, added, unchanged, unchanged_asset]}
        previous_files = {name: dict(info) for name, info in files.items() if name != added}
        previous_files[changed]['sha256'] = 'old'
        previous_files[removed] = {'bytes': 1, 'sha256': 'removed'}
        files[entry] = {'bytes': 4, 'sha256': 'new-entry'}
        files[root] = {'bytes': 4, 'sha256': 'new-root'}
        receipt = {'commit': 'c' * 40, 'files': files}
        for audit in [False, True]:
            with self.subTest(full_audit=audit), tempfile.TemporaryDirectory() as work:
                content = json.dumps(receipt).encode()
                (Path(work) / publish_site.RECEIPT).write_bytes(content)
                with patch.dict(os.environ, {f'VEXED_FTP_{key}': 'fixture' for key in ['HOST', 'USERNAME', 'PASSWORD']}):
                    publisher = publish_site.Publisher(work, receipt, 'https://example.invalid', verify_all=audit)
                events = []
                def upload(name):
                    events.append(('upload', name))
                def verify(name, expected=None):
                    events.append(('verify', name))
                with patch.object(publisher, 'previous', return_value={'files': previous_files}), \
                        patch.object(publisher, 'pending', return_value=set()), \
                        patch.object(publisher, 'connection') as connection, \
                        patch.object(publisher, 'upload', side_effect=upload), \
                        patch.object(publisher, 'verify', side_effect=verify), \
                        patch.object(publish_site, 'remote_digest', return_value=hashlib.sha256(content).hexdigest()):
                    connection.return_value.delete.side_effect = lambda name: events.append(('delete', name))
                    publisher.deploy()
                uploads = [name for operation, name in events if operation == 'upload']
                verified = {name for operation, name in events if operation == 'verify' and name != publish_site.RECEIPT}
                self.assertEqual(set(uploads), {root, entry, changed, added, publish_site.PENDING, publish_site.RECEIPT})
                self.assertEqual(events[0], ('upload', publish_site.PENDING))
                self.assertLess(uploads.index(changed), uploads.index(entry))
                self.assertLess(uploads.index(added), uploads.index(entry))
                self.assertLess(uploads.index(entry), uploads.index(root))
                self.assertEqual(verified, set(files) if audit else {root, entry, worker, changed, added})
                self.assertLess(max(i for i, event in enumerate(events) if event[0] == 'verify' and event[1] != publish_site.RECEIPT),
                                events.index(('delete', removed)))
                self.assertEqual(events[-3:], [('upload', publish_site.RECEIPT), ('verify', publish_site.RECEIPT),
                                              ('delete', publish_site.PENDING)])

    def test_interrupted_release_reverts_code_and_assets_and_removes_unreceipted_additions(self):
        code, asset, restored, extra = ['html-games/' + name for name in ['code.js', 'art.png', 'restore.png', 'extra.png']]
        original = {'index.html': b'root', publish_site.ENTRY: b'entry',
                    publish_site.CACHE_WORKER: b'worker', code: b'original-code', asset: b'original-art', restored: b'restore'}
        interrupted = {name: data for name, data in original.items() if name != restored}
        interrupted.update({code: b'interrupted-code', asset: b'interrupted-art', extra: b'interrupted-extra'})
        def snapshot(paths, commit):
            return {'schema': 1, 'repository': publish_site.REPOSITORY, 'commit': commit * 40,
                    'files': {name: {'bytes': len(data), 'sha256': hashlib.sha256(data).hexdigest()}
                              for name, data in paths.items()}}
        for failure in ['verification', 'receipt_verification', 'marker_cleanup']:
            with self.subTest(failure=failure), tempfile.TemporaryDirectory() as work:
                remote = dict(original)
                remote[publish_site.RECEIPT] = json.dumps(snapshot(original, 'a')).encode()
                failing = True
                ftp = MagicMock()
                def retrieve(command, write):
                    name = command.removeprefix('RETR ')
                    if name not in remote:
                        raise publish_site.error_perm('550 Not found')
                    write(remote[name])
                def delete(name):
                    if failing and failure == 'marker_cleanup' and name == publish_site.PENDING:
                        raise OSError('Interrupted before marker cleanup')
                    remote.pop(name)
                def remote_hash(base, name, commit):
                    if failing and ((failure == 'verification' and name == publish_site.ENTRY) or
                                    (failure == 'receipt_verification' and name == publish_site.RECEIPT)):
                        raise RuntimeError('Interrupted public verification')
                    return hashlib.sha256(remote[name]).hexdigest()
                ftp.retrbinary.side_effect = retrieve
                ftp.delete.side_effect = delete
                for paths, commit in [(interrupted, 'b'), (original, 'c')]:
                    stage = Path(work) / commit
                    for name, content in paths.items():
                        path = stage / name
                        path.parent.mkdir(parents=True, exist_ok=True)
                        path.write_bytes(content)
                    receipt = snapshot(paths, commit)
                    (stage / publish_site.RECEIPT).write_text(json.dumps(receipt), encoding='utf-8')
                    with patch.dict(os.environ, {f'VEXED_FTP_{key}': 'fixture' for key in ['HOST', 'USERNAME', 'PASSWORD']}):
                        publisher = publish_site.Publisher(stage, receipt, 'https://example.invalid')
                    with patch.object(publisher, 'connection', return_value=ftp), \
                            patch.object(publisher, 'upload', side_effect=lambda name: remote.update({name: (stage / name).read_bytes()})), \
                            patch.object(publish_site, 'remote_digest', side_effect=remote_hash), \
                            patch.object(publish_site.time, 'sleep'):
                        if failing:
                            with self.assertRaises((RuntimeError, OSError)):
                                publisher.deploy()
                            self.assertIn(publish_site.PENDING, remote)
                            self.assertEqual(remote[code], interrupted[code])
                            failing = False
                        else:
                            publisher.deploy()
                self.assertNotIn(publish_site.PENDING, remote)
                self.assertNotIn(extra, remote)
                self.assertEqual({name: remote[name] for name in original}, original)
                self.assertEqual(json.loads(remote[publish_site.RECEIPT])['commit'], 'c' * 40)

    def test_pending_recovery_rejects_untrusted_ownership_and_paths(self):
        valid = {'schema': 1, 'repository': publish_site.REPOSITORY, 'files': [publish_site.ENTRY]}
        invalid = [dict(valid, repository='other'), dict(valid, schema=2),
                   dict(valid, files=['../private']), dict(valid, files='index.html')]
        for marker in invalid:
            with self.subTest(marker=marker), \
                    patch.dict(os.environ, {f'VEXED_FTP_{key}': 'fixture' for key in ['HOST', 'USERNAME', 'PASSWORD']}):
                publisher = publish_site.Publisher('.', {}, 'https://example.invalid')
                with patch.object(publisher, 'connection') as connection:
                    connection.return_value.retrbinary.side_effect = lambda command, write: write(json.dumps(marker).encode())
                    with self.assertRaises(ValueError):
                        publisher.pending()

    def test_receipt_verification_retries_a_stale_public_hash(self):
        with patch.dict(os.environ, {f'VEXED_FTP_{key}': 'fixture' for key in ['HOST', 'USERNAME', 'PASSWORD']}):
            publisher = publish_site.Publisher('.', {'commit': 'a' * 40}, 'https://example.invalid')
        with patch.object(publish_site, 'remote_digest', side_effect=['stale'] * 5 + ['expected']) as request, \
                patch.object(publish_site.time, 'sleep') as sleep:
            publisher.verify(publish_site.RECEIPT, 'expected')
            self.assertEqual(request.call_count, 6)
            self.assertEqual(sleep.call_args_list, [call(2), call(4), call(8), call(16), call(30)])

    def test_temporary_host_denial_waits_and_revalidates_a_fresh_url(self):
        denied = HTTPError('https://example.invalid/a.js', 403, 'Forbidden', {}, None)
        with patch.object(publish_site, 'urlopen', side_effect=[denied, io.BytesIO(b'actual bytes')]) as request, \
                patch.object(publish_site.time, 'sleep') as sleep:
            actual = publish_site.remote_digest('https://example.invalid', 'html-games/a.js', 'a' * 40)
        self.assertEqual(actual, publish_site.digest(io.BytesIO(b'actual bytes')))
        sleep.assert_called_once_with(2)
        urls = [entry.args[0].full_url for entry in request.call_args_list]
        self.assertNotEqual(urls[0], urls[1])
        self.assertEqual(request.call_args.args[0].get_header('Pragma'), 'no-cache')
        self.assertEqual(request.call_args.args[0].get_header('Cache-control'), 'no-cache, no-store')

    def test_persistent_host_denial_reports_the_failed_path(self):
        denied = HTTPError('https://example.invalid/a.js', 403, 'Forbidden', {}, None)
        with patch.object(publish_site, 'urlopen', side_effect=denied), patch.object(publish_site.time, 'sleep'):
            with self.assertRaisesRegex(RuntimeError, r'html-games/a\.js.*HTTP 403'):
                publish_site.remote_digest('https://example.invalid', 'html-games/a.js', 'a' * 40)

    def test_captain_assets_enter_the_receipt_only_with_the_pinned_hash(self):
        with tempfile.TemporaryDirectory() as work:
            base = Path(work)
            repo, stage = base / 'repo', base / 'stage'
            game = repo / Path(publish_site.ENTRY).parent
            lock = game / 'captain-language/assets.json'
            lock.parent.mkdir(parents=True)
            (repo / 'index.html').write_text('start')
            (game / 'index.html').write_text('hail')
            upstream = base / 'sample.bin'
            upstream.write_bytes(b'crew')
            digest = hashlib.sha256(b'crew').hexdigest()
            item = dict(file='model/sample.bin', bytes=4, sha256=digest, url=upstream.as_uri())
            lock.write_text(json.dumps([item]))
            subprocess.run(['git', 'init', '-q', str(repo)], check=True)
            subprocess.run(['git', '-C', str(repo), 'add', '.'], check=True)
            subprocess.run(['git', '-C', str(repo), '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
                            'commit', '-qm', 'Pinned language asset'], check=True)
            receipt = publish_site.prepare(repo, stage)
            name = (Path(publish_site.ENTRY).parent / 'captain-language/v1/model/sample.bin').as_posix()
            self.assertEqual(receipt['files'][name], {'bytes': 4, 'sha256': digest})
            upstream.write_bytes(b'fake')
            with self.assertRaises(subprocess.CalledProcessError):
                publish_site.prepare(repo, base / 'bad')
            self.assertFalse((base / 'bad' / name).exists())
            self.assertFalse((base / 'bad' / publish_site.RECEIPT).exists())

    def test_preparation_uses_committed_bytes_and_excludes_private_or_uncommitted_files(self):
        with tempfile.TemporaryDirectory() as work:
            repo, stage = Path(work) / 'repo', Path(work) / 'stage'
            repo.mkdir()
            subprocess.run(['git', 'init', '-q', str(repo)], check=True)
            for name, text in [('index.html', 'root\n'), (publish_site.ENTRY, 'game\n'),
                               ('html-games/game.js', 'old\n'), ('private.txt', 'private\n')]:
                path = repo / name
                path.parent.mkdir(parents=True, exist_ok=True)
                path.write_bytes(text.encode())
            subprocess.run(['git', '-C', str(repo), 'add', '.'], check=True)
            subprocess.run(['git', '-C', str(repo), '-c', 'user.name=Test', '-c', 'user.email=test@example.invalid',
                            'commit', '-qm', 'fixture'], check=True)
            (repo / 'html-games/game.js').write_text('uncommitted', encoding='utf-8')
            (repo / 'html-games/untracked.js').write_text('untracked', encoding='utf-8')
            receipt = publish_site.prepare(repo, stage)
            self.assertEqual((stage / 'html-games/game.js').read_bytes(), b'old\n')
            self.assertNotIn('private.txt', receipt['files'])
            self.assertNotIn('html-games/untracked.js', receipt['files'])
            self.assertEqual(receipt['files']['html-games/game.js']['sha256'], publish_site.digest(io.BytesIO(b'old\n')))

    def test_paths_cannot_escape_the_public_site(self):
        for name in ['../index.html', '/index.html', 'html-games/../secret', 'html-games\\secret', '.git/config', 'README.md']:
            self.assertFalse(publish_site.public_path(name), name)
        self.assertTrue(publish_site.public_path(publish_site.ENTRY))

    def test_initial_comparison_checks_content_not_only_size(self):
        receipt = {'commit': 'a' * 40, 'files': {'html-games/a.js': {'bytes': 3, 'sha256': 'expected'}}}
        with patch.dict(os.environ, {f'VEXED_FTP_{key}': 'fixture' for key in ['HOST', 'USERNAME', 'PASSWORD']}):
            publisher = publish_site.Publisher('.', receipt, 'https://example.invalid')
        with patch.object(publish_site, 'remote_digest', return_value='different'):
            self.assertEqual(publisher.initial_match('html-games/a.js'), ('html-games/a.js', False))

    def test_failed_verification_does_not_publish_a_success_receipt_or_delete_old_files(self):
        receipt = {'commit': 'b' * 40, 'files': {publish_site.ENTRY: {'bytes': 1, 'sha256': 'new'}}}
        previous = {'files': {publish_site.ENTRY: {'bytes': 1, 'sha256': 'old'}, 'html-games/obsolete.js': {'sha256': 'old'}}}
        with patch.dict(os.environ, {f'VEXED_FTP_{key}': 'fixture' for key in ['HOST', 'USERNAME', 'PASSWORD']}):
            publisher = publish_site.Publisher('.', receipt, 'https://example.invalid')
        with tempfile.TemporaryDirectory() as work:
            publisher.stage = Path(work)
            with patch.object(publisher, 'previous', return_value=previous), \
                    patch.object(publisher, 'pending', return_value=set()), \
                    patch.object(publisher, 'connection') as connection, \
                    patch.object(publisher, 'upload') as upload, patch.object(publisher, 'verify', side_effect=RuntimeError('mismatch')):
                with self.assertRaisesRegex(RuntimeError, 'mismatch'):
                    publisher.deploy()
                self.assertNotIn(call(publish_site.RECEIPT), upload.call_args_list)
                connection.return_value.delete.assert_not_called()


if __name__ == '__main__':
    unittest.main()
