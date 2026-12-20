#!/usr/bin/env python3
"""Create or restore a SQLite snapshot to a new file; never overwrite a database."""
import argparse
import os
import sqlite3
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('source')
parser.add_argument('destination')
args = parser.parse_args()
source = os.path.abspath(args.source)
destination = os.path.abspath(args.destination)
if not os.path.isfile(source):
    parser.error('source must be an existing file')
try:
    fd = os.open(destination, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
except FileExistsError:
    parser.error('destination already exists')
os.close(fd)
try:
    with sqlite3.connect(Path(source).as_uri() + '?mode=ro', uri=True) as src:
        if src.execute('PRAGMA quick_check').fetchone()[0] != 'ok':
            raise RuntimeError('source integrity check failed')
        with sqlite3.connect(destination) as dst:
            src.backup(dst)
            if dst.execute('PRAGMA integrity_check').fetchone()[0] != 'ok':
                raise RuntimeError('destination integrity check failed')
except BaseException:
    os.unlink(destination)
    raise
print('Snapshot created and integrity checked:', destination)
