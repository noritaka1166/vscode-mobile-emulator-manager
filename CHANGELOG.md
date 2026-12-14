# Changelog

All notable changes to "Mobile Emulator Manager" will be documented in this file.

## [0.6.0] - Unreleased

### Added
- Install Simulator-built `.app` bundles directly on iOS Simulators, including when starting a device or reinstalling the last app
- Show distinct sidebar messages for empty device lists and discovery failures, with **Open Settings** and **Retry** actions when discovery fails

### Changed
- Cache the device list until refresh and share in-progress requests across sidebar groups to avoid repeated SDK calls
- Split Android and iOS services, command handlers, and the launch options webview into separate modules
- Added tests for device discovery caching, startup, shutdown, installation, timeouts, cancellation, and error handling
- Updated `@biomejs/biome` from 2.5.14 to 2.6.11 and `markdown-it` from 14.3.2 to 14.3.3

### Security
- Updated `glob`, `minimatch`, and `css-what` through npm overrides for `@vscode/l10n-dev` to address four Dependabot alerts

## [0.5.1] - 2026-10-08

### Fixed
- Restored the Copy ADB Serial context-menu action for running Android emulators, including favorites
- Prevented duplicate Android Emulator arguments when starting with saved launch options and ensured explicitly selected options replace saved additional arguments
- Applied the selected Xcode Developer Path when installing apps on iOS Simulators

### Changed
- Look up running Android emulators' AVD names in parallel to reduce device-list loading time
- Refactored Android startup polling and device icon selection for maintainability
- Updated transitive dependencies `brace-expansion` from 2.1.4 to 2.1.7 and `markdown-it` from 14.3.0 to 14.3.2

## [0.5.0] - 2026-09-21

### Added
- Added an Xcode Developer Path setting for selecting the Xcode installation used to manage iOS Simulators
- Added Android Emulator cold boot support
- Added configurable Android Emulator launch options, including reusable launch profiles
- Added the ability to mark devices as favorites and pin them at the top of the device list

### Changed
- Updated `@biomejs/biome` from 2.5.11 to 2.5.14

## [0.4.0] - 2026-09-20

### Fixed
- Open Device Hub on Xcode 27 and retain Simulator support on Xcode 26 and earlier, using the app bundled with the selected Xcode installation

## [0.3.1] - 2026-08-30

### Changed
- Refactored extension activation, command registration, emulator services, and the tree data provider to improve readability and maintainability
- Standardized TypeScript imports, string literals, formatting, logging, and test style with Biome
- Updated `@biomejs/biome` from 2.5.4 to 2.5.11 and aligned the Biome schema reference
- Updated `esbuild` from 0.28.1 to 0.28.2
- Updated transitive dependency `brace-expansion` from 2.1.2 to 2.1.4

## [0.3.0] - 2026-07-21

### Added
- Added Android SDK auto-detection through `ANDROID_SDK_ROOT` and platform-specific default paths for Windows and Linux
- Added cancellable progress notifications and command timeouts for device start, stop, and app installation operations
- Added English and Japanese localization for runtime UI messages, commands, views, and settings
- Added Biome linting and automated tests for Android SDK path resolution
- Added Android 17 (API 37) display support

### Changed
- Fetch iOS Simulators and Android Emulators in parallel to reduce device-list loading time

### Fixed
- Report Android stop operations as failed when the running device's ADB serial cannot be found
- Simplified command error-message selection to improve readability

## [0.2.0] - 2026-07-09

### Changed
- Improved Android emulator state detection by matching running AVD names with active ADB serials
- Improved Android OS and API level detection from AVD metadata
- Made Android AVD configuration parsing more tolerant of whitespace around values
- Refined device selection and error logging for emulator operations
- Replaced the Emulators activity bar icon with a dedicated SVG icon
- Improved Marketplace discoverability with a clearer name, description, categories, keywords, and gallery metadata
- Updated TypeScript from 6.0.3 to 7.0.2

### Fixed
- Fixed Android OS checks used when selecting and operating on emulators
- Removed redundant activation events now generated automatically by VS Code

## [0.1.0] - 2026-06-20

### Added
- Sidebar view to manage iOS Simulators and Android Emulators
- Smart grouping by OS version (e.g., iOS 26.0, Android 16 (API 36))
- Improved Android OS/API version detection from AVD metadata and config files
- Start and stop devices from the sidebar
- Start stopped devices from the Command Palette with an Android/iOS Quick Pick flow
- Install `.apk` files on running Android emulators and `.ipa` files on running iOS simulators
- Start stopped devices and install an app in one flow from the sidebar
- Start stopped devices and install an app in one flow from the Command Palette
- Reinstall the most recently used app per platform with Install Last App
- Copy UDID for iOS Simulators from the context menu
- Copy active ADB serial for running Android emulators
- Configurable Android SDK path via `mobileEmulatorManager.androidSdkPath`
- Helpful error guidance for missing tools, unsupported app files, install failures, and unavailable devices
- Detailed operation and command logs in the Mobile Emulator Manager Output channel
- Japanese README alongside the English README
- Auto-refresh of device status after start/stop and start/install operations
