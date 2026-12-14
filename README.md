# Mobile Emulator Manager

[日本語版 README](README.ja.md)

Manage and control your iOS Simulators and Android Emulators directly from the VS Code sidebar!

## Features

- **Sidebar Integration:** View a list of all available iOS and Android devices in the Activity Bar.
- **Favorites:** Keep frequently used devices in a Favorites group at the top of the device list.
- **Smart Grouping:** Devices are neatly grouped by their OS Version (e.g., `iOS 26.0`, `Android 17 (API 37)`), making it easy to find the exact environment you need.
- **Start Devices:** Boot up your simulator/emulator with a single click. A loading indicator will appear, ensuring the device is fully booted and recognized before the status updates.
- **Cold Boot Android Devices:** Start a stopped Android emulator without loading its snapshot, which helps recover from corrupted snapshots or boot loops.
- **Android Launch Options:** Select startup options for a stopped Android emulator, including Cold Boot, boot animation, audio, GPU mode, memory, and additional arguments. Saved options become the default for future starts.
- **Android Launch Profiles:** Save multiple named launch-option sets and start an Android emulator with the selected profile.
- **Timeouts and Cancellation:** Start, stop, and install operations can be cancelled from their progress notification. Commands time out automatically instead of leaving the operation running indefinitely. Cancelling an Android start stops waiting for boot completion, but an emulator that has already launched continues starting in the background.
- **Localized UI:** Runtime messages, commands, views, and settings follow the VS Code display language, with English and Japanese translations included.
- **Quick Start from Command Palette:** Run **Mobile Emulator Manager: Start Device...** to choose Android or iOS, then start a stopped device without opening the sidebar.
- **Quick Start and Install from Command Palette:** Run **Mobile Emulator Manager: Start and Install App...** to choose a stopped device and install an app in one flow.
- **Stop Devices:** Shut down running emulators quickly without needing terminal commands.
- **Install Apps:** Right-click a running Android emulator or iOS simulator and select an Android `.apk` or an iOS Simulator `.app` or `.ipa` to install.
- **Install Last App:** Reinstall the most recently installed `.apk`, `.app`, or `.ipa` for the selected platform without browsing for the file again.
- **Quick Install Last App from Command Palette:** Run **Mobile Emulator Manager: Install Last App...** to choose a running device and reinstall the last app.
- **Start and Install Apps:** Right-click a stopped device, select an app file, and let the extension start the device before installing it.
- **Copy UDID (iOS):** Right-click any iOS simulator to easily copy its UDID to your clipboard.
- **Copy ADB Serial (Android):** Right-click a running Android emulator to copy its active ADB serial, such as `emulator-5554`.
- **Helpful Error Guidance:** When a start, stop, install, or copy action fails, the extension shows common next steps for issues like missing `adb`, missing Android Emulator tools, Xcode command line tool problems, unsupported app files, or devices that are not running.
- **Detailed Output Logs:** The **Mobile Emulator Manager** Output channel records actions, commands, and failure details for troubleshooting.

## Requirements

- **iOS:** Requires Xcode and `xcrun simctl` command line tools to be installed. (Mac only)
- **Android:** Requires Android Studio / Android SDK to be installed. 
  - By default, the extension uses the `mobileEmulatorManager.androidSdkPath` VS Code setting, then `ANDROID_SDK_ROOT`, `ANDROID_HOME`, and finally the platform default SDK location (`~/Library/Android/sdk` on macOS, `%LOCALAPPDATA%\Android\Sdk` on Windows, or `~/Android/Sdk` / `~/Android/sdk` on Linux).
  - Android SDK Platform-Tools must be available so the extension can run `adb`.
  - Android Emulator must be installed so the extension can list and start AVDs.

## Settings

- **`mobileEmulatorManager.androidSdkPath`:** Optional path to your Android SDK. Use this when automatic detection through environment variables and platform defaults does not find your SDK.
- **`mobileEmulatorManager.xcodeDeveloperPath`:** Optional path to Xcode's Developer directory, such as `/Applications/Xcode.app/Contents/Developer`. This selection also applies when installing apps on iOS Simulators. When empty, the extension uses the Xcode selected by `xcode-select --print-path`.
- **`mobileEmulatorManager.androidEmulatorArgs`:** Optional additional Android Emulator arguments. Add one argument per list entry (for example, `"-gpu"` and `"software"` as separate entries). These follow the structured launch options and precede the additional arguments from the selected launch options or profile. Explicit additional arguments replace saved defaults; when omitted, saved defaults are used.

## Usage

1. Open the Activity Bar and click on the **Mobile Emulator Manager** icon (mobile device symbol).
2. You will see a list of iOS and Android devices, categorized by their OS version.
3. Click the **Play** (start) or **Stop** button next to a device to control it.
4. Run **Mobile Emulator Manager: Start Device...** from the Command Palette, choose Android or iOS, then start a stopped device from Quick Pick.
5. Run **Mobile Emulator Manager: Start and Install App...** from the Command Palette to choose a stopped device and install an app after it starts.
6. Run **Mobile Emulator Manager: Install Last App...** from the Command Palette to choose a running device and reinstall the most recent app for that platform.
7. Right-click a running device and select **Install App...** to choose an Android `.apk` or an iOS Simulator `.app` or `.ipa`.
8. Right-click a running device and select **Install Last App** to reinstall the most recent app for that platform.
9. Right-click a stopped device and select **Start and Install App...** to start it and install an app in one flow.
10. For iOS devices, right-click and select **Copy UDID** to copy the device ID.
11. For running Android emulators, right-click and select **Copy ADB Serial** to copy the active ADB serial.

## Troubleshooting

- If Android devices do not appear, make sure Android Studio, Android SDK, Android Emulator, and Android SDK Platform-Tools are installed.
- If Android actions fail with an `adb` error, set `mobileEmulatorManager.androidSdkPath`, `ANDROID_SDK_ROOT`, or `ANDROID_HOME` to your Android SDK path, or add `adb` to your `PATH`.
- If iOS actions fail because Xcode tools are unavailable, set `mobileEmulatorManager.xcodeDeveloperPath` to the desired Xcode Developer directory or update your `xcode-select` selection.
- If iOS devices do not appear or fail to start, make sure Xcode is installed and `xcrun simctl` works from your terminal.
- If app installation fails, select an `.apk` for Android and a Simulator-built `.app` or an `.ipa` containing one for iOS Simulator.
- If the device state looks stale, use the refresh button in the Devices view.
- For detailed command output and failure details, open the **Mobile Emulator Manager** channel in the VS Code Output panel.

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.
