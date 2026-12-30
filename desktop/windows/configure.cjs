const fs = require('node:fs')
const pkg = require('./package.json')
pkg.name = 'soundharbor-windows'
pkg.description = '声屿 SoundHarbor for Windows'
delete pkg.homepage
pkg.scripts = {
  start: 'electron .',
  'dist:win': 'electron-builder --win nsis zip --x64',
}
pkg.build = {
  appId: 'org.soundharbor.windows',
  productName: 'SoundHarbor',
  directories: { output: '../../outputs/windows' },
  files: ['main.js', 'preload.js', 'huawei-rpc.js', 'protected-store.js', 'renderer/**/*', 'assets/**/*'],
  extraResources: ['bin/catalog.cjs', 'bin/huawei-source.exe', 'licenses'].map(from => ({ from, to: from })),
  win: {
    target: ['nsis', 'zip'],
    signAndEditExecutable: false,
    icon: 'assets/icon.png',
    artifactName: 'SoundHarbor-${version}-win-${arch}.${ext}',
  },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    perMachine: false,
    shortcutName: '声屿 SoundHarbor',
    artifactName: 'SoundHarbor-${version}-win-${arch}-Setup.${ext}',
  },
}
fs.writeFileSync('package.json', JSON.stringify(pkg, null, 2) + '\n')
const lock = require('./package-lock.json')
lock.name = pkg.name
lock.packages[''].name = pkg.name
fs.writeFileSync('package-lock.json', JSON.stringify(lock, null, 2) + '\n')
