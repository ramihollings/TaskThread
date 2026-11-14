#!/usr/bin/env python3
"""Compatibility entry point for the current Thread artwork packager."""
from pathlib import Path
import subprocess

if __name__ == '__main__':
    subprocess.run(['node', str(Path(__file__).resolve().parent / 'generate-thread-icons.js')], check=True)
