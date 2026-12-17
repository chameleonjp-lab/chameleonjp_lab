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


class FirstReleaseRehearsalTest(unittest.TestCase):
    # The admission log and the provider read are independent fixtures.
    # A matching synthetic epoch models a final read under the same locks,
    # not a guarantee about live GitHub admission or token permissions.
    def fixture(self):
        import copy
        summary, legacy_counts = count_snapshot()
        compat_bytes = jsonbytes(legacy_counts)
        before = dict(old, **{
            'public-stats.json': jsonbytes(summary),
            'ranking-index.json': jsonbytes({'path': 'ranking-index.json', 'data': {'games': [], 'stats': {}}}),
            'play-start.js': b'const spinnerSince = null;',
        })
        after = dict(before, **{
            'index.html': b'return GAMES.filter(game => game.slug !== "head_spinner" && isVisibleGame(game, hasLiveGamesCatalog));',
            'games.html': b'<h3 id="title-other">Other</h3>',
            'lab-catalog.js': b'const HIDDEN_GAME_CARD_SLUGS = new Set(["head_spinner"]);',
            'release.json': b'{"commit":"' + next_source.encode() + b'"}\n',
        })
        active_zip, proposed_zip = map(self.archive, (before, after))
        old_digest = digest(active_zip)
        ticket = {
            'epoch': 'fixture-final-read-7', 'checkpoint': 12, 'candidate': (72, 1), 'source': next_source,
            'old_intake': [(1, 'open', None), (2, 'accepted', (8, 1)), (3, 'accepted', (9, 2)),
                           (4, 'closed', None)],
            'active_pin': replace(old_release, sha256=old_digest),
            'counts_pin': CountWitness('c' * 40, digest(compat_bytes)),
            'candidate_digest': digest(proposed_zip),
            'display_hashes': {p: digest(after[p]) for p in approved_listing_paths},
        }
        moment = ticket['epoch']
        evidence = {
            'kind': 'isolated-fixture', 'epoch': moment, 'candidate': (72, 1),
            'locks': {
                'epoch': moment, 'acquisitions': [
                    self.lock('public-play-counts', moment, (91,)),
                    self.lock('lab-pages-production', moment, (92,)),
                ],
            },
            'old_listing': {
                'epoch': moment, 'workflow': '.github/workflows/public-play-counts.yml',
                'coverage_through': 4, 'reported_total': 2,
                'pages': [
                    {'after': None, 'next': 'second-page', 'runs': [(8, 1, 'completed')]},
                    {'after': 'second-page', 'next': None, 'runs': [(9, 2, 'completed')]},
                ],
            },
            'active': {
                'epoch': moment, 'package': active_zip, 'repository': 'chameleonjp-lab/chameleonjp_lab',
                'environment': 'github-pages', 'deployment_source': source,
                'status': {'state': 'success', 'log_url': prefix + '81/job/91'},
                'run': {'id': 81, 'status': 'completed', 'conclusion': 'success', 'run_attempt': 1,
                        'head_sha': source, 'path': '.github/workflows/public-play-counts.yml', 'event': 'schedule'},
                'jobs': [{'id': 91, 'name': 'deploy', 'status': 'completed', 'conclusion': 'success'}],
                'artifacts': [{'id': 101, 'name': 'github-pages', 'expired': False, 'digest': 'sha256:' + old_digest}],
                'logs': 'Creating Pages deployment with payload:\n\t"artifact_id": 101,\n'
                        'Created deployment for ' + source + ', ID: isolated\n',
            },
            'candidate_package': {'epoch': moment, 'owner': (72, 1), 'package': proposed_zip},
            'compat': {'epoch': moment, 'ref': 'c' * 40, 'content': compat_bytes, 'writes': ()},
        }
        for name in ('locks', 'old_listing', 'active', 'candidate_package', 'compat'):
            evidence[name]['checkpoint'] = ticket['checkpoint']
        return copy.deepcopy(ticket), copy.deepcopy(evidence), after

    @staticmethod
    def lock(group, epoch, pending):
        return {'group': group, 'epoch': epoch, 'owner': (72, 1), 'queue': 'max',
                'acquired': 6 if group == 'public-play-counts' else 7, 'released': None,
                'pending_before': pending, 'pending_after': pending}

    @staticmethod
    def archive(files):
        data = io.BytesIO()
        with tarfile.open(fileobj=data, mode='w') as tar:
            for name, content in files.items():
                info = tarfile.TarInfo(name)
                info.size = len(content)
                tar.addfile(info, io.BytesIO(content))
        package = io.BytesIO()
        with zipfile.ZipFile(package, mode='w') as z:
            item = zipfile.ZipInfo('artifact.tar')
            z.writestr(item, data.getvalue())
        return package.getvalue()

    def gate(self, ticket, observation):
        from unittest.mock import patch
        from verify_lab_listing_release import rehearse_first_listing
        with patch('verify_lab_listing_release.github_get', side_effect=AssertionError('offline only')):
            return rehearse_first_listing(ticket, observation)

    def test_rehearsal_keeps_existing_bytes_and_other_games_under_both_locks(self):
        ticket, observed, _ = self.fixture()
        self.assertEqual(self.gate(ticket, observed), 'ISOLATED_MATCH_ONLY')
        # Enumeration order is not a FIFO guarantee, but identities survive.
        observed['locks']['acquisitions'][0]['pending_before'] = (91, 93)
        observed['locks']['acquisitions'][0]['pending_after'] = (93, 91)
        self.assertEqual(self.gate(ticket, observed), 'ISOLATED_MATCH_ONLY')
        # The ordinary-counts path remains independent of the rehearsal.
        for count in (10, 11):
            public, compat = count_snapshot(count)
            self.assertTrue(approve_compat_counts(jsonbytes(compat), jsonbytes(public)))

    def test_empty_omitted_duplicated_or_stale_provider_lists_do_not_clear_old_writers(self):
        for variant in ('empty', 'missing-page', 'unknown-cursor', 'duplicate', 'stale', 'wrong-workflow', 'skipped-tail'):
            ticket, observed, _ = self.fixture()
            w = observed['old_listing']
            if variant == 'empty':
                w['pages'] = []
                w['reported_total'] = 0
            elif variant == 'missing-page':
                w['pages'].pop()
            elif variant == 'unknown-cursor':
                w['pages'][1]['after'] = 'unseen-page'
            elif variant == 'duplicate':
                w['pages'][1]['runs'] = [(8, 1, 'completed')]
            elif variant == 'stale':
                w['epoch'] = 'earlier-observation'
            elif variant == 'wrong-workflow':
                w['workflow'] = '.github/workflows/validate-lab.yml'
            else:
                w['coverage_through'] = 3
            with self.subTest(variant=variant), self.assertRaises(ReleaseRefusal):
                self.gate(ticket, observed)

    def test_wait_running_or_unbound_admission_are_not_terminal(self):
        for status in ('queued', 'waiting', 'requested', 'in_progress', None):
            ticket, observed, _ = self.fixture()
            observed['old_listing']['pages'][1]['runs'] = [(9, 2, status)]
            with self.subTest(status=status), self.assertRaises(ReleaseRefusal):
                self.gate(ticket, observed)
        for moment in ('unknown-admission', 'unmatched-late-admission'):
            ticket, observed, _ = self.fixture()
            ticket['old_intake'].insert(3, (4, 'unknown' if moment.startswith('unknown') else 'accepted', (10, 1)))
            ticket['old_intake'][-1] = (5, 'closed', None)
            observed['old_listing']['coverage_through'] = 5
            with self.subTest(moment=moment), self.assertRaises(ReleaseRefusal):
                self.gate(ticket, observed)

    def test_explicit_empty_intake_and_query_can_be_proved_without_bare_empty_list(self):
        ticket, observed, _ = self.fixture()
        ticket['old_intake'] = [(1, 'open', None), (2, 'closed', None)]
        observed['old_listing'].update({
            'coverage_through': 2, 'reported_total': 0,
            'pages': [{'after': None, 'next': None, 'runs': []}],
        })
        self.assertEqual(self.gate(ticket, observed), 'ISOLATED_MATCH_ONLY')
        ticket['old_intake'] = []
        with self.assertRaises(ReleaseRefusal):
            self.gate(ticket, observed)

    def test_outer_then_inner_must_hold_and_pending_cannot_be_replaced(self):
        for variant in ('inner-first', 'unowned', 'default-single', 'explicit-single', 'lost-pending',
                        'stale', 'released-after-scan', 'old-run-back-in-queue', 'read-before-lock'):
            ticket, observed, _ = self.fixture()
            locks = observed['locks']['acquisitions']
            if variant == 'inner-first':
                locks.reverse()
            elif variant == 'unowned':
                locks[0]['owner'] = (73, 1)
            elif variant in ('default-single', 'explicit-single'):
                locks[0]['queue'] = None if variant == 'default-single' else 'single'
                locks[0]['pending_after'] = (95,)
            elif variant == 'lost-pending':
                locks[1]['pending_after'] = (95,)
            elif variant == 'stale':
                locks[1]['epoch'] = 'previous-observation'
            elif variant == 'released-after-scan':
                locks[0]['released'] = 11
            elif variant == 'old-run-back-in-queue':
                locks[0]['pending_after'] = (91, 8)
            else:
                observed['old_listing']['checkpoint'] = 5
            with self.subTest(variant=variant), self.assertRaises(ReleaseRefusal):
                self.gate(ticket, observed)
        ticket, observed, _ = self.fixture()
        del observed['locks']
        observed['fenced'] = True
        with self.assertRaises(ReleaseRefusal):
            self.gate(ticket, observed)

    def test_candidate_is_not_an_old_completed_writer_or_a_pending_job(self):
        for other_attempt in (1, 3):
            ticket, observed, _ = self.fixture()
            ticket['old_intake'][1] = (2, 'accepted', (72, other_attempt))
            observed['old_listing']['pages'][0]['runs'] = [(72, other_attempt, 'completed')]
            with self.subTest(other_attempt=other_attempt), self.assertRaises(ReleaseRefusal):
                self.gate(ticket, observed)
        ticket, observed, _ = self.fixture()
        observed['locks']['acquisitions'][0]['pending_after'] = (91, 72)
        with self.assertRaises(ReleaseRefusal):
            self.gate(ticket, observed)

    def test_active_success_cannot_be_the_pending_candidate_run_even_at_another_attempt(self):
        for active_attempt in (1, 3):
            ticket, observed, _ = self.fixture()
            active = observed['active']
            ticket['active_pin'] = replace(ticket['active_pin'], run_id=72, attempt=active_attempt)
            active['run']['id'] = 72
            active['run']['run_attempt'] = active_attempt
            active['status']['log_url'] = prefix + '72/job/91'
            with self.subTest(active_attempt=active_attempt), self.assertRaises(ReleaseRefusal):
                self.gate(ticket, observed)

    def test_artifact_receipts_bytes_and_compat_ref_are_independent_checks(self):
        variants = ('active-attempt', 'active-log-or-job', 'active-id', 'active-raw', 'active-run',
                    'active-own-queued', 'active-environment', 'active-wrong-source',
                    'candidate-raw', 'candidate-previous-epoch', 'candidate-wrong-attempt',
                    'compat-ref', 'compat-bytes', 'compat-write', 'compat-write-unknown')
        for variant in variants:
            ticket, observed, _ = self.fixture()
            a = observed['active']
            if variant == 'active-attempt':
                a['run']['run_attempt'] = 2
            elif variant == 'active-log-or-job':
                a['status']['log_url'] = prefix + '81/job/92'
            elif variant == 'active-id':
                a['logs'] = a['logs'].replace('101', '102')
                a['artifacts'][0]['id'] = 102
            elif variant == 'active-raw':
                a['package'] += b'!'
            elif variant == 'active-run':
                a['status']['log_url'] = prefix + '82/job/91'
                a['run']['id'] = 82
            elif variant == 'active-own-queued':
                a['status'] = {'state': 'queued', 'log_url': prefix + '72/job/91'}
            elif variant == 'active-environment':
                a['environment'] = 'staging'
            elif variant == 'active-wrong-source':
                a['deployment_source'] = next_source
            elif variant == 'candidate-raw':
                observed['candidate_package']['package'] += b'!'
            elif variant == 'candidate-previous-epoch':
                observed['candidate_package']['epoch'] = 'old'
            elif variant == 'candidate-wrong-attempt':
                observed['candidate_package']['owner'] = (72, 2)
            elif variant == 'compat-ref':
                observed['compat']['ref'] = 'd' * 40
            elif variant == 'compat-bytes':
                observed['compat']['content'] += b'!'
            else:
                observed['compat']['writes'] = None if variant.endswith('unknown') else ('lab-public-counts',)
            with self.subTest(variant=variant), self.assertRaises(ReleaseRefusal):
                self.gate(ticket, observed)

    def test_a_valid_archive_hash_does_not_allow_extra_paths_or_unhidden_pages(self):
        for variant in ('same-count-rename', 'ranking', 'stats', 'receiver', 'lying-receipt', 'visible'):
            ticket, observed, after = self.fixture()
            if variant == 'same-count-rename':
                after['renamed.json'] = after.pop('ranking-index.json')
            elif variant == 'visible':
                after['games.html'] = b'<h3 id="title-head_spinner">Visible</h3>'
                ticket['display_hashes']['games.html'] = digest(after['games.html'])
            else:
                name = {'ranking': 'boards/example.json', 'stats': 'public-stats.json',
                        'receiver': 'play-start.js', 'lying-receipt': 'release.json'}[variant]
                after[name] += b'!'
            observed['candidate_package']['package'] = self.archive(after)
            ticket['candidate_digest'] = digest(observed['candidate_package']['package'])
            with self.subTest(variant=variant), self.assertRaises(ReleaseRefusal):
                self.gate(ticket, observed)


if __name__ == '__main__':
    unittest.main()
