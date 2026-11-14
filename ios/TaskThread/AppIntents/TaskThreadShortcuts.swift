//
//  TaskThreadShortcuts.swift
//  Task Thread
//
//  App Shortcuts provider for Task Thread
//

import Foundation
import AppIntents

@available(iOS 16.0, *)
struct TaskThreadShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: AskPalIntent(),
            phrases: [
                "Ask \(.applicationName)",
                "Ask a Thread in \(.applicationName)",
                "Question for \(.applicationName)",
            ],
            shortTitle: "Ask Thread",
            systemImageName: "message.fill"
        )

        AppShortcut(
            intent: OpenPalChatIntent(),
            phrases: [
                "Open \(.applicationName) chat",
                "Chat with my Thread in \(.applicationName)",
                "Start \(.applicationName) conversation",
            ],
            shortTitle: "Open Chat",
            systemImageName: "bubble.left.and.bubble.right.fill"
        )
    }
}

