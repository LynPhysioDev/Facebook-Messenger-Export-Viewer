# 💬 Facebook-Messenger-Export-Viewer

A fast, lightweight, and 100% offline Windows and macOS desktop application built with **Tauri**, **React**, **TypeScript**, and **Tailwind CSS** for parsing, searching, and viewing **Facebook Account** and **Messenger End-to-End Encrypted (E2EE)** data exports locally.

![Platform](https://img.shields.io/badge/Platform-Windows%20%7C%20macOS-0078D6)
![Framework](https://img.shields.io/badge/Built%20With-Tauri%20%2B%20React-24C8DB?logo=tauri&logoColor=white)
![Privacy](https://img.shields.io/badge/Privacy-100%25%20Local%20%26%20Offline-2EA44F)

👉 **[Download Latest Windows Installer (.exe)](../../releases/latest)**

👉 **[Download Latest Mac Installer (.dmg)](../../releases/latest)**

---

## 🖼️ Screenshots

### Welcome & Local Privacy Guarantee
![Welcome Screen](docs/screenshots/01-welcome.png)

### Clean Desktop Workspace & Dedicated Import Buttons
![Main Empty Workspace](docs/screenshots/02-main-empty.png)

### Built-In Step-by-Step Export Guide (Facebook & Messenger E2EE)
| Facebook Account Export Instructions | Messenger Encrypted Chats Instructions |
| :---: | :---: |
| ![Facebook Export Guide](docs/screenshots/03-guide-facebook.png) | ![Messenger Export Guide](docs/screenshots/04-guide-messenger.png) |

### Automatic Format Detection & Drag-and-Drop Support
![Automatic Format Detection](docs/screenshots/05-auto-detect.png)

---

## ✨ Features

- **🔒 100% Private & Offline:** All `.zip` extraction, JSON parsing, UTF-8 decoding, and media rendering happen strictly on your computer. Zero telemetry or external network requests.
- **🤖 Smart Auto-Detection & Dual-Tab Support:** Automatically distinguishes between **Facebook Account Exports** (`your_facebook_activity/messages`) and **Messenger Secure Storage (E2EE) Exports**, routing each to its dedicated tab without overwriting data.
- **📁 Direct `.zip` & Folder Drag-and-Drop:** Drop raw `.zip` archives or extracted folders directly onto the window without manual pre-extraction.
- **⚡ 60 FPS Virtualized Scrolling:** Powered by windowed list virtualization (`@tanstack/react-virtual`) to open and scroll smoothly through multi-year threads with 50,000+ messages.
- **🔍 Instant Search & Jump-to-Date:** Filter conversations in the sidebar (`Ctrl + K`), search keywords inside any open thread, or jump directly to specific dates via the calendar picker.
- **🖼️ Media, Audio & Links Gallery Drawer:** Browse shared photos, videos, voice messages, and links in a dedicated side panel.
- **🌓 Light & Dark Themes + Typography Controls:** Switch between Dark and Light modes, adjust message font sizes, and persist loaded exports across sessions.

---

## 🛠️ Built With

- **Desktop Runtime:** Tauri (Rust-backed, using WebView2 on Windows and WKWebView on macOS)
- **Frontend:** React 19, TypeScript, Tailwind CSS, Lucide Icons
- **Performance & Parsing:** `@tanstack/react-virtual`, JSZip, native Latin-1 → UTF-8 mojibake decoder

---

## 📦 How to Download & Run

1. Open the **[Releases](../../releases/latest)** tab on the right side of this repository.
2. Download the latest Windows installer (`Facebook-Messenger-Export-Viewer_x.x.x_x64-setup.exe`).
3. Run the installer to launch **Facebook-Messenger-Export-Viewer** on Windows.

### macOS (13.3 or later, Apple Silicon and Intel)

1. Download `Facebook-Messenger-Export-Viewer_x.x.x_universal.dmg` from the same page.
2. Open it and drag the app onto **Applications**.
3. Open the app. macOS will block it the first time because it is not notarized by Apple. Go to **System Settings → Privacy & Security**, scroll down, and click **Open Anyway**. You only need to do this once per version.

---

## 💻 Local Development Setup

To run or build the application from source:

```bash
# Clone the repository
git clone [https://github.com/](https://github.com/)<your-username>/Facebook-Messenger-Export-Viewer.git

# Navigate into the project folder
cd Facebook-Messenger-Export-Viewer

# Install dependencies
npm install

# Run in development mode
npm run tauri dev

# Build a production installer (.exe / .msi on Windows, .dmg on macOS)
npm run tauri build