"""Offline checks for the release copy generator."""
import contextlib
import io
from pathlib import Path
import runpy
import tempfile
import unittest
from unittest.mock import patch

module = runpy.run_path(str(Path(__file__).with_name('prepare-page.py')))
prepare, old, new = (module[k] for k in ('prepare', 'OLD', 'NEW'))
slug = 'porch_pirate'
base = f'{old}/{slug}/'
html = (f'<head>\r\n<title>置き配</title><link rel="canonical" href="{base}">\r\n'
        f'<meta property="og:url" content="{base}"><meta property="og:image" content="{base}img/a.png?v=3">'
        f'<meta name="twitter:image" content="{base}image.jpg" />'
        f'<meta name="kamereoru-public-url" content="{base}">'
        f'<script>const example = "{base}"</script></head><body><a href="{base}">play</a></body>')


class TestCopy(unittest.TestCase):
    def test_round_trip(self):
        other, count = prepare(html, slug, old, new)
        self.assertEqual(count, 4)
        self.assertEqual(other, html.replace(old, new, 4))
        self.assertEqual(prepare(other, slug, new, old), (html, count))

    def test_invalid(self):
        for bad in [html.replace('og:image', 'other'), html.replace(base, new+'/', 1),
                    html.replace(base, base+'extra/', 1), html.replace('img/a.png', '../a.png'),
                    html.replace('image.jpg', '/a.png'), html.replace(old, old+'.example', 1),
                    html.replace('content=', 'content="bad" content=', 1)]:
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                prepare(bad, slug, old, new)
        for args in [(slug, old, 'https://invalid.example'), ('../other', old, new)]:
            with self.assertRaises(ValueError):
                prepare(html, *args)

    def test_no_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            source, output = (Path(tmp) / name for name in ('index.html', 'new.html'))
            source.write_bytes(html.encode())
            with patch('sys.argv', ['test', 'to-new', slug, str(source), str(output)]):
                with contextlib.redirect_stdout(io.StringIO()):
                    module['main']()
                self.assertEqual(output.read_bytes(), html.replace(old, new, 4).encode())
                with self.assertRaises(FileExistsError):
                    module['main']()
            self.assertEqual(source.read_bytes(), html.encode())


if __name__ == '__main__':
    unittest.main()
