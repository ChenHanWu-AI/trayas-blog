"""Offline checks for model downloads."""
import hashlib
import io
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import voice_setup


class DownloadTest(unittest.TestCase):
    def test_integrity_and_cache(self):
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / 'model'
            target.write_bytes(b'old')
            source = Path(folder) / 'source'
            source.write_bytes(b'wrong')
            expected = hashlib.sha256(b'new').hexdigest()
            with self.assertRaises(ValueError):
                voice_setup.download(source.as_uri(), target, expected)
            self.assertEqual(target.read_bytes(), b'old')
            source.write_bytes(b'new')
            voice_setup.download(source.as_uri(), target, expected)
            source.unlink()
            voice_setup.download(source.as_uri(), target, expected)
            self.assertEqual(target.read_bytes(), b'new')

    def test_resume(self):
        first, second = io.BytesIO(b'ab'), io.BytesIO(b'cd')
        first.status, first.headers = 200, {'Content-Length': '4'}
        second.status, second.headers = 206, {'Content-Range': 'bytes 2-3/4'}
        with tempfile.TemporaryDirectory() as folder, patch(
            'urllib.request.urlopen', side_effect=[first, second]
        ) as fetch:
            target = Path(folder) / 'model'
            voice_setup.download('https://example.org/model', target, hashlib.sha256(b'abcd').hexdigest())
            self.assertEqual(fetch.call_args.args[0].get_header('Range'), 'bytes=2-')
            self.assertEqual(target.read_bytes(), b'abcd')


if __name__ == '__main__':
    unittest.main()
