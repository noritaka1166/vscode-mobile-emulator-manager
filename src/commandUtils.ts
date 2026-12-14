import * as vscode from "vscode";
import type { Emulator, EmulatorService } from "./emulatorService";
import { logOutput, reportError, showInformationMessage } from "./messages";
import type { EmulatorTreeDataProvider } from "./treeDataProvider";

export interface CommandContext {
    context: vscode.ExtensionContext;
    emulatorService: EmulatorService;
    treeDataProvider: EmulatorTreeDataProvider;
    outputChannel: vscode.OutputChannel;
}
type EmulatorState = Emulator["state"];
export async function withCancellation<T>(
    cancellationToken: vscode.CancellationToken,
    operation: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
    const controller = new AbortController();
    const cancellationDisposable = cancellationToken.onCancellationRequested(
        () => controller.abort(),
    );

    try {
        return await operation(controller.signal);
    } finally {
        cancellationDisposable.dispose();
    }
}

export function formatEmulator(emulator: Emulator): string {
    return `${emulator.name} (${emulator.os}, ${emulator.id})`;
}

export async function selectEmulatorByState(
    emulatorService: EmulatorService,
    state: EmulatorState,
    actionLabel: string,
    outputChannel: vscode.OutputChannel,
    os?: Emulator["os"],
): Promise<Emulator | undefined> {
    logOutput(outputChannel, `Loading devices to ${actionLabel}.`);
    let emulators: Emulator[];
    try {
        emulators = (await emulatorService.getEmulators()).emulators;
    } catch (error: unknown) {
        reportError(
            outputChannel,
            vscode.l10n.t("Failed to load devices"),
            error,
        );
        return undefined;
    }

    const stateLabel = getStateLabel(state);
    const stateEmulators = emulators.filter(
        (emulator) => emulator.state === state,
    );
    if (stateEmulators.length === 0) {
        logOutput(outputChannel, `No ${state} devices are available.`);
        showInformationMessage(
            vscode.l10n.t("No {0} devices are available.", stateLabel),
        );
        return undefined;
    }

    const selectedOs = os
        ? { label: os }
        : await vscode.window.showQuickPick(
              ["Android", "iOS"].map((platform) => ({
                  label: platform as Emulator["os"],
                  description: vscode.l10n.t(
                      "{0} {1}",
                      stateEmulators.filter(
                          (emulator) => emulator.os === platform,
                      ).length,
                      stateLabel,
                  ),
              })),
              {
                  placeHolder: vscode.l10n.t("Select a platform"),
              },
          );

    if (!selectedOs) {
        return undefined;
    }

    const platformEmulators = stateEmulators.filter(
        (emulator) => emulator.os === selectedOs.label,
    );
    if (platformEmulators.length === 0) {
        logOutput(
            outputChannel,
            `No ${state} ${selectedOs.label} devices are available.`,
        );
        showInformationMessage(
            vscode.l10n.t(
                "No {0} {1} devices are available.",
                stateLabel,
                selectedOs.label,
            ),
        );
        return undefined;
    }

    const selected = await vscode.window.showQuickPick(
        platformEmulators.map((emulator) => ({
            label: emulator.name,
            description: emulator.osVersion || emulator.os,
            detail: `${emulator.os} • ${emulator.id}`,
            emulator,
        })),
        {
            matchOnDescription: true,
            matchOnDetail: true,
            placeHolder: vscode.l10n.t(
                "Select a {0} device to {1}",
                selectedOs.label,
                actionLabel,
            ),
        },
    );

    return selected?.emulator;
}

function getStateLabel(state: EmulatorState): string {
    return state === "running"
        ? vscode.l10n.t("running")
        : vscode.l10n.t("stopped");
}
