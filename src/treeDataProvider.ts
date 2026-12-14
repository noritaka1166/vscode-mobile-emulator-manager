import * as vscode from "vscode";
import { EmulatorListCache } from "./emulatorListCache";
import type { Emulator, EmulatorService } from "./emulatorService";
import { getFavoriteEmulatorKey } from "./favorites";

type TreeDataChange = EmulatorTreeItem | undefined | null;

export class EmulatorTreeDataProvider
    implements vscode.TreeDataProvider<EmulatorTreeItem>
{
    private readonly _onDidChangeTreeData: vscode.EventEmitter<TreeDataChange> =
        new vscode.EventEmitter<TreeDataChange>();
    readonly onDidChangeTreeData: vscode.Event<TreeDataChange> =
        this._onDidChangeTreeData.event;

    private readonly cache: EmulatorListCache;

    constructor(
        emulatorService: EmulatorService,
        private favoriteEmulatorKeys: ReadonlySet<string> = new Set(),
    ) {
        this.cache = new EmulatorListCache(emulatorService);
    }

    setFavoriteEmulatorKeys(keys: ReadonlySet<string>): void {
        this.favoriteEmulatorKeys = new Set(keys);
        this.refresh();
    }

    refresh(): void {
        this.cache.clear();
        this._onDidChangeTreeData.fire(undefined);
    }

    getTreeItem(element: EmulatorTreeItem): vscode.TreeItem {
        return element;
    }

    async getChildren(element?: EmulatorTreeItem): Promise<EmulatorTreeItem[]> {
        if (!element) {
            const { emulators } = await this.cache.get();
            const favorites = emulators.filter((emulator) =>
                this.favoriteEmulatorKeys.has(getFavoriteEmulatorKey(emulator)),
            );
            const roots: EmulatorTreeItem[] = [];
            if (favorites.length > 0) {
                roots.push(
                    new EmulatorTreeItem(
                        vscode.l10n.t("Favorites"),
                        vscode.TreeItemCollapsibleState.Expanded,
                        "favorites",
                    ),
                );
            }

            roots.push(
                new EmulatorTreeItem(
                    "iOS",
                    vscode.TreeItemCollapsibleState.Expanded,
                    "platform",
                    undefined,
                    "iOS",
                ),
                new EmulatorTreeItem(
                    "Android",
                    vscode.TreeItemCollapsibleState.Expanded,
                    "platform",
                    undefined,
                    "Android",
                ),
            );
            return roots;
        } else if (element.type === "favorites") {
            const { emulators } = await this.cache.get();
            return emulators
                .filter((emulator) =>
                    this.favoriteEmulatorKeys.has(
                        getFavoriteEmulatorKey(emulator),
                    ),
                )
                .sort(
                    (left, right) =>
                        left.os.localeCompare(right.os) ||
                        left.name.localeCompare(right.name),
                )
                .map(
                    (emulator) =>
                        new EmulatorTreeItem(
                            emulator.name,
                            vscode.TreeItemCollapsibleState.None,
                            "emulator",
                            emulator,
                            emulator.os,
                            true,
                        ),
                );
        } else if (element.type === "platform") {
            if (!element.os) return [];
            const { emulators, warnings } = await this.cache.get();
            const warning = warnings[element.os];
            const platformEmulators = emulators.filter(
                (e) => e.os === element.os,
            );

            const versions = new Set(
                platformEmulators.map(
                    (emulator) => emulator.osVersion || "Unknown",
                ),
            );

            const groups = Array.from(versions)
                .sort((a, b) => b.localeCompare(a)) // Sort versions descending
                .map(
                    (v) =>
                        new EmulatorTreeItem(
                            v,
                            vscode.TreeItemCollapsibleState.Collapsed,
                            "osVersion",
                            undefined,
                            element.os,
                        ),
                );
            if (warning) {
                return [
                    new EmulatorTreeItem(
                        warning,
                        vscode.TreeItemCollapsibleState.Expanded,
                        "warning",
                        undefined,
                        element.os,
                    ),
                    ...groups,
                ];
            }
            if (
                !groups.length &&
                (element.os === "Android" || process.platform === "darwin")
            ) {
                return [
                    new EmulatorTreeItem(
                        vscode.l10n.t("No devices configured."),
                        vscode.TreeItemCollapsibleState.None,
                        "empty",
                    ),
                ];
            }
            return groups;
        } else if (element.type === "warning") {
            const setting =
                element.os === "Android"
                    ? "androidSdkPath"
                    : "xcodeDeveloperPath";
            const settings = new EmulatorTreeItem(
                vscode.l10n.t("Open Settings"),
                vscode.TreeItemCollapsibleState.None,
                "settings",
            );
            settings.command = {
                command: "workbench.action.openSettings",
                title: settings.label,
                arguments: [`@id:mobileEmulatorManager.${setting}`],
            };
            const retry = new EmulatorTreeItem(
                vscode.l10n.t("Retry"),
                vscode.TreeItemCollapsibleState.None,
                "retry",
            );
            retry.command = {
                command: "emulators.refresh",
                title: retry.label,
            };
            return [settings, retry];
        } else if (element.type === "osVersion") {
            // Emulator nodes
            const { emulators } = await this.cache.get();
            return emulators
                .filter(
                    (e) =>
                        e.os === element.os &&
                        (e.osVersion || "Unknown") === element.label,
                )
                .map(
                    (e) =>
                        new EmulatorTreeItem(
                            e.name,
                            vscode.TreeItemCollapsibleState.None,
                            "emulator",
                            e,
                            element.os,
                            this.favoriteEmulatorKeys.has(
                                getFavoriteEmulatorKey(e),
                            ),
                        ),
                );
        }
        return [];
    }
}

export class EmulatorTreeItem extends vscode.TreeItem {
    constructor(
        public readonly label: string,
        public readonly collapsibleState: vscode.TreeItemCollapsibleState,
        public readonly type:
            | "warning"
            | "settings"
            | "retry"
            | "empty"
            | "favorites"
            | "platform"
            | "osVersion"
            | "emulator",
        public readonly emulator?: Emulator,
        public readonly os?: "iOS" | "Android",
        favorite = false,
    ) {
        super(label, collapsibleState);

        if (type === "emulator" && emulator) {
            this.contextValue = `emulator-${emulator.os.toLowerCase()}-${favorite ? "favorite" : "regular"}-${emulator.state}`;

            let desc = emulator.osVersion
                ? `${emulator.osVersion} (${emulator.state})`
                : emulator.state;
            if (emulator.os === "iOS") {
                desc += ` [${emulator.id}]`;
            }
            this.description = favorite ? `★ ${desc}` : desc;

            this.iconPath = this.getEmulatorIcon(emulator);
        } else if (type === "osVersion") {
            this.iconPath = new vscode.ThemeIcon("versions");
            this.contextValue = "osVersion";
        } else if (type === "favorites") {
            this.iconPath = new vscode.ThemeIcon("star-full");
            this.contextValue = "favorites";
        } else if (
            type === "warning" ||
            type === "settings" ||
            type === "retry" ||
            type === "empty"
        ) {
            const icons = {
                warning: "warning",
                settings: "gear",
                retry: "refresh",
                empty: "info",
            };
            this.iconPath = new vscode.ThemeIcon(icons[type]);
            this.contextValue = type;
        } else {
            this.iconPath = new vscode.ThemeIcon("folder");
            this.contextValue = "platform";
        }
    }

    private getEmulatorIcon(emulator: Emulator): vscode.ThemeIcon {
        if (emulator.state === "running") {
            return new vscode.ThemeIcon(
                "circle-filled",
                new vscode.ThemeColor("testing.iconPassed"),
            );
        }

        return new vscode.ThemeIcon(
            "circle-large-outline",
            new vscode.ThemeColor("disabledForeground"),
        );
    }
}
