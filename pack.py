#!/usr/bin/env python3
"""打包发布用扩展 zip（deflate 压缩，兼容更新器内置解压）。

排除项：.git、src（tools-main.js 的分片源码）、road-shiny（上游遗留、无引用）、
dist、远端更新清单 update.json（包含安装包的 SHA-256）、本机缓存与系统元数据。
用法：python3 pack.py
"""
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
VERSION = json.loads((ROOT / 'manifest.json').read_text(encoding='utf-8'))['version']
TOP = f'Pokemon-v{VERSION}'
OUT = ROOT / 'dist' / f'{TOP}.zip'

EXCLUDE_DIRS = {'.git', 'dist', 'src', 'road-shiny', '.trae-html-share-packages', '.screenshots'}
EXCLUDE_NAMES = {'.DS_Store', '.gitignore', 'pack.py', 'build-tools.py', 'pokecatch-plugins-analysis.md', 'pokecatch-speed-underground-integration.md', 'game-update-compatibility-2027-01-02.md', 'battle-fast.js'}


def keep(path: Path) -> bool:
    parts = path.relative_to(ROOT).parts
    if parts == ('update.json',):
        return False
    if parts[0] in EXCLUDE_DIRS:
        return False
    if path.name in EXCLUDE_NAMES or path.name.startswith('._') or path.name.endswith('.zip'):
        return False
    return True


def main() -> None:
    files = sorted(p for p in ROOT.rglob('*') if p.is_file() and keep(p))
    OUT.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for f in files:
            rel = f.relative_to(ROOT).as_posix()
            zf.write(f, f'{TOP}/{rel}')
    total = sum(f.stat().st_size for f in files)
    size = OUT.stat().st_size
    print(f'{len(files)} 个文件，原始 {total / 1048576:.1f} MB -> {OUT.name} {size / 1048576:.2f} MB')


if __name__ == '__main__':
    main()
