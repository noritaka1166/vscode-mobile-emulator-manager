import * as vscode from "vscode";
import {
    type CommandContext,
    formatEmulator,
    selectEmulatorByState,
    withCancellation,
} from "./commandUtils";
import type { Emulator, EmulatorService } from "./emulatorService";
import { getIosInstallType } from "./iosSimulator";
import {
    logOutput,
    reportError,
    showInformationMessage,
    showWarningMessage,
} from "./messages";
import type {
    EmulatorTreeDataProvider,
    EmulatorTreeItem,
} from "./treeDataProvider";

export function registerInstallCommands({
    context,
    emulatorService,
    treeDataProvider,
    outputChannel,
}: CommandContext): void {
    context.subscriptions.push(
        vscode.commands.registerCommand(
            "emulators.quickStartAndInstallApp",
            async () => {
                const emulator = await selectEmulatorByState(
                    emulatorService,
                    "stopped",
                    vscode.l10n.t("start and install to"),
                    outputChannel,
                );
                if (!emulator) {
                    return;
                }

                const appUri = await selectAppFile(emulator.os);
                if (!appUri) {
                    return;
                }

                await startAndInstallAppWithProgress(
                    emulator,
                    appUri.fsPath,
                    emulatorService,
                    treeDataProvider,
                    context,
                    outputChannel,
                );
            },
        ),
        vscode.commands.registerCommand(
            "emulators.quickInstallLastApp",
            async () => {
                const emulator = await selectEmulatorByState(
                    emulatorService,
                    "running",
                    vscode.l10n.t("install last app to"),
                    outputChannel,
                );
                if (!emulator) {
                    return;
                }

                await installLastAppWithProgress(
                    emulator,
                    emulatorService,
                    context,
                    outputChannel,
                );
            },
        ),
        vscode.commands.registerCommand(
            "emulators.installApp",
            async (node: EmulatorTreeItem) => {
                if (!node?.emulator) {
                    return;
                }

                const emulator = node.emulator;
                const appUri = await selectAppFile(emulator.os);
                if (!appUri) {
                    return;
                }

                await vscode.window.withProgress(
                    {
                        location: vscode.ProgressLocation.Notification,
                        title: vscode.l10n.t(
                            "Installing {0} to {1}...",
                            getFileName(appUri.fsPath),
                            emulator.name,
                        ),
                        cancellable: true,
                    },
                    async (_progress, cancellationToken) => {
                        await withCancellation(
                            cancellationToken,
                            async (signal) => {
                                logOutput(
                                    outputChannel,
                                    `Installing ${appUri.fsPath} to ${formatEmulator(emulator)}.`,
                                );
                                try {
                                    await emulatorService.installApp(
                                        emulator,
                                        appUri.fsPath,
                                        signal,
                                    );
                                    await saveLastAppPath(
                                        context,
                                        emulator.os,
                                        appUri.fsPath,
                                    );
                                    logOutput(
                                        outputChannel,
                                        `Installed ${appUri.fsPath} to ${formatEmulator(emulator)} successfully.`,
                                    );
                                    showInformationMessage(
                                        vscode.l10n.t(
                                            "Installed app to {0} successfully.",
                                            emulator.name,
                                        ),
                                    );
                                } catch (error: unknown) {
                                    reportError(
                                        outputChannel,
                                        vscode.l10n.t(
                                            "Failed to install app to {0}",
                                            emulator.name,
                                        ),
                                        error,
                                    );
                                }
                            },
                        );
                    },
                );
            },
        ),
        vscode.commands.registerCommand(
            "emulators.installLastApp",
            async (node: EmulatorTreeItem) => {
                if (!node?.emulator) {
                    return;
                }

                await installLastAppWithProgress(
                    node.emulator,
                    emulatorService,
                    context,
                    outputChannel,
                );
            },
        ),
        vscode.commands.registerCommand(
            "emulators.startAndInstallApp",
            async (node: EmulatorTreeItem) => {
                if (!node?.emulator) {
                    return;
                }

                const emulator = node.emulator;
                const appUri = await selectAppFile(emulator.os);
                if (!appUri) {
                    return;
                }

                await startAndInstallAppWithProgress(
                    emulator,
                    appUri.fsPath,
                    emulatorService,
                    treeDataProvider,
                    context,
                    outputChannel,
                );
            },
        ),
    );
}
const LAST_ANDROID_APP_PATH_KEY = "lastAndroidAppPath";
const LAST_IOS_APP_PATH_KEY = "lastIosAppPath";
function getLastAppPath(
    context: vscode.ExtensionContext,
    os: "iOS" | "Android",
): string | undefined {
    return context.globalState.get<string>(getLastAppPathKey(os));
}

async function saveLastAppPath(
    context: vscode.ExtensionContext,
    os: "iOS" | "Android",
    appPath: string,
): Promise<void> {
    await context.globalState.update(getLastAppPathKey(os), appPath);
}

function getLastAppPathKey(os: "iOS" | "Android"): string {
    return os === "Android" ? LAST_ANDROID_APP_PATH_KEY : LAST_IOS_APP_PATH_KEY;
}

function getAppFileExtension(os: "iOS" | "Android"): string {
    return os === "Android" ? ".apk" : ".app / .ipa";
}

function getFileName(filePath: string): string {
    return filePath.split(/[\\/]/).pop() || filePath;
}

async function startAndInstallAppWithProgress(
    emulator: Emulator,
    appPath: string,
    emulatorService: EmulatorService,
    treeDataProvider: EmulatorTreeDataProvider,
    context: vscode.ExtensionContext,
    outputChannel: vscode.OutputChannel,
): Promise<void> {
    await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: vscode.l10n.t(
                "Starting {0} and installing {1}...",
                emulator.name,
                getFileName(appPath),
            ),
            cancellable: true,
        },
        async (_progress, cancellationToken) => {
            await withCancellation(cancellationToken, async (signal) => {
                logOutput(
                    outputChannel,
                    `Starting ${formatEmulator(emulator)} and installing ${appPath}.`,
                );
                try {
                    await emulatorService.startEmulator(emulator, signal);
                    await emulatorService.installApp(emulator, appPath, signal);
                    await saveLastAppPath(context, emulator.os, appPath);
                    logOutput(
                        outputChannel,
                        `Started ${formatEmulator(emulator)} and installed ${appPath} successfully.`,
                    );
                    showInformationMessage(
                        vscode.l10n.t(
                            "Started {0} and installed app successfully.",
                            emulator.name,
                        ),
                    );
                    treeDataProvider.refresh();
                } catch (error: unknown) {
                    reportError(
                        outputChannel,
                        vscode.l10n.t(
                            "Failed to start and install app to {0}",
                            emulator.name,
                        ),
                        error,
                    );
                }
            });
        },
    );
}

async function installLastAppWithProgress(
    emulator: Emulator,
    emulatorService: EmulatorService,
    context: vscode.ExtensionContext,
    outputChannel: vscode.OutputChannel,
): Promise<void> {
    const appPath = getLastAppPath(context, emulator.os);
    if (!appPath) {
        logOutput(
            outputChannel,
            `No recent ${getAppFileExtension(emulator.os)} file found for ${emulator.os}.`,
        );
        showInformationMessage(
            vscode.l10n.t(
                "No recent {0} file found for {1}. Use Install App... first.",
                getAppFileExtension(emulator.os),
                emulator.os,
            ),
        );
        return;
    }

    try {
        await vscode.workspace.fs.stat(vscode.Uri.file(appPath));
    } catch {
        logOutput(
            outputChannel,
            `Last ${emulator.os} app file no longer exists: ${appPath}`,
        );
        showWarningMessage(
            vscode.l10n.t(
                "The last {0} app file no longer exists: {1}",
                emulator.os,
                appPath,
            ),
        );
        return;
    }

    await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: vscode.l10n.t(
                "Installing {0} to {1}...",
                getFileName(appPath),
                emulator.name,
            ),
            cancellable: true,
        },
        async (_progress, cancellationToken) => {
            await withCancellation(cancellationToken, async (signal) => {
                logOutput(
                    outputChannel,
                    `Installing last app ${appPath} to ${formatEmulator(emulator)}.`,
                );
                try {
                    await emulatorService.installApp(emulator, appPath, signal);
                    logOutput(
                        outputChannel,
                        `Installed last app ${appPath} to ${formatEmulator(emulator)} successfully.`,
                    );
                    showInformationMessage(
                        vscode.l10n.t(
                            "Installed {0} to {1} successfully.",
                            getFileName(appPath),
                            emulator.name,
                        ),
                    );
                } catch (error: unknown) {
                    reportError(
                        outputChannel,
                        vscode.l10n.t(
                            "Failed to install last app to {0}",
                            emulator.name,
                        ),
                        error,
                    );
                }
            });
        },
    );
}

async function selectAppFile(
    os: "iOS" | "Android",
): Promise<vscode.Uri | undefined> {
    const fileSelection = await vscode.window.showOpenDialog({
        canSelectFiles: true,
        canSelectFolders: os === "iOS",
        canSelectMany: false,
        openLabel: vscode.l10n.t("Install"),
        filters:
            os === "Android"
                ? { [vscode.l10n.t("Android APK")]: ["apk"] }
                : { [vscode.l10n.t("iOS (.app, .ipa)")]: ["app", "ipa"] },
    });

    const selected = fileSelection?.[0];
    if (selected && os === "iOS" && !getIosInstallType(selected.fsPath)) {
        showWarningMessage(
            vscode.l10n.t(
                "Guide: Select a Simulator .app bundle or an .ipa containing one.",
            ),
        );
        return undefined;
    }
    return selected;
}
