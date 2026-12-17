"""Read-only evidence checks for the Lab Pages non-listing transition.

The first-release check accepts an already approved, locally built package; it
does not dispatch or publish it. Existing automated Pages jobs may proceed
only after the active release and their own package prove the non-listing.
"""
from dataclasses import dataclass
from hashlib import sha256
from io import BytesIO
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


def may_publish_ordinary(files):
    try:
        stats = json.loads(files['public-stats.json'])
        hidden = re.search(rb'HIDDEN_GAME_CARD_SLUGS\s*=\s*new Set\(\[([\s\S]*?)\]\);',
                           files['lab-catalog.js'])
        return bool(hidden and b'"head_spinner"' in hidden[1]
                    and b'game.slug !== "head_spinner" && isVisibleGame(game, hasLiveGamesCatalog)' in files['index.html']
                    and b'id="title-head_spinner"' not in files['games.html']
                    and b'const spinnerSince = null;' in files['play-start.js']
                    and isinstance(stats['stats'], dict) and 'head_spinner' not in stats['stats']
                    and isinstance(stats['games'], list)
                    and not any(g['game_slug'] == 'head_spinner' for g in stats['games']))
    except (KeyError, ValueError, TypeError):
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


if __name__ == '__main__':
    try:
        source = os.environ['GITHUB_SHA']
        if (sys.argv[1:] != ['ordinary'] or os.environ.get('GITHUB_REPOSITORY') != REPO
                or os.environ.get('GITHUB_REF') != 'refs/heads/main' or not SOURCE.fullmatch(source)):
            raise ReleaseRefusal('No permission to check an unapproved deployment route')
        guard_ordinary(int(os.environ['GITHUB_RUN_ID']), source)
    except (ReleaseRefusal, KeyError, ValueError, TypeError, OSError, zipfile.BadZipFile,
            tarfile.TarError, subprocess.SubprocessError) as exc:
        print(str(exc) if isinstance(exc, ReleaseRefusal) else 'Unverified Pages evidence', file=sys.stderr)
        sys.exit(1)
