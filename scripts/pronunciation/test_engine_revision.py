"""Exercise the worker identity gate without opening a model or a recording."""
from pathlib import Path
import runpy
import subprocess
import unittest
from unittest.mock import patch


class EngineRevisionTest(unittest.TestCase):
    def test_wrong_worker_is_rejected_before_extraction(self):
        smoke = runpy.run_path(str(Path(__file__).with_name('smoke-release.py')))['smoke']
        with patch.object(subprocess, 'check_output', return_value='0' * 40 + '\n') as probe:
            with self.assertRaisesRegex(ValueError, 'worker revision'):
                smoke(None, None, Path('worker'), None, None)
        probe.assert_called_once_with(['worker', '--version'], text=True, timeout=10)
