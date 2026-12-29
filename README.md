<div align="center">

# SoundHarbor · 声屿

**A multi-platform music manager & player for macOS, Linux & Windows**
将 **网易云音乐 · QQ 音乐 · 华为音乐 · 酷狗音乐 · 酷我音乐 · 哔哩哔哩 · Apple Music** 七大平台融于一个轻量的桌面客户端，统一管理曲库、跨平台无感换源与沉浸式听歌。

![macOS](https://img.shields.io/badge/macOS-14.0%2B%20(arm64)-black?logo=apple)
![Linux](https://img.shields.io/badge/Linux-x86__64%20(deb%20%7C%20AppImage)-FCC624?logo=linux&logoColor=black)
![Windows](https://img.shields.io/badge/Windows-x64%20(test)-0078D4?logo=windows)
![SwiftUI](https://img.shields.io/badge/macOS-Native%20SwiftUI-orange?logo=swift)
![License](https://img.shields.io/badge/License-GPL--3.0--only-green)

</div>

---

## 为什么选择 SoundHarbor？

在电脑上听歌常常意味着同时打开三四个音乐客户端和网页：歌单分散在不同平台、某首歌没版权要手动换软件重搜、多开后台又笨重又占资源。

**SoundHarbor（声屿）** 定位为 **轻量、统一的多平台桌面音乐管理与播放中心**（macOS 端采用原生 SwiftUI + AppKit + AVFoundation 构建，Linux 和 Windows 端采用 Electron）：

- **按需纯净展示**：只在「平台账号」中登录或启用的平台才会出现在侧栏、推荐和搜索结果中，未接入的平台零打扰。
- **跨平台原唱严选换源**：遇到无版权或试听受限时，自动在已登录的其余平台中严选匹配原唱母带（自动拦截翻唱、DJ、Remix 与错配艺人）并无缝接管播放。
- **原生 120Hz 极致流畅**：独立的播放时钟隔离架构、`NSCache` + 后台缩略图下采样封面引擎、原生 AppKit 歌词滚动引擎，几百首歌单滑动与全屏播放全程丝滑低占用。
- **跨端支持**：支持 **macOS（Apple Silicon）**、**Linux（x86_64）** 和 **Windows（x64）**，各平台独立发布。

---

## 平台支持一览

| 平台 | 接入方式 | 核心能力 |
| :--- | :--- | :--- |
| **网易云音乐** | App 扫码登录 | 每日推荐、发现歌单、艺人主页、高品质/无损、官方 YRC 真逐字歌词、听歌记录同步 |
| **QQ 音乐** | 手机 QQ 扫码登录 | 每日推荐、全网歌单与艺人搜索、高品质/无损、跨平台版权补全 |
| **华为音乐** | 应用内授权登录 | 超大歌单（32 MB 响应支持）、艺人聚合、高品质/无损、听歌记录同步 |
| **酷狗音乐** | 酷狗 App 扫码登录 | 每日推荐、我的歌单、艺人主页、高品质/无损 |
| **酷我音乐** | 一键启用 / 停用 | 免扫码即用、热歌榜与歌单、无损播放、版权兜底 |
| **哔哩哔哩** | B 站 App 扫码登录 | 音频/视频 MV 双模式、多 P / 合集自动展开逐首连播、智能歌名匹配真逐字歌词与时间校准 |
| **Apple Music** | 一键启用网页版 | 榜单与公开搜索、内置官方网页播放器（源码预留 `HarborMusicKit` 原生开关） |

> **权益说明**：各平台的音质与完整播放取决于用户自身账号权益。本软件**不提供**音乐下载、破解或音频解密功能。

---

## 核心特性

- **原生 120Hz 沉浸播放页 & 真逐字 KTV 歌词**
  - 左侧 GPU 零 CPU 占用的黑胶唱盘与唱针动画，自适应全屏与超宽屏黄金比例舞台；
  - 接入官方 **YRC 逐字时间戳**，60fps GPU 液态扫光跟唱，原生 Retina 1:1 锐利排版（设置支持 默认 / 宋体 / 楷体）；
  - 支持鼠标直接上下拖动、触控板惯性滚动与居中参考线精准跳句；内置 **歌词时间校准（±0.5s / ±1.0s 按曲目记忆）** 与 **手动搜歌词匹配**。
- **macOS 顶部状态栏歌词**
  - 在系统顶部菜单栏实时显示当前歌词与播控下拉菜单（播放/暂停、切歌、唤醒主窗口），可在「设置 → 状态栏歌词」一键开关。
- **今日心情漫游（个性化电台）**
  - 基于本地「我喜欢的」「自建歌单」与「最近播放」自动提炼听歌品味，结合 **6 大心情场景卡片**或**自由输入一句话**，1 秒跨平台生成专属心情歌单，支持一键无缝连播与存为歌单。
- **本地智能混音（AutoMix）**
  - A/B 双播放器预缓冲 + Apple Accelerate（vDSP）毫秒级本地声学分析，自动跳过片头/片尾静音并动态匹配 BPM 与能量曲线，实现交叉淡入淡出。Windows 使用 Web Audio 分析缓冲中的片头和当前曲尾。
- **零弹窗隐私存储 & 可控本地缓存**
  - 所有平台会话隔离保存在当前用户私有目录（`~/Library/Application Support/SoundHarbor/`，严格 `0600` 权限），**彻底告别 Mac 钥匙串反复弹窗索要密码**；
  - 纯在线流式播放不下载歌曲占硬盘，封面 HTTP 缓存硬上限 **80 MB**，并在「设置 → 本地缓存」提供实时占用查看与一键清理。
- **应用内一键自动更新**
  - macOS 和 Windows 安装版从 GitHub Releases 检查更新。Windows 验证下载包的大小和 SHA-256 后启动安装。

---

## 安装与使用

[macOS 和 Linux v1.0.8](../../releases/tag/v1.0.8) · [Windows v1.0.9](../../releases/tag/v1.0.9)

### macOS（Apple Silicon · macOS 14.0+）
1. 下载 `SoundHarbor-x.x.x-arm64.dmg`，双击打开后将 **「声屿」** 拖入 **「Applications」**。
2. 首次启动如系统提示「无法验证开发者」（本地临时签名），请右键应用选择 **「打开」**，或在「系统设置 → 隐私与安全性」点击 **「仍要打开」**。

### Linux（x86_64 · Ubuntu / Debian / CentOS / Rocky / Fedora / Arch）
- **Ubuntu / Debian（`dpkg` 直接安装，自动生成桌面应用图标）**：
  ```bash
  sudo dpkg -i SoundHarbor-x.x.x-amd64.deb
  sudo apt-get install -f   # 如提示缺少系统依赖，执行此句补齐
  ```
- **全发行版通用（AppImage，Ubuntu / CentOS / Fedora / Arch 通吃）**：
  ```bash
  chmod +x SoundHarbor-x.x.x-x86_64.AppImage
  ./SoundHarbor-x.x.x-x86_64.AppImage
  ```
- **无 FUSE 的 CentOS 环境（`.tar.gz` 便携包）**：解压后直接运行 `./soundharbor-linux`（如需跳过沙箱可加 `--no-sandbox`）。

Linux 版提供系统托盘播控、悬浮歌词和等功率淡入淡出。

### Windows（Windows 10/11 · x64）

- 下载 [安装包 EXE](../../releases/download/v1.0.9/SoundHarbor-1.0.9-win-x64-Setup.exe)，或解压 [便携 ZIP](../../releases/download/v1.0.9/SoundHarbor-1.0.9-win-x64.zip) 后打开 `SoundHarbor.exe`。
- Windows 版支持任务栏播控、媒体键、置顶歌词，以及按片头响度和节拍调整的智能混音。NSIS 安装版会检查 GitHub 的 Windows 更新，可确认下载并安装。便携版手动更新。
- 安装包尚未签名。华为、网易云和 QQ 的真实登录与会员整曲播放尚待 Windows 实测。验证单个平台时，可在设置里关闭“自动切换音源”。

---

## 键盘快捷键

| 快捷键 | 功能 |
| :--- | :--- |
| `⌘F` | 聚焦搜索框 |
| `⌘[` | 返回上一页 |
| `⌘R` | 刷新当前页面 |
| `⌘1` / `⌘2` / `⌘3` | 发现音乐 / 每日推荐 / 我喜欢的 |
| `⌘4` / `⌘5` | 华为音乐 / 平台账号 |
| `⌘,` | 打开设置 |
| `Space` | 播放 / 暂停 |
| `⌘←` / `⌘→` | 上一首 / 下一首 |
| `⇧⌘L` | 打开播放队列 |
| `Esc` | 收起沉浸播放页 |

---

## 从源码构建

### 环境依赖
- Apple Silicon Mac（macOS 14+）
- Xcode Command Line Tools（Swift 5 / 6）
- Node.js 22+ 与 npm

### 构建命令
```bash
cd SoundHarbor
bash check.sh
bash build.sh
```
macOS 构建产物位于 `build/声屿.app`。根目录为 macOS 工程，`desktop/linux` 与 `desktop/windows` 分别是 Linux 和 Windows 的 Electron 工程。两个 Electron 工程在对应目录执行 `npm ci --ignore-scripts` 后，分别运行 `npm run dist:linux` 或 `npm run dist:win`。

---

## 开源许可与致谢

- **开源协议**：本项目采用 **GPL-3.0-only** 协议开源，详见 [LICENSE](LICENSE) 与 [NOTICE.txt](NOTICE.txt)。
- **开源致谢**：
  - 感谢 [CoCo Music](https://github.com/markcxx/cocomusic) 在网易云与 QQ 音乐目录及账号模块上的开源贡献；
  - 感谢 [Tinglan](https://github.com/talongao/tinglan) 项目（AGPL-3.0）在华为音乐协议上的开源贡献（相关许可声明详见 [NOTICE.txt](NOTICE.txt) 与 `Vendor/Tinglan/`）。
- **免责声明**：本项目为独立开源客户端，与上述任何音乐平台无官方关联；所有音乐内容、封面及商标版权归各自权利人所有，仅供个人学习与多平台管理使用。
