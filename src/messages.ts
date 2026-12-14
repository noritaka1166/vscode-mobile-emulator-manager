import * as vscode from "vscode";

export function logOutput(
    outputChannel: vscode.OutputChannel,
    message: string,
): void {
    outputChannel.appendLine(`[${new Date().toISOString()}] ${message}`);
}

function getGuidedErrorMessage(prefix: string, error: unknown): string {
    const details = getErrorDetails(error);
    const guide = getCauseGuide(details);
    return guide ? `${prefix}: ${details} ${guide}` : `${prefix}: ${details}`;
}

export function reportError(
    outputChannel: vscode.OutputChannel,
    prefix: string,
    error: unknown,
): void {
    if (getErrorDetails(error) === "Operation cancelled.") {
        logOutput(outputChannel, `${prefix}: Operation cancelled.`);
        showInformationMessage(vscode.l10n.t("Operation cancelled."));
        return;
    }

    const message = getGuidedErrorMessage(prefix, error);
    logOutput(outputChannel, message);
    vscode.window.showErrorMessage(message);
}

export function showInformationMessage(message: string): void {
    vscode.window.showInformationMessage(message);
}

export function showWarningMessage(message: string): void {
    vscode.window.showWarningMessage(message);
}

function getErrorDetails(error: unknown): string {
    if (error instanceof Error && error.message) {
        return error.message;
    }

    if (typeof error === "string" && error.trim()) {
        return error.trim();
    }

    return vscode.l10n.t("Unknown error.");
}

function getCauseGuide(details: string): string | undefined {
    const normalized = details.toLowerCase();

    if (
        matchesAny(normalized, [
            "adb: command not found",
            "adb: not found",
            "enoent",
        ]) &&
        normalized.includes("adb")
    ) {
        return vscode.l10n.t(
            "Guide: ADB was not found. Install Android SDK Platform-Tools, then set mobileEmulatorManager.androidSdkPath, ANDROID_SDK_ROOT, ANDROID_HOME, or add adb to PATH.",
        );
    }

    if (
        normalized.includes("/emulator/emulator") &&
        matchesAny(normalized, ["no such file", "not found", "enoent"])
    ) {
        return vscode.l10n.t(
            "Guide: The Android emulator command was not found. Install Android Emulator in Android Studio and make sure mobileEmulatorManager.androidSdkPath, ANDROID_SDK_ROOT, or ANDROID_HOME points to your SDK.",
        );
    }

    if (
        normalized.includes("xcrun") &&
        matchesAny(normalized, [
            "unable to find utility",
            "not found",
            "xcode-select",
        ])
    ) {
        return vscode.l10n.t(
            "Guide: Xcode command line tools were not found. Install Xcode and check mobileEmulatorManager.xcodeDeveloperPath or your xcode-select configuration.",
        );
    }

    if (normalized.includes("unable to boot device")) {
        return vscode.l10n.t(
            "Guide: The iOS Simulator could not boot. Check that the device is available in Xcode Devices and Simulators.",
        );
    }

    if (
        normalized.includes("is not running") ||
        normalized.includes("could not be found")
    ) {
        return vscode.l10n.t(
            "Guide: Check that the target emulator is running, then refresh the device list and try again.",
        );
    }

    if (normalized.includes("please select an .apk file")) {
        return vscode.l10n.t("Guide: Select an .apk file for Android.");
    }

    if (normalized.includes("please select an .app bundle")) {
        return vscode.l10n.t(
            "Guide: Select a Simulator .app bundle or an .ipa containing one.",
        );
    }

    if (
        normalized.includes("does not contain a payload directory") ||
        normalized.includes("does not contain an app bundle")
    ) {
        return vscode.l10n.t(
            "Guide: The selected .ipa does not contain a Simulator-installable .app. Choose an app built for iOS Simulator.",
        );
    }

    if (
        normalized.includes("install_failed") ||
        normalized.includes("failure [")
    ) {
        return vscode.l10n.t(
            "Guide: APK installation failed. Check signing, minSdk, existing app signature mismatch, and device storage.",
        );
    }

    if (
        normalized.includes("failed to install") &&
        normalized.includes("simctl")
    ) {
        return vscode.l10n.t(
            "Guide: iOS Simulator installation failed. Choose an app built for iOS Simulator.",
        );
    }

    return undefined;
}

function matchesAny(value: string, needles: string[]): boolean {
    return needles.some((needle) => value.includes(needle));
}
