import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { Emulator, EmulatorList } from "./emulatorService";
import { getIosInstallType, getIosSimulatorAppPath } from "./iosSimulator";
import { APP_INSTALL_TIMEOUT_MS, PlatformService } from "./platformService";

const SIM_RUNTIME_VERSION_PATTERN = /SimRuntime\.(.+?)-(\d+(?:-\d+)+)/;
const SIM_RUNTIME_FALLBACK_PATTERN = /SimRuntime\.(.+)$/;
const IOS_BOOT_COMPLETION_TIMEOUT_MS = 120_000;
interface SimctlDevice {
    name: string;
    state: string;
    udid: string;
}

interface SimctlListDevicesResult {
    devices: Record<string, SimctlDevice[]>;
}

export class IosService extends PlatformService {
    private getConfiguredXcodeDeveloperPath(): string | undefined {
        const configuredPath = this.options
            .settings()
            .xcodeDeveloperPath?.trim();

        return configuredPath ? this.expandHome(configuredPath) : undefined;
    }

    private getXcrunEnvironment(): NodeJS.ProcessEnv | undefined {
        const developerPath = this.getConfiguredXcodeDeveloperPath();
        return developerPath
            ? { ...process.env, DEVELOPER_DIR: developerPath }
            : undefined;
    }

    private async getXcodeDeveloperPath(signal?: AbortSignal): Promise<string> {
        const configuredPath = this.getConfiguredXcodeDeveloperPath();
        if (configuredPath) {
            return configuredPath;
        }

        return (
            await this.options.runner.executeFile(
                "xcode-select",
                ["--print-path"],
                { signal },
            )
        ).trim();
    }

    public async getEmulators(
        warnings: EmulatorList["warnings"],
    ): Promise<Emulator[]> {
        try {
            const output = await this.options.runner.executeFile(
                "xcrun",
                ["simctl", "list", "devices", "available", "--json"],
                { env: this.getXcrunEnvironment() },
            );
            const data = JSON.parse(output) as SimctlListDevicesResult;
            const emulators: Emulator[] = [];

            for (const [runtime, devices] of Object.entries(data.devices)) {
                let osVersion = "Unknown";
                const match = SIM_RUNTIME_VERSION_PATTERN.exec(runtime);
                if (match) {
                    osVersion = `${match[1]} ${match[2].replace(/-/g, ".")}`;
                } else {
                    const matchFallback =
                        SIM_RUNTIME_FALLBACK_PATTERN.exec(runtime);
                    if (matchFallback) {
                        osVersion = matchFallback[1].replace(/-/g, ".");
                    }
                }

                for (const device of devices) {
                    emulators.push({
                        id: device.udid,
                        name: device.name,
                        os: "iOS",
                        osVersion,
                        state:
                            device.state === "Booted" ? "running" : "stopped",
                    });
                }
            }
            return emulators;
        } catch (error) {
            warnings.iOS = this.options.warnings.ios;
            this.logError("Failed to fetch iOS emulators", error);
            return [];
        }
    }

    public async startEmulator(
        emulator: Emulator,
        signal?: AbortSignal,
    ): Promise<void> {
        const developerDirectory = await this.getXcodeDeveloperPath(signal);
        const simulatorAppPath = getIosSimulatorAppPath(developerDirectory);
        await this.options.runner.executeFile(
            "xcrun",
            ["simctl", "boot", emulator.id],
            {
                signal,
                env: this.getXcrunEnvironment(),
            },
        );
        this.log?.(
            `Waiting for iOS Simulator ${emulator.name} to finish booting.`,
        );
        await this.options.runner.executeFile(
            "xcrun",
            ["simctl", "bootstatus", emulator.id, "-b"],
            {
                signal,
                timeoutMs: IOS_BOOT_COMPLETION_TIMEOUT_MS,
                env: this.getXcrunEnvironment(),
            },
        );
        await this.options.runner.executeFile(
            "open",
            ["-a", simulatorAppPath],
            {
                signal,
            },
        );
    }

    public async stopEmulator(
        emulator: Emulator,
        signal?: AbortSignal,
    ): Promise<void> {
        await this.options.runner.executeFile(
            "xcrun",
            ["simctl", "shutdown", emulator.id],
            { signal, env: this.getXcrunEnvironment() },
        );
    }

    public async installApp(
        emulator: Emulator,
        appPath: string,
        signal?: AbortSignal,
    ): Promise<void> {
        const type = getIosInstallType(appPath);
        if (!type) {
            throw new Error(
                "Please select an .app bundle or .ipa file for iOS Simulator.",
            );
        }

        const installBundle = async (bundle: string) => {
            await this.options.runner.executeFile(
                "xcrun",
                ["simctl", "install", emulator.id, bundle],
                {
                    signal,
                    timeoutMs: APP_INSTALL_TIMEOUT_MS,
                    env: this.getXcrunEnvironment(),
                },
            );
        };
        if (type === "app") return installBundle(appPath);

        const tempDir = fs.mkdtempSync(
            path.join(os.tmpdir(), "vscode-emulator-ipa-"),
        );
        try {
            await this.options.runner.executeFile(
                "/usr/bin/unzip",
                ["-q", appPath, "-d", tempDir],
                {
                    signal,
                    timeoutMs: APP_INSTALL_TIMEOUT_MS,
                    env: this.getXcrunEnvironment(),
                },
            );
            const payloadDir = path.join(tempDir, "Payload");
            if (!fs.existsSync(payloadDir)) {
                throw new Error(
                    "The selected .ipa does not contain a Payload directory.",
                );
            }

            const appName = fs
                .readdirSync(payloadDir, { withFileTypes: true })
                .find(
                    (entry) =>
                        entry.isDirectory() &&
                        entry.name.toLowerCase().endsWith(".app"),
                )?.name;
            if (!appName) {
                throw new Error(
                    "The selected .ipa does not contain an app bundle.",
                );
            }

            await installBundle(path.join(payloadDir, appName));
        } finally {
            fs.rmSync(tempDir, { recursive: true, force: true });
        }
    }
}
