import AppKit
import SwiftUI

@MainActor final class MenuBarLyrics: NSObject {
    private var statusItem: NSStatusItem?
    private weak var lib: Library?
    private var lastDisplayed = ""

    func attach(_ library: Library) {
        self.lib = library
        refresh()
    }

    func setEnabled(_ enabled: Bool) {
        if enabled {
            if statusItem == nil {
                let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
                item.button?.font = NSFont.systemFont(ofSize: 13, weight: .medium)
                item.button?.imagePosition = .imageLeading
                statusItem = item
            }
            rebuildMenu()
            refresh()
        } else {
            if let item = statusItem {
                NSStatusBar.system.removeStatusItem(item)
                statusItem = nil
            }
            lastDisplayed = ""
        }
    }

    func refresh() {
        guard let lib, lib.menuBarLyrics else {
            if statusItem != nil { setEnabled(false) }
            return
        }
        if statusItem == nil { setEnabled(true) }
        guard let item = statusItem, let btn = item.button else { return }

        let displayText: String
        if let track = lib.current {
            if let activeLine = currentLyricText(in: lib.lyrics, at: lib.time + lib.lyricOffset) {
                displayText = Self.truncate(activeLine, limit: 28)
            } else {
                displayText = Self.truncate("\(track.title) - \(track.artist)", limit: 26)
            }
        } else {
            displayText = "声屿"
        }

        if displayText != lastDisplayed {
            lastDisplayed = displayText
            btn.title = " " + displayText
            let sym = lib.playing ? "music.note" : "play.circle"
            if let img = NSImage(systemSymbolName: sym, accessibilityDescription: "声屿") {
                img.isTemplate = true
                btn.image = img
            }
        }
        rebuildMenu()
    }

    private func currentLyricText(in lines: [LyricLine], at sec: Double) -> String? {
        guard !lines.isEmpty else { return nil }
        let t = sec + 0.25
        var idx = -1
        for i in lines.indices {
            if lines[i].time <= t { idx = i } else { break }
        }
        guard idx >= 0 else { return nil }
        let txt = lines[idx].text.trimmingCharacters(in: .whitespacesAndNewlines)
        return txt.isEmpty ? nil : txt
    }

    private static func truncate(_ s: String, limit: Int) -> String {
        let clean = s.replacingOccurrences(of: "\n", with: " ").trimmingCharacters(in: .whitespacesAndNewlines)
        guard clean.count > limit else { return clean }
        return String(clean.prefix(limit)) + "…"
    }

    private func rebuildMenu() {
        guard let item = statusItem, let lib else { return }
        let menu = NSMenu()
        if let t = lib.current {
            let titleItem = NSMenuItem(title: "\(t.title) · \(t.artist)", action: nil, keyEquivalent: "")
            titleItem.isEnabled = false
            menu.addItem(titleItem)
            menu.addItem(.separator())
        }
        let toggle = NSMenuItem(title: lib.playing ? "暂停播放" : "继续播放", action: #selector(onTogglePlay), keyEquivalent: "")
        toggle.target = self
        menu.addItem(toggle)

        let prev = NSMenuItem(title: "上一首", action: #selector(onPrev), keyEquivalent: "")
        prev.target = self
        menu.addItem(prev)

        let next = NSMenuItem(title: "下一首", action: #selector(onNext), keyEquivalent: "")
        next.target = self
        menu.addItem(next)

        menu.addItem(.separator())
        let show = NSMenuItem(title: "打开声屿主窗口", action: #selector(onShowApp), keyEquivalent: "")
        show.target = self
        menu.addItem(show)

        let hide = NSMenuItem(title: "隐藏状态栏歌词", action: #selector(onHideLyrics), keyEquivalent: "")
        hide.target = self
        menu.addItem(hide)

        item.menu = menu
    }

    @objc private func onTogglePlay() { lib?.toggle() }
    @objc private func onPrev() { lib?.skip(-1) }
    @objc private func onNext() { lib?.skip(1) }
    @objc private func onShowApp() {
        NSApp.activate(ignoringOtherApps: true)
        for win in NSApp.windows where win.canBecomeKey {
            win.makeKeyAndOrderFront(nil)
        }
    }
    @objc private func onHideLyrics() { lib?.menuBarLyrics = false }
}
