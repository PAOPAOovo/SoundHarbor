<div align="center">

# 声屿 · SoundHarbor

**专为「华为手机 + Mac」双持用户打造的原生 macOS 多平台音乐客户端**

将 **华为音乐 · 网易云音乐 · QQ 音乐 · Apple Music** 收纳于一个轻量的 SwiftUI 应用中，实现跨平台聚合搜索、统一管理与无缝听歌。

![macOS](https://img.shields.io/badge/macOS-14.0%2B-black?logo=apple)
![Apple Silicon](https://img.shields.io/badge/Apple%20Silicon-arm64-blue)
![SwiftUI](https://img.shields.io/badge/SwiftUI-Native-orange?logo=swift)
![License](https://img.shields.io/badge/License-GPL--3.0--only-green)

</div>

---

## 为什么做「声屿」？

很多「华为手机 + Mac」双持用户在电脑上听歌时都会遇到同样的问题：

- 手机端主力歌单和会员在 **华为音乐**，但 macOS 上没有官方桌面客户端；
- 版权分散在 **网易云音乐、QQ 音乐、Apple Music** 之间，找一首歌要来回切换三四个客户端和网页；
- Electron 客户端内存占用高、风格割裂，不够贴合 macOS 原生体验。

**声屿（SoundHarbor）** 使用原生 SwiftUI + AVFoundation 构建，希望为华为手机 + Mac 用户提供一个干净、轻量、开箱即用的多平台音乐听歌台。

---

## 平台支持一览

| 平台 | 登录方式 | 播放与歌单 | 说明 |
| :--- | :--- | :--- | :--- |
| **华为音乐** | 应用内临时网页授权 | 热门精选、搜索、我的歌单、完整播放 | 内置经完整性校验的[听澜](https://github.com/talongao/tinglan)华为音源插件（独立进程通信），无需额外配置 |
| **网易云音乐** | App 扫码登录 | 发现推荐、每日推荐、我的歌单、搜索、高品质/无损播放 | 基于社区维护的 [CoCo Music](https://github.com/markcxx/cocomusic) 模块，内置推荐接口异常自动回退 |
| **QQ 音乐** | 手机 QQ 扫码登录 | 发现推荐、每日推荐、我的歌单、搜索、高品质/无损播放 | 基于 CoCo Music 模块，内置推荐接口异常自动回退 |
| **Apple Music** | 内置官方网页登录 | 中国区榜单、香港区公开搜索、应用内官方网页播放器 | 零成本直接使用，无需付费配置 MusicKit；源码同时预留 `HarborMusicKit` 原生开关 |

> **权益说明**：各平台的完整播放、音质（高品质 / 无损）及曲目可用性均取决于你的真实账号会员权益。遇到试听限制时，声屿会自动停止并提示。本应用**不提供**音乐下载、破解或音频解密功能。

---

## 核心特性

- **全网歌单搜索与歌单内实时筛选**：按 `⌘F` 同时检索歌曲与跨平台歌单，在歌单、喜欢和最近播放页也支持实时筛选。
- **跨平台自动版权换源**：当某平台歌曲无版权、仅试听或无法播放时，自动在其余已登录平台（华为音乐 / QQ 音乐 / 网易云音乐）中智能匹配原版歌曲并无缝接管播放，连播和智能混音均自动生效。
- **低功耗本地智能混音（AutoMix）**：支持 A/B 双播放器预缓冲与等功率交叉淡入淡出。切歌前仅拉取极小音频窗口，使用 Apple Accelerate（vDSP）在毫秒级完成本地声学分析，自动跳过片头/片尾静音、识别节奏（BPM）与能量曲线并动态调整过渡时长，全程零常驻高负载；手动切歌也带柔和微淡出。可在底部播放栏一键切换「智能混音 / 柔和淡化 / 关闭」。
- **跨平台混合播放队列**：可将已登录的华为音乐、网易云音乐、QQ 音乐歌曲加入同一播放队列连续播放。
- **华为音乐专属入口**：内置听澜华为音源 1.0.0，支持歌手精选轮换、关键词搜索、登录查看「我的歌单」，并可在设置中随时停用或检查插件上游版本。
- **原生 macOS 体验**：纯 SwiftUI 界面，支持浅色 / 深色模式自适应、隐藏冗余标题栏、完整键盘快捷键，内置独立 Node 运行时，零外部依赖。
- **隐私与会话隔离**：
  - 华为、网易云、QQ 会话均独立保存在本机 **macOS 钥匙串（Keychain）** 中，互不共享，也不经过任何第三方中转服务器；
  - Apple Music 登录与播放完全由内置 `WKWebView` 中的 Apple 官方网页处理，不注入脚本、不读取凭证；
  - 「我喜欢的」与「最近播放」仅保存在本机，不会修改各平台远端收藏。

---

## 快速开始

### 系统要求

- **芯片**：Apple Silicon（M1 / M2 / M3 / M4，arm64）
- **系统**：macOS 14.0（Sonoma）或更新版本

### 安装步骤

1. 前往 [Releases](../../releases) 下载最新的 `SoundHarbor-x.x.x-arm64.dmg`。
2. 双击打开 DMG，将 **「声屿」** 拖入 **「应用程序（Applications）」** 文件夹。
3. 首次打开：当前发布包使用本地临时签名、未经过 Apple 公证。如系统提示「无法验证开发者」，请右键点击应用图标选择 **「打开」**，或在「系统设置 → 隐私与安全性」中点击 **「仍要打开」**。

### 登录各平台

- **华为音乐**：点击左侧栏 **「华为音乐」**（或按 `⌘4`），阅读第三方音源风险说明后点击 **「登录华为账号」**，在应用内官方域名网页中核对后确认。
- **网易云 / QQ 音乐**：点击右上角 **「登录账号」**（或按 `⌘5`），分别使用对应手机 App 扫码即可。
- **Apple Music**：点击左侧栏 **「Apple Music」**，或点击任一 Apple Music 曲目，在内置 Apple 官方网页中登录播放。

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

---

## 从源码构建

### 环境依赖

- Apple Silicon Mac（macOS 14+）
- Xcode Command Line Tools（Swift 5 / 6）
- Node.js 22+ 与 npm

### 目录结构

构建脚本预期以下同级目录结构：

```text
work/
├── SoundHarbor/   # 本仓库（SwiftUI 客户端 + Bridge 桥接层）
├── cocomusic/     # CoCo Music 上游目录（提供网易云与 QQ 模块）
└── runtime/       # 随应用打包的 node-bin-darwin-arm64 运行时
```

### 编译与测试

```bash
# 1. 安装上游模块与运行时依赖（在源码根目录执行）
npm install --prefix cocomusic --ignore-scripts --no-audit
npm ci --prefix runtime --ignore-scripts --no-audit

# 2. 类型检查与正式构建
cd SoundHarbor
bash check.sh
bash build.sh

# 3. 运行单元测试（账号隔离、试听拦截、回退逻辑）
node Tests/mock.cjs
node Tests/catalog.cjs

# 4. 联网验证公开目录与二维码接口（可选）
LIVE=1 node Tests/catalog.cjs
```

构建产物位于 `build/声屿.app`。如需打包 DMG：

```bash
mkdir -p build/dmg-stage
cp -R build/声屿.app build/dmg-stage/
ln -s /Applications build/dmg-stage/Applications
hdiutil create -volname "声屿" -srcfolder build/dmg-stage -ov -format UDZO SoundHarbor-arm64.dmg
rm -rf build/dmg-stage
```

### 可选：启用原生 MusicKit

如果你拥有付费 Apple Developer Program 账号并希望启用 Apple Music 原生播放与混合队列：

1. 在 Apple Developer 后台为你的 App ID 开启 **MusicKit** 服务并使用对应证书签名。
2. 将 `Info.plist` 中的 `HarborMusicKit` 修改为 `true` 后重新构建。

详见 [Apple MusicKit 文档](https://developer.apple.com/musickit/)。

---

## 开源致谢、许可与免责声明

- **本项目许可**：采用 **GPL-3.0-only** 协议开源，详见 [LICENSE](LICENSE) 与 [NOTICE.txt](NOTICE.txt)。
- **网易云音乐 & QQ 音乐模块**：来自社区项目 [CoCo Music](https://github.com/markcxx/cocomusic)（markcxx 及贡献者），构建时未修改上游提供方源码，仅将会话存储桥接至内存与 macOS 钥匙串。
- **华为音乐音源插件**：内置独立进程运行的 [听澜（Tinglan）](https://github.com/talongao/tinglan) 华为音源组件（`huawei-1.0.0-darwin-arm64.zip`，AGPL-3.0，完整源码归档、许可及作者声明附于 `Vendor/Tinglan/`）。
- **风险与免责声明**：
  - 本项目为独立开源客户端，与华为音乐、网易云音乐、QQ 音乐、Apple Music 等平台无任何官方关联或背书；
  - 听澜作者已明确说明其华为登录应用标识并非自行注册（详见 [DISCLAIMER.md](https://github.com/talongao/tinglan/blob/main/docs/DISCLAIMER.md)），使用第三方接口可能存在账号受限或随时失效的风险，请自行评估后再授权登录；
  - 所有音乐内容、封面及商标版权归各自权利人所有，本项目仅作个人学习与多平台管理使用。
