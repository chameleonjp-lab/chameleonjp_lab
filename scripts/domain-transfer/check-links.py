"""Read-only HTTP checks. Uses only the two canonical hosts. Never submits a play."""
import argparse
import concurrent.futures
import datetime
from html.parser import HTMLParser
import json
from pathlib import Path
import re
from urllib.error import HTTPError
from urllib.parse import urljoin
from urllib.request import build_opener, HTTPRedirectHandler, Request

OLD = 'https://chameleonjp-lab.github.io'
NEW = 'https://chameleonjp.com'
GAMES = json.loads(Path(__file__).with_name('games.json').read_text(encoding='utf8'))


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


class Page(HTMLParser):
    def __init__(self):
        super().__init__()
        self.active = False
        self.title = ''
        self.canonical = []
        self.shared = []
        self.images = []

    def handle_starttag(self, tag, attrs):
        self.active = tag == 'title'
        values = dict(attrs)
        if tag == 'link' and values.get('rel') == 'canonical':
            self.canonical.append(values.get('href'))
        if tag == 'meta' and values.get('property') == 'og:url':
            self.shared.append(values.get('content'))
        if tag == 'meta' and values.get('property') == 'og:image':
            self.images.append(values.get('content'))

    def matches(self, url):
        # Multiple identical tags occur on legacy pages. Reject conflicting ones.
        # Do not fetch URLs read from the document.
        return (set(self.canonical) == {url} and set(self.shared) == {url}
                and bool(self.images) and all(
                    i and i.startswith(url) and re.fullmatch(r'[a-zA-Z0-9_./-]+(?:\?[a-zA-Z0-9_=&.-]+)?', i[len(url):])
                    and '..' not in i[len(url):] and not i[len(url):].startswith('/')
                    for i in self.images))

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
            parser = Page()
            parser.feed(r.read(2**20).decode('utf8', errors='replace'))
            return r.status, '', parser
    except HTTPError as err:
        with err:
            return err.code, err.headers.get('Location'), ''


def inspect(game, mode, read=fetch, check_sharing=False):
    slug, name, title = game
    start = OLD + '/' + slug + '/'
    expected = NEW + '/' + slug + '/'
    url = expected if mode == 'direct' else start
    result = dict(game=name, old=start, expected=expected, mode=mode, steps=[], ok=False)
    try:
        for _ in range(5):
            status, location, received = read(url)
            result['steps'].append([url, status])
            if status == 200:
                result['title'] = received.title.strip()
                result['sharing_ok'] = received.matches(url)
                result['ok'] = (result['title'] == title and url == (start if mode == 'before' else expected)
                                and (not check_sharing or result['sharing_ok']))
                return result
            if mode != 'after' or status not in (301, 302, 303, 307, 308) or not location:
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
    parser.add_argument('mode', choices=['before', 'direct', 'after', 'rehearse'])
    parser.add_argument('--game', choices=[g[0] for g in GAMES], help='Check a single direct URL only')
    parser.add_argument('--check-sharing', action='store_true', help='Also require matching canonical, og:url and og:image')
    args = parser.parse_args()
    mode = args.mode
    if args.game and mode != 'direct':
        parser.error('--game is only available for a direct check')
    if (len(GAMES) != 55 or len(set(g[0] for g in GAMES)) != 55
            or not all(re.fullmatch('[a-z0-9_-]+', g[0]) for g in GAMES)):
        raise SystemExit('Review catalog changes before testing.')
    if mode == 'rehearse':
        for g in GAMES:
            good = NEW + '/' + g[0] + '/'
            def page(site=good, title=g[2], image=good+'cover.png'):
                doc = Page()
                doc.feed(f'<title>{title}</title><link rel="canonical" href="{site}">'
                         f'<meta property="og:url" content="{site}"><meta property="og:image" content="{image}">')
                return doc
            def fixture(url, dest=good, title=g[2], final=200, share=good, image=good+'cover.png'):
                return (301, dest, '') if url.startswith(OLD) else (final, '', page(share, title, image))
            cases = [(fixture, True), (lambda u: (200, '', page()), False),
                     (lambda u: fixture(u, NEW + '/chameleonjp_lab/'), False),
                     (lambda u: fixture(u, title='other'), False),
                     (lambda u: fixture(u, final=404), False),
                     (lambda u: fixture(u, final=301), False),
                     (lambda u: fixture(u, 'http://chameleonjp.com/'), False),
                     (lambda u: fixture(u, share=OLD + '/' + g[0] + '/'), False),
                     (lambda u: fixture(u, image=NEW + '/other/cover.jpg'), False),
                     (lambda u: fixture(u, image=good + '../other/cover.jpg'), False)]
            if (any(inspect(g, 'after', fn, True)['ok'] != expected for fn, expected in cases)
                    or not inspect(g, 'direct', fixture, True)['ok']
                    or inspect(g, 'direct', lambda u: (301, good, ''), True)['ok']):
                raise SystemExit(g[0])
        print(f'Synthetic only: {len(GAMES)} games x {len(cases)+2} cases. Production status unknown.')
        return
    games = [g for g in GAMES if not args.game or g[0] == args.game]
    with concurrent.futures.ThreadPoolExecutor(4) as pool:
        results = list(pool.map(lambda g: inspect(g, mode, check_sharing=args.check_sharing), games))
    n = sum(r['ok'] for r in results)
    print(json.dumps(dict(utc=datetime.datetime.now(datetime.timezone.utc).isoformat(),
                          mode=mode, check_sharing=args.check_sharing, http_ok=n,
                          total=len(results), results=results), ensure_ascii=False, indent=2))
    if n != len(GAMES):
        raise SystemExit(1)


if __name__ == '__main__':
    main()
