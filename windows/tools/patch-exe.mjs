import fs from 'fs';
import * as ResEdit from 'resedit';

const exePath = process.argv[2];
const icoPath = process.argv[3];
const data = fs.readFileSync(exePath);
const pe = ResEdit.NtExecutable.from(data, { ignoreCert: true });
const res = ResEdit.NtExecutableResource.from(pe);

// 图标组：替换所有图标组（通常只有一个主组，ID=1）与 RT_ICON
const iconFile = ResEdit.Data.IconFile.from(fs.readFileSync(icoPath));
const iconTargets = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
console.error('icon groups:', iconTargets.length, iconTargets.map(g => g.id));
for (const g of iconTargets) {
  ResEdit.Resource.IconGroupEntry.replaceIconsForResource(res.entries, g.id, g.lang, iconFile.icons.map(i => i.data));
}

// 版本信息
const vis = ResEdit.Resource.VersionInfo.fromEntries(res.entries);
if (vis.length) {
  const vi = vis[0];
  const langs = vi.getAllLanguagesForStringValues();
  console.error('langs:', JSON.stringify(langs));
  const lang = (langs && langs[0]) ? langs[0] : { lang: 1033, codepage: 1200 };
  vi.setStringValues(lang, {
    ProductName: '暮见',
    FileDescription: '暮见 — 好戏，这就开场',
    CompanyName: 'MuJian',
    LegalCopyright: 'MIT License',
    OriginalFilename: '暮见.exe',
    InternalName: 'MuJian',
    FileVersion: '2.2.2',
    ProductVersion: '2.2.2',
  });
  vi.setFileVersion(2, 2, 1, 7);
  vi.setProductVersion(2, 2, 1, 7);
  vi.outputToResourceEntries(res.entries);
}
res.outputResource(pe);
const out = Buffer.from(pe.generate());
fs.writeFileSync(exePath, out);
console.log('patched', exePath, out.length);
