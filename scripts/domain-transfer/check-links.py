"""Read-only HTTP checks. Uses only the two canonical hosts. Never submits a play."""
import argparse
import concurrent.futures
import datetime
from html.parser import HTMLParser
import json
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urljoin
from urllib.request import build_opener, HTTPRedirectHandler, Request

OLD = 'https://chameleonjp-lab.github.io'
NEW = 'https://chameleonjp.com'
GAMES = json.loads(Path(__file__).with_name('games.json').read_text(encoding='utf8'))


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


class Title(HTMLParser):
    def __init__(self):
        super().__init__()
        self.active = False
        self.title = ''

    def handle_starttag(self, tag, attrs):
        self.active = tag == 'title'

    def handle_endtag(self, tag):
        if tag == 'title':
            self.active = False

    def handle_data(self, text):
        if self.active:
            self.title += text


def fetch(url):
    try:
        with build_opener(NoRedirect).open(Request(url, headers={'Cache-Control': 'no-cache'}), timeout=22) as r:
            if r.geturl() != url or r.headers.get_content_type() != 'text/html':
                raise ValueError('unexpected response')
            parser = Title()
            parser.feed(r.read(2**20).decode('utf8', errors='replace'))
            return r.status, '', parser.title.strip()
    except HTTPError as err:
        with err:
            return err.code, err.headers.get('Location'), ''


def inspect(game, mode, read=fetch):
    slug, name, title = game
    start = OLD + '/' + slug + '/'
    expected = NEW + '/' + slug + '/'
    url = start
    result = dict(game=name, old=start, expected=expected, mode=mode, steps=[], ok=False)
    try:
        for _ in range(5):
            status, location, received = read(url)
            result['steps'].append([url, status])
            if status == 200:
                result['title'] = received
                result['ok'] = received == title and url == (start if mode == 'before' else expected)
                return result
            if mode == 'before' or status not in (301, 302, 303, 307, 308) or not location:
                return result
            dest = urljoin(url, location)
            # Never request an unexpected location, even if HTTPS.
            if dest != expected or dest == url:
                result['unexpected'] = dest.split('?')[0].split('#')[0]
                return result
            url = dest
    except (ValueError, OSError) as exc:
        result['error'] = type(exc).__name__
    return result


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('mode', choices=['before', 'after', 'rehearse'])
    mode = parser.parse_args().mode
    if len(GAMES) != 55 or len(set(g[0] for g in GAMES)) != 55:
        raise SystemExit('Review catalog changes before testing.')
    if mode == 'rehearse':
        for g in GAMES:
            good = NEW + '/' + g[0] + '/'
            def fixture(url, dest=good, title=g[2], final=200):
                return (301, dest, '') if url.startswith(OLD) else (final, '', title)
            cases = [(fixture, True), (lambda u: (200, '', g[2]), False),
                     (lambda u: fixture(u, NEW + '/chameleonjp_lab/'), False),
                     (lambda u: fixture(u, title='other'), False),
                     (lambda u: fixture(u, final=404), False),
                     (lambda u: fixture(u, final=301), False),
                     (lambda u: fixture(u, 'http://chameleonjp.com/'), False)]
            if any(inspect(g, 'after', fn)['ok'] != expected for fn, expected in cases):
                raise SystemExit(g[0])
        print(f'Synthetic only: {len(GAMES)} games x 7 cases. Production status unknown.')
        return
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        results = list(pool.map(lambda g: inspect(g, mode), GAMES))
    n = sum(r['ok'] for r in results)
    print(json.dumps(dict(utc=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                          mode=mode, http_ok=n, total=len(results), results=results), ensure_ascii=False, indent=2))
    if n != len(GAMES):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
