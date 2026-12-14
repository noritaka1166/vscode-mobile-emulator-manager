import * as vscode from "vscode";
import {
    type AndroidLaunchOptions,
    getAndroidLaunchProfiles,
} from "./androidSdk";
import {
    type CommandContext,
    formatEmulator,
    selectEmulatorByState,
    withCancellation,
} from "./commandUtils";
import type { Emulator, EmulatorService } from "./emulatorService";
import {
    ANDROID_LAUNCH_PROFILES_KEY,
    selectAndroidLaunchOptions,
} from "./launchOptionsWebview";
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

export function registerDeviceCommands({
    context,
    emulatorService,
    treeDataProvider,
    outputChannel,
}: CommandContext): void {
    context.subscriptions.push(
        vscode.commands.registerCommand(
            "emulators.start",
            async (node: EmulatorTreeItem) => {
                if (node?.emulator) {
                    await startEmulatorWithProgress(
                        node.emulator,
                        emulatorService,
                        treeDataProvider,
                        outputChannel,
                    );
                }
            },
        ),
        vscode.commands.registerCommand("emulators.quickStart", async () => {
            const emulator = await selectEmulatorByState(
                emulatorService,
                "stopped",
                vscode.l10n.t("start"),
                outputChannel,
            );
            if (!emulator) {
                return;
            }

            await startEmulatorWithProgress(
                emulator,
                emulatorService,
                treeDataProvider,
                outputChannel,
            );
        }),
        vscode.commands.registerCommand(
            "emulators.coldStart",
            async (node?: EmulatorTreeItem) => {
                const emulator =
                    node?.emulator ||
                    (await selectEmulatorByState(
                        emulatorService,
                        "stopped",
                        vscode.l10n.t("cold boot"),
                        outputChannel,
                        "Android",
                    ));
                if (emulator?.os !== "Android") {
                    return;
                }

                await startEmulatorWithProgress(
                    emulator,
                    emulatorService,
                    treeDataProvider,
                    outputChannel,
                    { coldBoot: true },
                );
            },
        ),
        vscode.commands.registerCommand(
            "emulators.moreActions",
            async (node?: EmulatorTreeItem) => {
                const emulator = node?.emulator;
                if (emulator?.state !== "stopped") {
                    return;
                }

                const actions: Array<{
                    label: string;
                    description: string;
                    command: string;
                }> = [
                    {
                        label: vscode.l10n.t("Start and Install App..."),
                        description: vscode.l10n.t(
                            "Start this device, then select an app to install.",
                        ),
                        command: "emulators.startAndInstallApp",
                    },
                ];
                if (emulator.os === "Android") {
                    const profiles = getAndroidLaunchProfiles(
                        context.globalState.get<unknown>(
                            ANDROID_LAUNCH_PROFILES_KEY,
                        ),
                    );
                    actions.unshift(
                        {
                            label: vscode.l10n.t(
                                "Start with Launch Options...",
                            ),
                            description: vscode.l10n.t(
                                "Choose startup settings such as GPU mode and memory.",
                            ),
                            command: "emulators.startWithLaunchOptions",
                        },
                        {
                            label: vscode.l10n.t("Cold Boot"),
                            description: vscode.l10n.t(
                                "Start without loading the saved snapshot.",
                            ),
                            command: "emulators.coldStart",
                        },
                    );
                    if (profiles.length > 0) {
                        actions.unshift({
                            label: vscode.l10n.t("Start with Profile..."),
                            description: vscode.l10n.t(
                                "Choose a saved Android launch profile.",
                            ),
                            command: "emulators.startWithLaunchProfile",
                        });
                    }
                }

                const action = await vscode.window.showQuickPick(actions, {
                    placeHolder: vscode.l10n.t("Select an action"),
                });
                if (action) {
                    await vscode.commands.executeCommand(action.command, node);
                }
            },
        ),
        vscode.commands.registerCommand(
            "emulators.startWithLaunchOptions",
            async (node?: EmulatorTreeItem) => {
                const emulator =
                    node?.emulator ||
                    (await selectEmulatorByState(
                        emulatorService,
                        "stopped",
                        vscode.l10n.t("start with launch options"),
                        outputChannel,
                        "Android",
                    ));
                if (emulator?.os !== "Android") {
                    return;
                }

                const launchOptions = await selectAndroidLaunchOptions(
                    context,
                    (options) =>
                        emulatorService.android.setDefaultAndroidLaunchOptions(
                            options,
                        ),
                );
                if (!launchOptions) {
                    return;
                }

                await startEmulatorWithProgress(
                    emulator,
                    emulatorService,
                    treeDataProvider,
                    outputChannel,
                    launchOptions,
                );
            },
        ),
        vscode.commands.registerCommand(
            "emulators.startWithLaunchProfile",
            async (node?: EmulatorTreeItem) => {
                const emulator =
                    node?.emulator ||
                    (await selectEmulatorByState(
                        emulatorService,
                        "stopped",
                        vscode.l10n.t("start with profile"),
                        outputChannel,
                        "Android",
                    ));
                if (emulator?.os !== "Android") {
                    return;
                }

                const profiles = getAndroidLaunchProfiles(
                    context.globalState.get<unknown>(
                        ANDROID_LAUNCH_PROFILES_KEY,
                    ),
                );
                const selected = await vscode.window.showQuickPick(
                    profiles.map((profile) => ({
                        label: profile.name,
                        description: formatAndroidLaunchProfile(
                            profile.options,
                        ),
                        profile,
                    })),
                    {
                        placeHolder: vscode.l10n.t("Select a launch profile"),
                    },
                );
                if (!selected) {
                    return;
                }

                await startEmulatorWithProgress(
                    emulator,
                    emulatorService,
                    treeDataProvider,
                    outputChannel,
                    selected.profile.options,
                );
            },
        ),
        vscode.commands.registerCommand(
            "emulators.stop",
            async (node: EmulatorTreeItem) => {
                if (node?.emulator) {
                    const emulator = node.emulator;
                    await vscode.window.withProgress(
                        {
                            location: vscode.ProgressLocation.Notification,
                            title: vscode.l10n.t(
                                "Stopping {0}...",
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
                                        `Stopping ${formatEmulator(emulator)}.`,
                                    );
                                    try {
                                        await emulatorService.stopEmulator(
                                            emulator,
                                            signal,
                                        );
                                        logOutput(
                                            outputChannel,
                                            `Stopped ${formatEmulator(emulator)} successfully.`,
                                        );
                                        showInformationMessage(
                                            vscode.l10n.t(
                                                "Stopped {0} successfully.",
                                                emulator.name,
                                            ),
                                        );
                                        treeDataProvider.refresh();
                                    } catch (error: unknown) {
                                        reportError(
                                            outputChannel,
                                            vscode.l10n.t(
                                                "Failed to stop {0}",
                                                emulator.name,
                                            ),
                                            error,
                                        );
                                    }
                                },
                            );
                        },
                    );
                }
            },
        ),
        vscode.commands.registerCommand(
            "emulators.copyId",
            async (node: EmulatorTreeItem) => {
                if (node?.emulator) {
                    await vscode.env.clipboard.writeText(node.emulator.id);
                    logOutput(
                        outputChannel,
                        `Copied UDID for ${formatEmulator(node.emulator)}: ${node.emulator.id}`,
                    );
                    showInformationMessage(
                        vscode.l10n.t("Copied UDID: {0}", node.emulator.id),
                    );
                }
            },
        ),
        vscode.commands.registerCommand(
            "emulators.copyAndroidSerial",
            async (node: EmulatorTreeItem) => {
                const emulator = node?.emulator;
                if (emulator?.os !== "Android") {
                    return;
                }

                try {
                    logOutput(
                        outputChannel,
                        `Resolving ADB serial for ${formatEmulator(emulator)}.`,
                    );
                    const serial =
                        await emulatorService.android.getRunningAndroidSerial(
                            emulator.id,
                        );
                    if (!serial) {
                        logOutput(
                            outputChannel,
                            `ADB serial could not be found for ${formatEmulator(emulator)}.`,
                        );
                        showWarningMessage(
                            vscode.l10n.t(
                                "{0} is not running or its ADB serial could not be found.",
                                emulator.name,
                            ),
                        );
                        return;
                    }

                    await vscode.env.clipboard.writeText(serial);
                    logOutput(
                        outputChannel,
                        `Copied ADB serial for ${formatEmulator(emulator)}: ${serial}`,
                    );
                    showInformationMessage(
                        vscode.l10n.t("Copied ADB serial: {0}", serial),
                    );
                } catch (error: unknown) {
                    reportError(
                        outputChannel,
                        vscode.l10n.t(
                            "Failed to copy ADB serial for {0}",
                            emulator.name,
                        ),
                        error,
                    );
                }
            },
        ),
    );
}
function formatAndroidLaunchProfile(options: AndroidLaunchOptions): string {
    const details: string[] = [];
    if (options.coldBoot) {
        details.push(vscode.l10n.t("Cold Boot"));
    }
    if (options.disableBootAnimation) {
        details.push(vscode.l10n.t("No boot animation"));
    }
    if (options.disableAudio) {
        details.push(vscode.l10n.t("No audio"));
    }
    if (options.gpuMode !== "default") {
        details.push(`GPU: ${options.gpuMode}`);
    }
    if (options.memoryMb) {
        details.push(vscode.l10n.t("{0} MB", options.memoryMb));
    }
    if (options.additionalArgs.length > 0) {
        details.push(
            vscode.l10n.t(
                "{0} additional arguments",
                options.additionalArgs.length,
            ),
        );
    }

    return details.length > 0
        ? details.join(" · ")
        : vscode.l10n.t("Default settings");
}

async function startEmulatorWithProgress(
    emulator: Emulator,
    emulatorService: EmulatorService,
    treeDataProvider: EmulatorTreeDataProvider,
    outputChannel: vscode.OutputChannel,
    launchOptions: Partial<AndroidLaunchOptions> = {},
): Promise<void> {
    const coldBoot = launchOptions.coldBoot === true;
    await vscode.window.withProgress(
        {
            location: vscode.ProgressLocation.Notification,
            title: coldBoot
                ? vscode.l10n.t("Cold booting {0}...", emulator.name)
                : vscode.l10n.t("Starting {0}...", emulator.name),
            cancellable: true,
        },
        async (_progress, cancellationToken) => {
            await withCancellation(cancellationToken, async (signal) => {
                logOutput(
                    outputChannel,
                    `${coldBoot ? "Cold booting" : "Starting"} ${formatEmulator(emulator)}.`,
                );
                try {
                    await emulatorService.startEmulator(
                        emulator,
                        signal,
                        launchOptions,
                    );
                    logOutput(
                        outputChannel,
                        `${coldBoot ? "Cold booted" : "Started"} ${formatEmulator(emulator)} successfully.`,
                    );
                    showInformationMessage(
                        coldBoot
                            ? vscode.l10n.t(
                                  "Cold booted {0} successfully.",
                                  emulator.name,
                              )
                            : vscode.l10n.t(
                                  "Started {0} successfully.",
                                  emulator.name,
                              ),
                    );
                    treeDataProvider.refresh();
                } catch (error: unknown) {
                    reportError(
                        outputChannel,
                        coldBoot
                            ? vscode.l10n.t(
                                  "Failed to cold boot {0}",
                                  emulator.name,
                              )
                            : vscode.l10n.t(
                                  "Failed to start {0}",
                                  emulator.name,
                              ),
                        error,
                    );
                }
            });
        },
    );
}
