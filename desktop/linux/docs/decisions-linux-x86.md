# Architecture Decision: SoundHarbor Linux (x86_64)

## Decision
**Option A: Electron + AppImage (plus `.tar.gz` portable archive)**

## Rationale
- **Cross-distro compatibility (Ubuntu / Debian / CentOS / Rocky / Fedora / Arch)**: AppImage bundles its own Chromium/Node runtime into a single executable with zero distro package conflicts; `.tar.gz` provides an immediate fallback for FUSE-less CentOS environments.
- **100% Backend Parity**: Directly reuses `SoundHarbor/Bridge/catalog.cjs` (NetEase + YRC word-by-word lyrics, QQ, Kugou, Kuwo, Bilibili multi-P + DASH) and cross-compiles `huawei-source` as a static `linux/amd64` Go binary (`CGO_ENABLED=0`, 32 MiB large playlist limit).
- **WebView Support**: Native Electron `<webview>` handles Apple Music web player and Bilibili video/MV dual mode seamlessly.
- **Desktop Lyrics Adaptation**: Linux desktop environments (GNOME/KDE) restrict wide status-bar text, so macOS Menu Bar Lyrics is adapted to a system tray playback menu + toggleable always-on-top translucent floating desktop lyrics bar.
