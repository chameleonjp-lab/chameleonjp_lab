"""Prepare a separate copy of one game's HTML. No network or deployment."""
import argparse
from html.parser import HTMLParser
import json
from pathlib import Path
import re

OLD = 'https://chameleonjp-lab.github.io'
NEW = 'https://chameleonjp.com'
GAMES = json.loads(Path(__file__).with_name('games.json').read_text(encoding='utf8'))
URL_FIELDS = {'canonical', 'og:url', 'twitter:url'}
IMAGE_FIELDS = {'og:image', 'og:image:secure_url', 'twitter:image', 'twitter:image:src'}


class Metadata(HTMLParser):
    def __init__(self, html, prefix):
        super().__init__()
        self.found = set()
        self.prefix = prefix
        self.locations = []
        self.lines = [0] + [match.end() for match in re.finditer('\n', html)]
        self.in_head = False

    def handle_endtag(self, tag):
        if tag == 'head':
            self.in_head = False

    def handle_starttag(self, tag, attrs):
        if tag == 'head':
            self.in_head = True
        if tag == 'body':
            self.in_head = False
        if tag not in ('meta', 'link'):
            return
        pairs = dict(attrs)
        if tag == 'link':
            if pairs.get('rel') != 'canonical':
                return
            field, key = 'canonical', 'href'
        else:
            field = pairs.get('property') or pairs.get('name')
            if field not in URL_FIELDS | IMAGE_FIELDS or field == 'canonical':
                return
            key = 'content'
        value = pairs.get(key) or ''
        if not self.in_head or len(pairs) != len(attrs) or not value.startswith(self.prefix):
            raise ValueError(f'Unexpected tag or address for {field}')
        suffix = value[len(self.prefix):]
        if field in URL_FIELDS:
            if suffix:
                raise ValueError(f'Unexpected game path for {field}')
        elif (not re.fullmatch(r'[a-zA-Z0-9_./-]+(?:\?[a-zA-Z0-9_=&.-]+)?', suffix)
              or '..' in suffix or suffix.startswith('/')):
            raise ValueError(f'Unexpected image path for {field}')
        raw = self.get_starttag_text()
        if raw.count(self.prefix) != 1 or raw.count(value) != 1:
            raise ValueError(f'Ambiguous or escaped address for {field}')
        line, column = self.getpos()
        self.locations.append(self.lines[line-1] + column + raw.index(self.prefix))
        self.found.add(field)

    def validate(self, html):
        self.feed(html)
        self.close()
        missing = {'canonical', 'og:url', 'og:image'} - self.found
        if missing:
            raise ValueError(f'Missing fields: {sorted(missing)}')
        return self.locations


def prepare(html, slug, source, target):
    if slug not in [game[0] for game in GAMES] or not re.fullmatch('[a-z0-9_-]+', slug):
        raise ValueError('Unknown game')
    if {source, target} != {OLD, NEW}:
        raise ValueError('Unknown origin')
    path = '/' + slug + '/'
    offsets = Metadata(html, source + path).validate(html)
    for start in reversed(offsets):
        if not html.startswith(source + path, start):
            raise ValueError('Unexpected offset')
        html = html[:start] + target + html[start+len(source):]
    if len(Metadata(html, target + path).validate(html)) != len(offsets):
        raise ValueError('Tag count changed')
    return html, len(offsets)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('direction', choices=['to-new', 'to-old'])
    parser.add_argument('game', choices=[g[0] for g in GAMES])
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    origins = (OLD, NEW) if args.direction == 'to-new' else (NEW, OLD)
    html, count = prepare(args.source.read_bytes().decode('utf8'), args.game, *origins)
    with args.output.open('xb') as out:
        out.write(html.encode('utf8'))
    print(f'{args.game}: {count} metadata fields in {args.output}')


if __name__ == '__main__':
    main()
