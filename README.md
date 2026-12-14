# Mobile Emulator Manager: iOS & Android

**Start a device and install your build from the VS Code sidebar.** Pick an Android Emulator or iOS Simulator, choose your app, and let the extension wait for the device to finish booting.

[Install from the VS Code Marketplace](https://marketplace.visualstudio.com/items?itemName=noritaka1166.mobile-emulator-manager) · [日本語](README.ja.md) · [Changelog](CHANGELOG.md) · [Report an issue](https://github.com/noritaka1166/vscode-mobile-emulator-manager/issues)

![The VS Code sidebar highlights the Start button next to Pixel 7, followed by Android booting to the home screen.](assets/android-demo.gif)

Select **▶ Start** next to a device to boot it. The demo shows the Pixel 7 boot sequence at 3× speed.

## Try it with your latest build

1. Open **Emulators** in the Activity Bar. Expand **Android** or **iOS**, then an OS version.
2. Hover over a stopped device and select **More Actions... → Start and Install App...**.
3. Select a build from the table below. Follow startup and installation in the progress notification.

| Target | What to select | Example |
| --- | --- | --- |
| Android Emulator | An Android package (`.apk`) | `app-debug.apk` |
| iOS Simulator | A Simulator-built `.app` bundle, or an `.ipa` containing one | `Runner.app` |

For example, after building a Flutter app for the iOS Simulator, select `build/ios/iphonesimulator/Runner.app` directly. You can also use Simulator builds from React Native or Xcode. A build for a physical iPhone won't work in the Simulator.

**Testing another build?** If you rebuild at the same path, select **Install Last App** on a running device. The extension remembers the last successful install path separately for Android and iOS. You can reuse it on another device on the same platform.

## Set up your devices

Use VS Code 1.80 or later in a trusted workspace. The extension uses local developer tools and lists devices you've already created. Set up only the platforms you use.

| Platform | Host | Before you start |
| --- | --- | --- |
| Android | macOS, Windows, Linux | Install Android Emulator and SDK Platform-Tools (`adb`) in Android Studio's SDK Manager. Create an Android Virtual Device (AVD) in Device Manager. |
| iOS | macOS | Install Xcode and an iOS Simulator runtime. Check that `xcrun simctl list devices available` lists your simulator. |

To install the extension from a terminal, run:

```sh
code --install-extension noritaka1166.mobile-emulator-manager
```

## Sidebar shortcuts

Hover over a device to see its actions. Pin the devices you use most with **Add to Favorites** to keep them above the OS groups.

| Device state | Action | Result |
| --- | --- | --- |
| Stopped | **Start** | Boot the device and show progress until it's ready |
| Stopped | **More Actions... → Start and Install App...** | Choose a build before starting the device |
| Running | **Install App...** | Select a new build |
| Running | **Install Last App** | Reinstall from the last saved path for that platform |
| Running | **Stop** | Shut down the device |

Right-click an iOS Simulator to **Copy UDID**, or a running Android Emulator to **Copy ADB Serial** (for example, `emulator-5554`).

**Prefer the keyboard?** Open the Command Palette with `Ctrl+Shift+P` or `Cmd+Shift+P` on macOS. Type `Mobile Emulator Manager`, then choose **Start Device...**, **Start and Install App...**, or **Install Last App...**.

## Android launch profiles

Open **More Actions...** on a stopped Android device.

- **Cold Boot** skips the saved snapshot. Try it when a device gets stuck during startup.
- **Start with Launch Options...** lets you adjust boot animation, audio, GPU mode, memory, and extra arguments. Save your usual choices as defaults or name a profile for a specific test.
- **Start with Profile...** appears after you save a profile. For example, save a profile with audio disabled for screen sharing.

## Settings

Search for `Mobile Emulator Manager` in VS Code Settings. Leave the paths empty if your devices already appear.

| Setting | When to use it |
| --- | --- |
| `mobileEmulatorManager.androidSdkPath` | Point to the Android SDK root if automatic detection fails. |
| `mobileEmulatorManager.xcodeDeveloperPath` | Choose a specific Xcode installation, such as `/Applications/Xcode.app/Contents/Developer`. This also applies to app installs. The default follows `xcode-select --print-path`. |
| `mobileEmulatorManager.androidEmulatorArgs` | Pass one argument per entry, for example `["-gpu", "software"]`. |

Android SDK lookup order is the VS Code setting, `ANDROID_SDK_ROOT`, `ANDROID_HOME`, then the platform defaults (`~/Library/Android/sdk` on macOS, `%LOCALAPPDATA%\Android\Sdk` on Windows, and `~/Android/Sdk` or `~/Android/sdk` on Linux).

Android applies structured launch options first, then arguments from VS Code Settings, then extra arguments from the selected options or profile. Explicit extra arguments replace saved defaults. Omitting them keeps the defaults.

## Troubleshooting

| Symptom | What to try |
| --- | --- |
| The sidebar shows a warning | Select **Open Settings**, correct the SDK or Xcode path, then select **Retry**. For `adb` errors, check SDK Platform-Tools. |
| No devices are configured | Create an AVD in Android Studio or a simulator in Xcode, then select **Refresh** in **Devices**. |
| A device started outside VS Code still looks stopped | Select **Refresh** to reload the cached list. |
| Installation fails | Check the target platform and build type. If you moved the build, select it again with **Install App...**. |
| An operation takes too long | Cancel it from the progress notification. External commands have timeouts. An Android Emulator that has already launched may continue booting in the background. |

For command output and error details, open **View → Output** and select **Mobile Emulator Manager**. When [reporting a problem](https://github.com/noritaka1166/vscode-mobile-emulator-manager/issues), include your OS, extension version, and relevant log lines after removing private information.

[Security policy](SECURITY.md) · [MIT License](LICENSE)
