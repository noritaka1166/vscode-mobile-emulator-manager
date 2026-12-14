import * as vscode from "vscode";
import { NodeCommandRunner } from "./commandRunner";
import { registerDeviceCommands } from "./deviceCommands";
import { EmulatorService } from "./emulatorService";
import { getFavoriteEmulatorKey, getFavoriteEmulatorKeys } from "./favorites";
import { registerInstallCommands } from "./installCommands";
import { ANDROID_LAUNCH_OPTIONS_KEY } from "./launchOptionsWebview";
import { logOutput } from "./messages";
import {
    EmulatorTreeDataProvider,
    type EmulatorTreeItem,
} from "./treeDataProvider";

const FAVORITE_EMULATOR_KEYS = "favoriteEmulatorKeys";
export function activate(context: vscode.ExtensionContext): void {
    const outputChannel = vscode.window.createOutputChannel(
        "Mobile Emulator Manager",
    );
    const log = (message: string) => logOutput(outputChannel, message);
    const emulatorService = new EmulatorService({
        runner: new NodeCommandRunner(log),
        log,
        settings: () => {
            const config = vscode.workspace.getConfiguration(
                "mobileEmulatorManager",
            );
            return {
                androidSdkPath: config.get<string>("androidSdkPath"),
                xcodeDeveloperPath: config.get<string>("xcodeDeveloperPath"),
                androidEmulatorArgs: config.get("androidEmulatorArgs"),
            };
        },
        warnings: {
            ios: vscode.l10n.t("Could not load iOS simulators. Check Xcode."),
            sdk: vscode.l10n.t("Android SDK not found."),
            tool: vscode.l10n.t("Android Emulator tool not found."),
            adb: vscode.l10n.t("Could not check device status. Check adb."),
            android: vscode.l10n.t("Could not load Android emulators."),
        },
    });
    emulatorService.android.setDefaultAndroidLaunchOptions(
        context.globalState.get<unknown>(ANDROID_LAUNCH_OPTIONS_KEY),
    );
    const favoriteEmulatorKeys = getFavoriteEmulatorKeys(
        context.globalState.get<unknown>(FAVORITE_EMULATOR_KEYS),
    );
    const treeDataProvider = new EmulatorTreeDataProvider(
        emulatorService,
        favoriteEmulatorKeys,
    );
    const treeView = vscode.window.createTreeView("emulatorsView", {
        treeDataProvider,
    });
    const updateFavorite = async (
        node: EmulatorTreeItem | undefined,
        favorite: boolean,
    ): Promise<void> => {
        if (!node?.emulator) {
            return;
        }

        const key = getFavoriteEmulatorKey(node.emulator);
        if (favorite) {
            favoriteEmulatorKeys.add(key);
        } else {
            favoriteEmulatorKeys.delete(key);
        }
        await context.globalState.update(
            FAVORITE_EMULATOR_KEYS,
            Array.from(favoriteEmulatorKeys).sort((a, b) => a.localeCompare(b)),
        );
        treeDataProvider.setFavoriteEmulatorKeys(favoriteEmulatorKeys);
    };

    context.subscriptions.push(
        outputChannel,
        treeView,
        treeView.onDidChangeVisibility((event) => {
            if (event.visible) {
                logOutput(
                    outputChannel,
                    "Devices view became visible. Refreshing device tree.",
                );
                treeDataProvider.refresh();
            }
        }),
        vscode.commands.registerCommand("emulators.refresh", () => {
            logOutput(outputChannel, "Refreshing device tree.");
            treeDataProvider.refresh();
        }),
        vscode.commands.registerCommand(
            "emulators.addFavorite",
            async (node: EmulatorTreeItem) => updateFavorite(node, true),
        ),
        vscode.commands.registerCommand(
            "emulators.removeFavorite",
            async (node: EmulatorTreeItem) => updateFavorite(node, false),
        ),
    );
    const commands = {
        context,
        emulatorService,
        treeDataProvider,
        outputChannel,
    };
    registerDeviceCommands(commands);
    registerInstallCommands(commands);
}
