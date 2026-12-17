"""Read-only evidence checks for the Lab Pages non-listing transition.

The first-release check accepts an already approved, locally built package; it
does not dispatch or publish it. Existing automated Pages jobs may proceed
only after the active release and their own package prove the non-listing.
"""
from dataclasses import dataclass
from datetime import datetime
from hashlib import sha256
from io import BytesIO
from pathlib import Path
import json
import os
import re
import subprocess
import sys
import tarfile
import zipfile

REPO = 'chameleonjp-lab/chameleonjp_lab'
LOG_PREFIX = 'https://github.com/' + REPO + '/actions/runs/'
WORKFLOWS = {
    ('schedule', '.github/workflows/public-play-counts.yml'),
    ('workflow_dispatch', '.github/workflows/public-play-counts.yml'),
    ('push', '.github/workflows/validate-lab.yml'),
}
SOURCE = re.compile(r'[a-f0-9]{40}')
DIGEST = re.compile(r'[a-f0-9]{64}')
SLUG = re.compile(r'[a-z0-9][a-z0-9_]{0,95}')
HELD_SLUG = 'head_spinner'
SUMMARY_FIELDS = {'ranked_players', 'total_plays', 'today_plays', 'last_7_plays', 'last_30_plays'}
approved_listing_paths = ('index.html', 'games.html', 'lab-catalog.js')
LIMIT = 32 * 1024 * 1024


class ReleaseRefusal(RuntimeError):
    pass


@dataclass(frozen=True)
class ActiveRelease:
    run_id: int
    attempt: int
    job_id: int
    artifact_id: int
    sha256: str
    source: str


@dataclass(frozen=True)
class CountWitness:
    ref: str
    content_sha: str


def digest(value):
    return sha256(value).hexdigest()


def no_old_writers(statuses):
    return all(item == 'completed' for item in statuses)


def reconcile_active(status, run, jobs, artifacts, logs):
    url = re.fullmatch(re.escape(LOG_PREFIX) + r'([1-9]\d*)/job/([1-9]\d*)', status.get('log_url') or '')
    source = run.get('head_sha', '')
    if (status.get('state') != 'success' or not url or int(url[1]) != run.get('id')
            or (run.get('event'), run.get('path')) not in WORKFLOWS
            or run.get('status') != 'completed' or run.get('conclusion') != 'success'
            or not SOURCE.fullmatch(source)):
        raise ReleaseRefusal('Unbound successful Pages run')
    attempt = run.get('run_attempt')
    if type(attempt) is not int or attempt < 1:
        raise ReleaseRefusal('Missing run attempt')
    job_id = int(url[2])
    matches = [j for j in jobs if j.get('id') == job_id and j.get('name') == 'deploy'
               and j.get('status') == 'completed' and j.get('conclusion') == 'success']
    # This is a deploy-pages action log, not run stdout or a shell echo of YAML.
    ids = re.findall(r'(?m)^[^\r\n]*\t"artifact_id": ([1-9]\d*),?\s*$', logs)
    if (len(matches) != 1 or len(ids) != 1
            or 'Creating Pages deployment with payload:' not in logs
            or f'Created deployment for {source}, ID:' not in logs):
        raise ReleaseRefusal('Unbound production deployment and uploaded artifact')
    artifact_id = int(ids[0])
    named = [a for a in artifacts if a.get('name') == 'github-pages' and a.get('expired') is False]
    if len(named) != 1 or named[0].get('id') != artifact_id:
        raise ReleaseRefusal('Artifact was not uniquely bound to the deploy job')
    checksum = re.fullmatch(r'sha256:([a-f0-9]{64})', named[0].get('digest') or '')
    if not checksum:
        raise ReleaseRefusal('Unverified GitHub artifact digest')
    return ActiveRelease(run['id'], attempt, job_id, artifact_id, checksum[1], source)


def approve_first(before, after, display_hashes, expected_active, seen_active,
                  expected_counts, seen_counts, new_source, *, fenced, write_counts):
    if (not fenced or write_counts or seen_active != expected_active
            or seen_counts != expected_counts or not SOURCE.fullmatch(new_source)
            or new_source == expected_active.source):
        raise ReleaseRefusal('Publication or counts baseline moved')
    if set(before) != set(after) or set(display_hashes) != set(approved_listing_paths):
        raise ReleaseRefusal('Unexpected public paths')
    stamp = lambda s: ('{"commit":"' + s + '"}\n').encode()
    if before.get('release.json') != stamp(expected_active.source) or after.get('release.json') != stamp(new_source):
        raise ReleaseRefusal('Wrong release receipt')
    for name in before:
        if name in approved_listing_paths:
            allowed = digest(after[name]) == display_hashes[name] and after[name] != before[name]
        elif name == 'release.json':
            allowed = True
        else:
            allowed = after[name] == before[name]
        if not allowed:
            raise ReleaseRefusal('Unexpected public bytes: ' + name)
    return True


def parse_counts(raw):
    def unique(pairs):
        values = {}
        for key, value in pairs:
            if key in values:
                raise ReleaseRefusal('Duplicate JSON member in count evidence')
            values[key] = value
        return values

    def not_number(_value):
        raise ReleaseRefusal('Invalid JSON number in count evidence')

    if len(raw) > LIMIT:
        raise ReleaseRefusal('Count evidence too large')
    value = json.loads(raw, object_pairs_hook=unique, parse_constant=not_number)
    if not isinstance(value, dict):
        raise ReleaseRefusal('Invalid count evidence')
    return value


def safe_count(value):
    return type(value) is int and 0 <= value <= 2**53 - 1


def valid_count_stamp(value):
    if not isinstance(value, str) or 'T' not in value:
        return False
    try:
        stamp = datetime.fromisoformat(value.replace('Z', '+00:00'))
        return stamp.tzinfo is not None and stamp.utcoffset() is not None
    except ValueError:
        return False


def check_game_rows(rows, *, monthly=False):
    if not isinstance(rows, list):
        raise ReleaseRefusal('Missing game rows in count evidence')
    seen = set()
    for row in rows:
        if not isinstance(row, dict):
            raise ReleaseRefusal('Invalid game row in count evidence')
        slug = row.get('game_slug')
        if not isinstance(slug, str) or not SLUG.fullmatch(slug) or slug in seen:
            raise ReleaseRefusal('Invalid or duplicate game slug in count evidence')
        if slug == HELD_SLUG:
            raise ReleaseRefusal('Held game in ordinary count evidence')
        if monthly and (set(row) != {'game_slug', 'play_count'} or not safe_count(row['play_count'])):
            raise ReleaseRefusal('Invalid monthly count evidence')
        seen.add(slug)


def visible_snapshot(raw):
    doc = parse_counts(raw)
    stats = doc.get('stats')
    summary = doc.get('summary')
    if (set(doc) != {'schema_version', 'generated_at', 'games', 'stats', 'monthly', 'summary'}
            or type(doc.get('schema_version')) is not int or doc['schema_version'] != 1
            or not valid_count_stamp(doc.get('generated_at'))
            or not isinstance(summary, dict) or set(summary) != SUMMARY_FIELDS
            or not all(map(safe_count, summary.values()))
            or not isinstance(stats, dict) or HELD_SLUG in stats
            or not all(SLUG.fullmatch(slug) for slug in stats)):
        raise ReleaseRefusal('Missing or held per-game statistics')
    check_game_rows(doc.get('games'))
    check_game_rows(doc.get('monthly'), monthly=True)
    return doc


def approve_compat_counts(compat_raw, public_raw=None):
    """Validate independently of Pages deployment history or availability.

    Never call this as a first listing-only release permission. That mode
    permits no counts write at all, and uses the frozen tip/content witness.
    """
    doc = parse_counts(compat_raw)
    summary = doc.get('summary')
    if (set(doc) != {'version', 'asOf', 'summary', 'monthly', 'liquid'}
            or type(doc['version']) is not int or doc['version'] != 1
            or not valid_count_stamp(doc['asOf'])
            or not isinstance(summary, dict) or set(summary) != SUMMARY_FIELDS
            or not all(map(safe_count, summary.values())) or not safe_count(doc['liquid'])):
        raise ReleaseRefusal('Unrecognized compatibility count document')
    check_game_rows(doc['monthly'], monthly=True)
    if public_raw is not None:
        public = visible_snapshot(public_raw)
        if (type(public.get('schema_version')) is not int or public['schema_version'] != 1
                or public.get('generated_at') != doc['asOf'] or public['monthly'] != doc['monthly']):
            raise ReleaseRefusal('Count documents are not from the same snapshot')
    return True


def may_publish_ordinary(files):
    try:
        visible_snapshot(files['public-stats.json'])
        if any(f'{prefix}/{HELD_SLUG}.json' in files for prefix in ('boards', 'special')):
            raise ReleaseRefusal('Unexpected ranking path for held game')
        ranking = parse_counts(files['ranking-index.json'])
        data = ranking.get('data')
        if (ranking.get('path') != 'ranking-index.json' or not isinstance(data, dict)
                or set(data) != {'games', 'stats'} or not isinstance(data.get('stats'), dict)
                or HELD_SLUG in data['stats']):
            raise ReleaseRefusal('Missing or held ranking index')
        check_game_rows(data['games'])
        hidden = re.search(rb'HIDDEN_GAME_CARD_SLUGS\s*=\s*new Set\(\[([\s\S]*?)\]\);',
                           files['lab-catalog.js'])
        return bool(hidden and b'"head_spinner"' in hidden[1]
                    and b'game.slug !== "head_spinner" && isVisibleGame(game, hasLiveGamesCatalog)' in files['index.html']
                    and b'id="title-head_spinner"' not in files['games.html']
                    and b'const spinnerSince = null;' in files['play-start.js'])
    except (KeyError, ValueError, TypeError, ReleaseRefusal):
        return False


def read_pages_zip(raw):
    if len(raw) > LIMIT:
        raise ReleaseRefusal('Pages artifact exceeds review limit')
    with zipfile.ZipFile(BytesIO(raw)) as z:
        members = z.infolist()
        if (len(members) != 1 or members[0].filename != 'artifact.tar'
                or members[0].file_size > LIMIT or members[0].flag_bits & 1):
            raise ReleaseRefusal('Unexpected Pages archive')
        with tarfile.open(fileobj=BytesIO(z.read(members[0])), mode='r:') as t:
            seen, files = set(), {}
            for item in t.getmembers():
                name = item.name.removeprefix('./').removesuffix('/')
                if name in ('', '.') and item.isdir():
                    name = '.'
                elif (any(v in ('', '.', '..') for v in name.split('/'))
                      or any(ord(v) < 32 or ord(v) == 127 for v in name)
                      or '\\' in name or ':' in name):
                    raise ReleaseRefusal('Invalid public path')
                key = name.casefold()
                if key in seen or not (item.isfile() or item.isdir()) or item.size > LIMIT or len(seen) >= 2000:
                    raise ReleaseRefusal('Duplicate or unsupported archive member')
                seen.add(key)
                if item.isfile():
                    files[name] = t.extractfile(item).read()
            return files


def github_get(endpoint, *, raw=False):
    reply = subprocess.run(['gh', 'api', '--method', 'GET', f'/repos/{REPO}/{endpoint}'],
                           capture_output=True, timeout=35, check=False)
    if reply.returncode or len(reply.stdout) > LIMIT:
        raise ReleaseRefusal('GitHub read-only deployment evidence unavailable')
    return reply.stdout if raw else json.loads(reply.stdout)


def read_active(current_run):
    deployments = github_get('deployments?environment=github-pages&per_page=12')
    for deployment in deployments:
        if deployment.get('environment') != 'github-pages' or type(deployment.get('id')) is not int:
            raise ReleaseRefusal('Unexpected GitHub deployment record')
        statuses = github_get(f"deployments/{deployment['id']}/statuses?per_page=1")
        if len(statuses) != 1:
            raise ReleaseRefusal('Unknown latest deployment status')
        status = statuses[0]
        url = status.get('log_url') or ''
        own = re.fullmatch(re.escape(LOG_PREFIX) + str(current_run) + r'/job/[1-9]\d*', url)
        if status.get('state') == 'inactive' or (own and status.get('state') in ('queued', 'pending', 'in_progress')):
            continue
        route = re.fullmatch(re.escape(LOG_PREFIX) + r'([1-9]\d*)/job/([1-9]\d*)', url)
        if (status.get('state') != 'success' or not route or
                status.get('environment_url') != 'https://chameleonjp-lab.github.io/chameleonjp_lab/'):
            raise ReleaseRefusal('Latest production deployment is not uniquely verified')
        run_id, job_id = map(int, route.groups())
        run = github_get(f'actions/runs/{run_id}')
        if type(run.get('run_attempt')) is not int or deployment.get('sha') != run.get('head_sha'):
            raise ReleaseRefusal('Deployment and source SHA disagree')
        jobs = github_get(f"actions/runs/{run_id}/attempts/{run['run_attempt']}/jobs?per_page=100")
        artifacts = github_get(f'actions/runs/{run_id}/artifacts?per_page=100')
        if jobs.get('total_count') != len(jobs.get('jobs', [])) or artifacts.get('total_count') != len(artifacts.get('artifacts', [])):
            raise ReleaseRefusal('Incomplete GitHub run evidence')
        logs = github_get(f'actions/jobs/{job_id}/logs', raw=True).decode()
        return reconcile_active(status, run, jobs['jobs'], artifacts['artifacts'], logs)
    raise ReleaseRefusal('No verifiable active Pages deployment')
    

def checked_package(artifact_id, checksum):
    if type(artifact_id) is not int or artifact_id < 1 or not DIGEST.fullmatch(checksum or ''):
        raise ReleaseRefusal('Invalid Pages reference')
    raw = github_get(f'actions/artifacts/{artifact_id}/zip', raw=True)
    if digest(raw) != checksum:
        raise ReleaseRefusal('Artifact bytes changed')
    return read_pages_zip(raw)


def guard_ordinary(run_id, source):
    active = read_active(run_id)
    active_files = checked_package(active.artifact_id, active.sha256)
    if not may_publish_ordinary(active_files):
        raise ReleaseRefusal('First non-listing deployment requires a separately approved release')
    artifacts = github_get(f'actions/runs/{run_id}/artifacts?per_page=100')
    if artifacts.get('total_count') != len(artifacts.get('artifacts', [])):
        raise ReleaseRefusal('Incomplete current artifact list')
    items = [x for x in artifacts['artifacts'] if x.get('name') == 'github-pages' and x.get('expired') is False]
    if len(items) != 1:
        raise ReleaseRefusal('Current Pages artifact not unique')
    checksum = re.fullmatch(r'sha256:([a-f0-9]{64})', items[0].get('digest') or '')
    if not checksum:
        raise ReleaseRefusal('Current Pages artifact is unverified')
    output = checked_package(items[0]['id'], checksum[1])
    stamp = ('{"commit":"' + source + '"}\n').encode()
    if output.get('release.json') != stamp or not may_publish_ordinary(output):
        raise ReleaseRefusal('Pages package would open the listing or lacks this commit')



# This is an offline fixture model. It never reads GitHub, acquires a lock, or
# grants publication authority. The test driver supplies separate admission
# truth and a provider observation from the same synthetic checkpoint.
REHEARSAL_WORKFLOW = '.github/workflows/public-play-counts.yml'
REHEARSAL_LOCKS = ('public-play-counts', 'lab-pages-production')


def _fixture_run_key(value):
    return (type(value) is tuple and len(value) == 2
            and all(type(item) is int and item > 0 for item in value))


def _rehearsal_old_runs(intake, observed):
    if len(intake) < 2 or intake[0] != (1, 'open', None):
        raise ReleaseRefusal('Missing complete fixture intake')
    cutoff = len(intake)
    if intake[-1] != (cutoff, 'closed', None):
        raise ReleaseRefusal('Old fixture intake is not closed')
    admitted = set()
    for sequence, item in enumerate(intake[1:-1], 2):
        cursor, state, key = item
        if cursor != sequence or state != 'accepted' or not _fixture_run_key(key) or key in admitted:
            raise ReleaseRefusal('Unknown, late, or duplicate old-run acceptance')
        admitted.add(key)
    if (observed['workflow'] != REHEARSAL_WORKFLOW or observed['coverage_through'] != cutoff
            or type(observed['reported_total']) is not int or observed['reported_total'] != len(admitted)):
        raise ReleaseRefusal('Incomplete or unrelated old-run list')
    pages = observed['pages']
    if not pages:
        raise ReleaseRefusal('Empty response is not proof of old-run absence')
    seen, cursors, after = {}, set(), None
    for i, page in enumerate(pages):
        if page['after'] != after:
            raise ReleaseRefusal('Missing, repeated or out-of-order old-run page')
        after = page['next']
        if i == len(pages) - 1:
            if after is not None:
                raise ReleaseRefusal('Truncated old-run list')
        elif not isinstance(after, str) or not after or after in cursors:
            raise ReleaseRefusal('Invalid or repeated old-run cursor')
        cursors.add(after)
        for run_id, attempt, status in page['runs']:
            key = (run_id, attempt)
            if not _fixture_run_key(key) or key not in admitted or key in seen:
                raise ReleaseRefusal('Unbound or duplicate old run/attempt')
            seen[key] = status
    if set(seen) != admitted or not no_old_writers(seen.values()):
        raise ReleaseRefusal('Old fixture writers are unresolved')
    return {run_id for run_id, _ in admitted}


def _rehearsal_locks(lock_read, epoch, checkpoint, candidate, old_ids):
    acquisitions = lock_read['acquisitions']
    if tuple(lock['group'] for lock in acquisitions) != REHEARSAL_LOCKS:
        raise ReleaseRefusal('Fixture locks must be acquired outer then inner')
    previous = 0
    for lock in acquisitions:
        at = lock['acquired']
        if (lock['epoch'] != epoch or lock['owner'] != candidate or type(at) is not int
                or not previous < at < checkpoint or lock['released'] is not None):
            raise ReleaseRefusal('Fixture lock ownership was not held through the final read')
        previous = at
        before, after = lock['pending_before'], lock['pending_after']
        if any(type(run_id) is not int or run_id <= 0 for run_id in (*before, *after)):
            raise ReleaseRefusal('Unknown fixture pending job identity')
        if (lock['queue'] != 'max' or len(set(before)) != len(before) or len(set(after)) != len(after)
                or not set(before) <= set(after) or old_ids & set(after) or candidate[0] in after):
            raise ReleaseRefusal('Fixture queue may replace a pending job or let an old run return')


def rehearse_first_listing(fixture, observation):
    """Return an isolated match, never a production permit or publish action."""
    try:
        if observation['kind'] != 'isolated-fixture':
            raise ReleaseRefusal('This check accepts isolated fixtures only')
        epoch, checkpoint = fixture['epoch'], fixture['checkpoint']
        candidate, source = fixture['candidate'], fixture['source']
        if (not isinstance(epoch, str) or not epoch or type(checkpoint) is not int or checkpoint < 4
                or not _fixture_run_key(candidate) or not SOURCE.fullmatch(source)
                or observation['epoch'] != epoch or observation['candidate'] != candidate):
            raise ReleaseRefusal('Unbound fixture checkpoint or candidate')
        for name in ('locks', 'old_listing', 'active', 'candidate_package', 'compat'):
            read = observation[name]
            if read['epoch'] != epoch or read['checkpoint'] != checkpoint:
                raise ReleaseRefusal('Stale or mixed fixture observation: ' + name)
        if len(fixture['old_intake']) >= checkpoint:
            raise ReleaseRefusal('Old fixture intake had not closed at the final read')
        old_ids = _rehearsal_old_runs(fixture['old_intake'], observation['old_listing'])
        if candidate[0] in old_ids:
            raise ReleaseRefusal('Candidate fixture run appears in old writer enrollment')
        _rehearsal_locks(observation['locks'], epoch, checkpoint, candidate, old_ids)

        active, proposed = observation['active'], observation['candidate_package']
        if active['repository'] != REPO or active['environment'] != 'github-pages':
            raise ReleaseRefusal('Unrelated fixture deployment')
        seen = reconcile_active(active['status'], active['run'], active['jobs'],
                                active['artifacts'], active['logs'])
        if (seen.run_id == candidate[0] or active['deployment_source'] != seen.source
                or seen != fixture['active_pin']
                or digest(active['package']) != seen.sha256 or proposed['owner'] != candidate
                or digest(proposed['package']) != fixture['candidate_digest']):
            raise ReleaseRefusal('Unbound fixture artifact or Pages payload')
        counts = observation['compat']
        if not SOURCE.fullmatch(counts['ref']) or counts['writes'] != ():
            raise ReleaseRefusal('A listing-only fixture must not request a data write')
        witnessed = CountWitness(counts['ref'], digest(counts['content']))
        if witnessed != fixture['counts_pin']:
            raise ReleaseRefusal('Compatibility reference or digest moved at the fixture checkpoint')
        approve_compat_counts(counts['content'])
        before, after = map(read_pages_zip, (active['package'], proposed['package']))
        approve_first(before, after, fixture['display_hashes'], fixture['active_pin'], seen,
                      fixture['counts_pin'], witnessed, source, fenced=True, write_counts=False)
        if not may_publish_ordinary(after):
            raise ReleaseRefusal('Fixture must prove non-listing and held counting/ranking state')
        return 'ISOLATED_MATCH_ONLY'
    except (AttributeError, IndexError, KeyError, OSError, TypeError, ValueError,
            zipfile.BadZipFile, tarfile.TarError) as exc:
        raise ReleaseRefusal('Incomplete isolated first-release evidence') from exc


if __name__ == '__main__':
    try:
        source = os.environ['GITHUB_SHA']
        if (os.environ.get('GITHUB_REPOSITORY') != REPO
                or os.environ.get('GITHUB_REF') != 'refs/heads/main' or not SOURCE.fullmatch(source)):
            raise ReleaseRefusal('No permission to check an unapproved deployment route')
        args = sys.argv[1:]
        if args == ['ordinary']:
            guard_ordinary(int(os.environ['GITHUB_RUN_ID']), source)
        elif args and args[0] == 'ordinary-counts' and len(args) in (2, 3):
            if os.environ.get('GITHUB_EVENT_NAME') not in ('schedule', 'workflow_dispatch'):
                raise ReleaseRefusal('No counts write on this event')
            approve_compat_counts(Path(args[1]).read_bytes(), Path(args[2]).read_bytes() if len(args) == 3 else None)
        else:
            raise ReleaseRefusal('No permission to check an unapproved deployment route')
    except (ReleaseRefusal, KeyError, ValueError, TypeError, OSError, zipfile.BadZipFile,
            tarfile.TarError, subprocess.SubprocessError) as exc:
        print(str(exc) if isinstance(exc, ReleaseRefusal) else 'Unverified Pages evidence', file=sys.stderr)
        sys.exit(1)
