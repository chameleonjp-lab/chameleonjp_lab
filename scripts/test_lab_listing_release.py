import hashlib
import io
import json
import tarfile
import unittest
import zipfile
from dataclasses import replace

from verify_lab_listing_release import (
    ActiveRelease, CountWitness, ReleaseRefusal, approve_compat_counts, approve_first,
    approved_listing_paths, may_publish_ordinary, no_old_writers,
    read_pages_zip, reconcile_active,
)

digest = lambda x: hashlib.sha256(x).hexdigest()
source = 'a' * 40
next_source = 'b' * 40
prefix = 'https://github.com/chameleonjp-lab/chameleonjp_lab/actions/runs/'
old_release = ActiveRelease(81, 1, 91, 101, 'd' * 64, source)
counts = CountWitness('c' * 40, 'e' * 64)
old = {'index.html': b'old index', 'games.html': b'old guide', 'lab-catalog.js': b'old catalog',
       'public-stats.json': b'ordinary summary', 'ranking-index.json': b'index',
       'boards/example.json': b'board', 'special/example.json': b'special',
       'play-start.js': b'closed', 'release.json': b'{"commit":"' + source.encode() + b'"}\n'}
candidate = dict(old, **{'index.html': b'new index', 'games.html': b'new guide',
                        'lab-catalog.js': b'new catalog',
                        'release.json': b'{"commit":"' + next_source.encode() + b'"}\n'})
pins = {path: digest(candidate[path]) for path in approved_listing_paths}
def verify(after=candidate, previous=old_release, tip=counts, fenced=True, write_counts=False):
    return approve_first(old, after, pins, old_release, previous, counts, tip,
                         next_source, fenced=fenced, write_counts=write_counts)

def count_snapshot(count=10, time='2026-12-17T14:59:59Z'):
    summary = dict.fromkeys(('ranked_players', 'total_plays', 'today_plays', 'last_7_plays', 'last_30_plays'), count)
    monthly = [{'game_slug': 'another_game', 'play_count': count}]
    public = {'schema_version': 1, 'generated_at': time, 'games': [{'game_slug': 'another_game'}],
              'stats': {'another_game': {'total_play_count': count}}, 'summary': summary.copy(), 'monthly': monthly.copy()}
    compat = {'version': 1, 'asOf': time, 'summary': summary.copy(), 'monthly': monthly.copy(), 'liquid': 0}
    return public, compat


def jsonbytes(obj):
    return json.dumps(obj).encode()


class ListingReleaseTest(unittest.TestCase):
    def test_ordinary_compat_counts_preserve_unrelated_updates_and_jst_rollover(self):
        for count, time in [(10, '2026-12-17T14:59:59Z'), (11, '2026-12-17T15:00:00Z')]:
            public, compat = count_snapshot(count, time)
            # Pure validation intentionally needs no Pages API, publication
            # receipt, prior count value, or credentials for unrelated counts.
            self.assertTrue(approve_compat_counts(jsonbytes(compat), jsonbytes(public)))
            self.assertTrue(approve_compat_counts(jsonbytes(compat)))

    def test_held_actor_rejected_even_at_zero_before_compat_push(self):
        for count in (0, 11):
            for field in ('stats', 'games', 'monthly'):
                public, compat = count_snapshot()
                if field == 'stats':
                    public[field]['head_spinner'] = {'total_play_count': count}
                elif field == 'games':
                    public[field].append({'game_slug': 'head_spinner'})
                else:
                    public[field].append({'game_slug': 'head_spinner', 'play_count': count})
                with self.subTest(shape=field, count=count), self.assertRaises(ReleaseRefusal):
                    approve_compat_counts(jsonbytes(compat), jsonbytes(public))
            public, compat = count_snapshot()
            compat['monthly'].append({'game_slug': 'head_spinner', 'play_count': count})
            with self.subTest(shape='compat', count=count), self.assertRaises(ReleaseRefusal):
                approve_compat_counts(jsonbytes(compat))
            with self.assertRaises(ReleaseRefusal):
                approve_compat_counts(jsonbytes(compat), jsonbytes(public))

    def test_count_documents_reject_malformed_unexpected_or_different_source(self):
        public, compat = count_snapshot()
        for bad in (dict(compat, unknown=[]), dict(compat, monthly=None), dict(compat, liquid=True),
                    dict(compat, asOf='not a timestamp'), dict(compat, asOf='2026-12-17T15:00:00'),
                    dict(compat, monthly=[{'game_slug': 'another_game', 'play_count': -1}]),
                    dict(compat, monthly=compat['monthly'] * 2)):
            with self.assertRaises(ReleaseRefusal):
                approve_compat_counts(jsonbytes(bad))
        for bad in (dict(public, daily=[]), dict(public, rows=[]), dict(public, schema_version=2),
                    dict(public, generated_at='2026-12-17T15:00:00Z'),
                    dict(public, monthly=[{'game_slug': 'another_game', 'play_count': 11}])):
            with self.assertRaises(ReleaseRefusal):
                approve_compat_counts(jsonbytes(compat), jsonbytes(bad))
        headless_bytes=jsonbytes(compat)
        repeated=headless_bytes.replace(b'"version": 1',b'"version": 1, "version": 1')
        with self.assertRaises(ReleaseRefusal):
            approve_compat_counts(repeated)
    def test_exact_initial_snapshot(self):
        self.assertTrue(verify())

    def test_protected_paths_and_equal_count_rename(self):
        for name in ('public-stats.json', 'ranking-index.json', 'boards/example.json',
                     'special/example.json', 'play-start.js', 'release.json',
                     'index.html', 'games.html', 'lab-catalog.js'):
            with self.subTest(name=name), self.assertRaises(ReleaseRefusal):
                verify(dict(candidate, **{name: candidate[name] + b'!'}))
        changed = dict(candidate)
        changed['renamed.json'] = changed.pop('ranking-index.json')
        with self.assertRaises(ReleaseRefusal):
            verify(changed)

    def test_same_source_is_not_same_release(self):
        with self.assertRaises(ReleaseRefusal):
            verify(previous=replace(old_release, artifact_id=102))
        with self.assertRaises(ReleaseRefusal):
            verify(previous=replace(old_release, attempt=2))

    def test_stats_branch_advanced_even_if_pages_did_not(self):
        for tip in [replace(counts, ref='1' * 40), replace(counts, content_sha='2' * 64)]:
            with self.subTest(tip=tip), self.assertRaises(ReleaseRefusal):
                verify(tip=tip)
        with self.assertRaises(ReleaseRefusal):
            verify(fenced=False)
        with self.assertRaises(ReleaseRefusal):
            verify(write_counts=True)

    def test_only_known_terminal_older_writers_are_clear(self):
        self.assertTrue(no_old_writers(['completed']))
        for statuses in (['queued'], ['in_progress'], [None], ['completed', 'waiting']):
            self.assertFalse(no_old_writers(statuses))

    def test_active_record_requires_bound_attempt_job_and_artifact(self):
        status = {'state': 'success', 'log_url': prefix + '81/job/91'}
        run = {'id': 81, 'status': 'completed', 'conclusion': 'success', 'run_attempt': 1,
               'head_sha': source, 'path': '.github/workflows/public-play-counts.yml', 'event': 'schedule'}
        jobs = [{'id': 91, 'name': 'deploy', 'status': 'completed', 'conclusion': 'success'}]
        artifacts = [{'id': 101, 'name': 'github-pages', 'expired': False, 'digest': 'sha256:' + 'd' * 64}]
        logs = 'Creating Pages deployment with payload:\n\t"artifact_id": 101,\nCreated deployment for ' + source + ', ID: unchanged\n'
        args = (status, run, jobs, artifacts, logs)
        self.assertEqual(reconcile_active(*args), old_release)
        for index, value in [(0, dict(status, log_url='')), (1, dict(run, event='pull_request')),
                             (2, [dict(jobs[0], id=92)]), (3, [dict(artifacts[0], expired=True)]),
                             (4, logs.replace('101', '102')), (4, logs + logs)]:
            altered = list(args)
            altered[index] = value
            with self.subTest(index=index), self.assertRaises(ReleaseRefusal):
                reconcile_active(*altered)

    def test_archive_rejects_non_file_paths_without_extracting(self):
        def artifact(names):
            stream = io.BytesIO()
            with tarfile.open(fileobj=stream, mode='w') as tar:
                for name in names:
                    entry = tarfile.TarInfo(name)
                    entry.size = 1
                    tar.addfile(entry, io.BytesIO(b'x'))
            zbytes = io.BytesIO()
            with zipfile.ZipFile(zbytes, mode='w') as archive:
                archive.writestr('artifact.tar', stream.getvalue())
            return zbytes.getvalue()
        self.assertEqual(read_pages_zip(artifact(['./boards/game.json'])), {'boards/game.json': b'x'})
        for names in [['../unrelated'], ['/outside'], ['one', 'ONE'], ['C:\\other']]:
            with self.subTest(names=names), self.assertRaises(ReleaseRefusal):
                read_pages_zip(artifact(names))

    def test_published_markers_are_required_and_non_head_counts_may_update(self):
        active = {'index.html': b'return GAMES.filter(game => game.slug !== "head_spinner" && isVisibleGame(game, hasLiveGamesCatalog));',
                  'games.html': b'<h3 id="title-other">Other</h3>',
                  'lab-catalog.js': b'const HIDDEN_GAME_CARD_SLUGS = new Set([\n    "head_spinner",\n  ]);',
                  'play-start.js': b'const spinnerSince = null;',
                  'public-stats.json': jsonbytes(count_snapshot(44)[0]),
                  'ranking-index.json': jsonbytes({'path': 'ranking-index.json',
                                                   'data': {'games': [], 'stats': {}}})}
        self.assertTrue(may_publish_ordinary(active))
        monthly_only, _ = count_snapshot(44)
        monthly_only['monthly'].append({'game_slug': 'head_spinner', 'play_count': 0})
        self.assertFalse(may_publish_ordinary(dict(active, **{'public-stats.json': jsonbytes(monthly_only)})))
        for path in ('boards/head_spinner.json', 'special/head_spinner.json'):
            self.assertFalse(may_publish_ordinary(dict(active, **{path: b'{}'})))
        for ranking in ({'games': [{'game_slug': 'head_spinner'}], 'stats': {}},
                        {'games': [], 'stats': {'head_spinner': {'total_play_count': 0}}}):
            with self.subTest(ranking=ranking):
                self.assertFalse(may_publish_ordinary(dict(active, **{'ranking-index.json':
                    jsonbytes({'path': 'ranking-index.json', 'data': ranking})})))
        for path, value in [('index.html', b'old'), ('games.html', b'<h3 id="title-head_spinner">old</h3>'),
                            ('play-start.js', b'const spinnerSince = 1;'),
                            ('public-stats.json', b'{"games":[],"stats":{"head_spinner":{"total_play_count":0}}}')]:
            self.assertFalse(may_publish_ordinary(dict(active, **{path: value})))

if __name__ == '__main__':
    unittest.main()
