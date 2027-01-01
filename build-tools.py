#!/usr/bin/env python3
"""Assemble MAIN toolbox from ordered src fragments."""
from pathlib import Path
root = Path(__file__).resolve().parent
(root / 'tools-main.js').write_text(''.join(p.read_text() for p in sorted((root / 'src').glob('*.js'))), encoding='utf-8')
print('tools-main.js assembled')
