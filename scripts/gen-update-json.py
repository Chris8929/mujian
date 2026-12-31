#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 web/update.json —— 应用内「检查更新」用的静态清单（不走 GitHub API，避免匿名 60 次/小时限流）。

用法（在 mujian/ 目录下）：
    python3 scripts/gen-update-json.py

数据来源：GitHub Releases（凭据取自 `git credential fill`）。
每个平台各取「带有对应安装包附件的最近一个 Release」：
    android   -> Mujian-<版本>-android.apk
    ios       -> Mujian-<版本>-ios-unsigned.ipa
    phone-tv  -> Mujian-<版本>-android-phone-tv.apk

发版收尾步骤：
    1) 上传安装包附件、写好 Release 说明
    2) python3 scripts/gen-update-json.py      # 刷新 web/update.json
    3) 把 web/update.json 作为附件 update.json 再上传到刚发的 Release（releases/latest/download/update.json 即可命中）
    4) 提交并推送 main，必要时刷新 jsDelivr 缓存：curl https://purge.jsdelivr.net/gh/Chris8929/mujian@main/mujian/web/update.json
"""
import json
import os
import re
import subprocess
import sys
import urllib.request
from datetime import datetime, timezone, timedelta

REPO = 'Chris8929/mujian'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'web', 'update.json')

PLATFORMS = [
    ('android', re.compile(r'^Mujian-(\d+(?:\.\d+)+)-android\.apk$')),
    ('ios', re.compile(r'^Mujian-(\d+(?:\.\d+)+)-ios-unsigned\.ipa$')),
    ('phone-tv', re.compile(r'^Mujian-(\d+(?:\.\d+)+)-android-phone-tv\.apk$')),
]


def token():
    p = subprocess.run(['git', 'credential', 'fill'], input='protocol=https\nhost=github.com\n\n',
                       capture_output=True, text=True)
    for line in p.stdout.splitlines():
        if line.startswith('password='):
            return line[len('password='):].strip()
    return os.environ.get('GITHUB_TOKEN', '')


def api(path):
    req = urllib.request.Request('https://api.github.com' + path)
    tk = token()
    if tk:
        req.add_header('Authorization', 'Bearer ' + tk)
    req.add_header('Accept', 'application/vnd.github+json')
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


def main():
    releases = api('/repos/%s/releases?per_page=30' % REPO)
    found = {}
    for r in releases:
        if r.get('draft'):
            continue
        for key, pat in PLATFORMS:
            if key in found:
                continue
            for a in r.get('assets') or []:
                m = pat.match(a.get('name') or '')
                if not m:
                    continue
                found[key] = {
                    'version': m.group(1),
                    'tag': r.get('tag_name') or '',
                    'name': a.get('name') or '',
                    'url': a.get('browser_download_url') or '',
                    'size': a.get('size') or 0,
                    'page': r.get('html_url') or '',
                    'published': r.get('published_at') or '',
                    'notes': (r.get('body') or '').strip(),
                }
                break
        if len(found) == len(PLATFORMS):
            break

    missing = [k for k, _ in PLATFORMS if k not in found]
    if missing:
        print('警告：以下平台没有找到对应的 Release 附件：' + ', '.join(missing), file=sys.stderr)

    tz = timezone(timedelta(hours=8))
    data = {
        'updated': datetime.now(tz).isoformat(timespec='seconds'),
        'releases': {k: found[k] for k, _ in PLATFORMS if k in found},
    }
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write('\n')
    for k, v in data['releases'].items():
        print('%-9s v%-8s %s (%d B)' % (k, v['version'], v['name'], v['size']))
    print('written:', OUT)


if __name__ == '__main__':
    main()
