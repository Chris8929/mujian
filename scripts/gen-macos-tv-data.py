#!/usr/bin/env python3
"""从 web/tvsource.js 的内置 M3U（BUILTIN_M3U）与本地台标映射（LOCAL_LOGOS）
生成 macOS 原生 TV 频道数据 macos/Sources/TvData.swift。

用法：python3 scripts/gen-macos-tv-data.py
"""
import os
import re
from collections import Counter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'web', 'tvsource.js')
OUT = os.path.join(ROOT, 'macos', 'Sources', 'TvData.swift')


def parse_js_string_array(text):
    """解析 ["...", ...].join('\\n') 形式的 JS 字符串数组"""
    out = []
    for line in text.splitlines():
        line = line.strip().rstrip(',')
        m = re.match(r'^"(.*)"$', line)
        if not m:
            continue
        out.append(m.group(1).replace('\\"', '"').replace('\\\\', '\\'))
    return out


def main():
    s = open(SRC, encoding='utf-8').read()

    loc = s[s.index('var LOCAL_LOGOS = {'):]
    loc = loc[:loc.index('};')]
    logo_map = dict(re.findall(r"'([^']+)':\s*'([^']+)'", loc))

    body = s[s.index('BUILTIN_M3U = ['):]
    end = body.index("].join('\\n')") if "].join('\\n')" in body else body.index('];')
    body = body[:end]
    raw = parse_js_string_array(body)

    chans = []
    cur = None
    for line in raw:
        if line.startswith('#EXTM3U'):
            continue
        if line.startswith('#EXTINF'):
            g = re.search(r'group-title="([^"]*)"', line)
            logo = re.search(r'tvg-logo="([^"]*)"', line)
            tid = re.search(r'tvg-id="([^"]*)"', line)
            name = line.rsplit(',', 1)[1].strip()
            cur = {
                'name': name,
                'group': g.group(1) if g else '未分类',
                'tid': tid.group(1) if tid else name,
                'logo': logo.group(1) if logo else '',
                'urls': [],
            }
            chans.append(cur)
        elif line.startswith('http'):
            cur['urls'].append(line)

    ids = Counter(c['tid'] for c in chans)
    dup = [k for k, v in ids.items() if v > 1]
    if dup:
        raise SystemExit('重复的 tvg-id: %s' % dup)
    for c in chans:
        local = logo_map.get(c['logo'], '')
        base = os.path.basename(local)
        c['logo_res'] = os.path.splitext(base)[0] if base.startswith('tv') else ''
        if not c['urls']:
            raise SystemExit('频道没有播放地址: %s' % c['name'])

    groups = []
    for c in chans:
        if c['group'] not in groups:
            groups.append(c['group'])

    def q(v):
        return '"' + v.replace('\\', '\\\\').replace('"', '\\"') + '"'

    lines = []
    lines.append('// 本文件由 scripts/gen-macos-tv-data.py 自动生成，数据源：web/tvsource.js 的 BUILTIN_M3U / LOCAL_LOGOS。请勿手改。')
    lines.append('import Foundation')
    lines.append('')
    lines.append('/// 直播频道（内置源：央视频道 1–17 + 全国卫视高清 + 少儿频道；同名频道的多个地址依次作为备线）')
    lines.append('struct TvChannel: Identifiable, Hashable {')
    lines.append('    let id: String')
    lines.append('    let name: String')
    lines.append('    let group: String')
    lines.append('    /// 本地台标资源名（assets/tvlogo/tvNN.png 去掉扩展名）；空串表示无台标')
    lines.append('    let logo: String')
    lines.append('    /// 播放地址列表：第 1 个为主线路，其余为备线')
    lines.append('    let urls: [String]')
    lines.append('}')
    lines.append('')
    lines.append('enum TvCatalog {')
    lines.append('    static let groupOrder: [String] = [' + ', '.join(q(g) for g in groups) + ']')
    lines.append('')
    lines.append('    static let channels: [TvChannel] = [')
    for c in chans:
        lines.append('        TvChannel(id: %s, name: %s, group: %s, logo: %s, urls: [' % (
            q(c['tid']), q(c['name']), q(c['group']), q(c['logo_res'])))
        for u in c['urls']:
            lines.append('            %s,' % q(u))
        lines.append('        ]),')
    lines.append('    ]')
    lines.append('')
    lines.append('    static func channel(id: String) -> TvChannel? { channels.first { $0.id == id } }')
    lines.append('')
    lines.append('    static func channel(named name: String) -> TvChannel? {')
    lines.append('        let n = name.trimmingCharacters(in: .whitespacesAndNewlines)')
    lines.append('        if let byId = channel(id: n) { return byId }')
    lines.append('        return channels.first { $0.name.caseInsensitiveCompare(n) == .orderedSame }')
    lines.append('    }')
    lines.append('')
    lines.append('    /// 按 id 找上一台 / 下一台（循环，跳过不存在的 id）')
    lines.append('    static func neighbor(of id: String?, step: Int) -> TvChannel? {')
    lines.append('        guard !channels.isEmpty else { return nil }')
    lines.append('        guard let id, let idx = channels.firstIndex(where: { $0.id == id }) else {')
    lines.append('            return step >= 0 ? channels.first : channels.last')
    lines.append('        }')
    lines.append('        let n = channels.count')
    lines.append('        return channels[((idx + step) % n + n) % n]')
    lines.append('    }')
    lines.append('}')
    lines.append('')

    with open(OUT, 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines))
    print('generated %s (%d channels, %d urls, groups=%s)' % (
        OUT, len(chans), sum(len(c['urls']) for c in chans), '/'.join(groups)))


if __name__ == '__main__':
    main()
