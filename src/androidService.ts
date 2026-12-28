import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
    type AndroidLaunchOptions,
    DEFAULT_ANDROID_LAUNCH_OPTIONS,
    getAndroidEmulatorStartArgs,
    getAndroidToolPath,
    getDefaultAndroidSdkPaths,
    mergeAndroidLaunchOptions,
    normalizeAndroidLaunchOptions,
} from "./androidSdk";
import type { Emulator, EmulatorList } from "./emulatorService";
import { APP_INSTALL_TIMEOUT_MS, PlatformService } from "./platformService";

const ANDROID_OS_VERSION_BY_API: Record<string, string> = {
    "37": "Android 17",
    "36": "Android 16",
    "35": "Android 15",
    "34": "Android 14",
    "33": "Android 13",
    "32": "Android 12L",
    "31": "Android 12",
    "30": "Android 11",
    "29": "Android 10",
    "28": "Android 9",
    "27": "Android 8.1",
    "26": "Android 8.0",
    "25": "Android 7.1",
    "24": "Android 7.0",
    "23": "Android 6.0",
    "22": "Android 5.1",
    "21": "Android 5.0",
};

const ANDROID_DEVICE_DETECTION_TIMEOUT_MS = 60_000;
const ANDROID_BOOT_COMPLETION_TIMEOUT_MS = 120_000;
const STARTUP_POLL_INTERVAL_MS = 2_000;
interface RunningAndroidDevice {
    avdName: string;
    serial: string;
}

export class AndroidService extends PlatformService {
    private defaultAndroidLaunchOptions: AndroidLaunchOptions =
        DEFAULT_ANDROID_LAUNCH_OPTIONS;

    public setDefaultAndroidLaunchOptions(value: unknown): void {
        this.defaultAndroidLaunchOptions = normalizeAndroidLaunchOptions(value);
    }

    private getAdbCommand(): string {
        const configuredOrEnvSdkPath =
            this.getConfiguredOrEnvironmentAndroidSdkPath();
        if (configuredOrEnvSdkPath) {
            return getAndroidToolPath(
                configuredOrEnvSdkPath,
                "platform-tools",
                "adb",
                process.platform,
            );
        }

        const defaultAdbCommand = getAndroidToolPath(
            this.getAndroidSdkPath(),
            "platform-tools",
            "adb",
            process.platform,
        );
        return fs.existsSync(defaultAdbCommand) ? defaultAdbCommand : "adb";
    }

    private getAndroidSdkPath(): string {
        const configuredOrEnvSdkPath =
            this.getConfiguredOrEnvironmentAndroidSdkPath();
        if (configuredOrEnvSdkPath) {
            return configuredOrEnvSdkPath;
        }

        const defaultSdkPaths = getDefaultAndroidSdkPaths(
            process.platform,
            os.homedir(),
            process.env.LOCALAPPDATA,
        );
        return (
            defaultSdkPaths.find((sdkPath) => fs.existsSync(sdkPath)) ||
            defaultSdkPaths[0]
        );
    }

    private getConfiguredAndroidSdkPath(): string | undefined {
        const configuredPath = this.options.settings().androidSdkPath?.trim();

        return configuredPath ? this.expandHome(configuredPath) : undefined;
    }

    private getConfiguredOrEnvironmentAndroidSdkPath(): string | undefined {
        const configuredSdkPath = this.getConfiguredAndroidSdkPath();
        if (configuredSdkPath) {
            return configuredSdkPath;
        }

        const androidSdkRoot = process.env.ANDROID_SDK_ROOT?.trim();
        if (androidSdkRoot) {
            return this.expandHome(androidSdkRoot);
        }

        const androidHome = process.env.ANDROID_HOME?.trim();
        return androidHome ? this.expandHome(androidHome) : undefined;
    }

    private getConfiguredAndroidEmulatorArgs(): string[] {
        const configuredArgs = this.options.settings().androidEmulatorArgs;

        return Array.isArray(configuredArgs)
            ? configuredArgs
                  .filter((arg): arg is string => typeof arg === "string")
                  .map((arg) => arg.trim())
                  .filter((arg) => arg.length > 0 && arg !== "-avd")
            : [];
    }

    private getAndroidOsVersion(apiLevel: string): string {
        const version = ANDROID_OS_VERSION_BY_API[apiLevel];
        return version ? `${version} (API ${apiLevel})` : `API ${apiLevel}`;
    }

    private getAndroidAvdConfigContent(avdName: string): string | undefined {
        const avdRoot = path.join(os.homedir(), ".android", "avd");
        const metadataPath = path.join(avdRoot, `${avdName}.ini`);
        let metadata: string | undefined;

        if (fs.existsSync(metadataPath)) {
            metadata = fs.readFileSync(metadataPath, "utf-8");
            const absoluteAvdPath = this.getIniValue(metadata, "path");
            const relativeAvdPath = this.getIniValue(metadata, "path.rel");
            const avdPath = absoluteAvdPath || relativeAvdPath;
            if (avdPath) {
                const resolvedAvdPath = path.isAbsolute(avdPath)
                    ? avdPath
                    : path.join(os.homedir(), ".android", avdPath);
                const configPath = path.join(resolvedAvdPath, "config.ini");
                if (fs.existsSync(configPath)) {
                    return `${metadata}\n${fs.readFileSync(configPath, "utf-8")}`;
                }
            }
        }

        const directConfigPath = path.join(
            avdRoot,
            `${avdName}.avd`,
            "config.ini",
        );
        if (fs.existsSync(directConfigPath)) {
            return fs.readFileSync(directConfigPath, "utf-8");
        }

        return metadata;
    }

    private getIniValue(content: string, key: string): string | undefined {
        const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, String.raw`\$&`);
        const match = new RegExp(
            String.raw`^${escapedKey}\s*=\s*(.+)$`,
            "m",
        ).exec(content);
        return match?.[1].trim();
    }

    private getAndroidOsVersionFromConfig(content: string): string {
        const candidates = [
            this.getIniValue(content, "target"),
            this.getIniValue(content, "image.sysdir.1"),
        ].filter((value): value is string => !!value);

        for (const candidate of candidates) {
            const apiMatch = /(?:android-|:)(\d+)(?:[/\\:\s]|$)/.exec(
                candidate,
            );
            if (apiMatch) {
                return this.getAndroidOsVersion(apiMatch[1]);
            }
        }

        return "Unknown";
    }

    public async getEmulators(
        warnings: EmulatorList["warnings"],
    ): Promise<Emulator[]> {
        try {
            const androidHome = this.getAndroidSdkPath();
            const emulatorCommand = getAndroidToolPath(
                androidHome,
                "emulator",
                "emulator",
                process.platform,
            );

            if (!fs.existsSync(androidHome)) {
                warnings.Android = this.options.warnings.sdk;
                this.log?.(`Android SDK not found: ${androidHome}`);
                return [];
            }
            if (!fs.existsSync(emulatorCommand)) {
                warnings.Android = this.options.warnings.tool;
                this.log?.(
                    `Android Emulator tool not found: ${emulatorCommand}`,
                );
                return [];
            }
            const output = await this.options.runner.executeFile(
                emulatorCommand,
                ["-list-avds"],
            );
            const avds = output
                .split("\n")
                .map((l) => l.trim())
                .filter((l) => l.length > 0);

            if (!avds.length) return [];
            const runningEmuNames = new Set<string>();
            try {
                const runningDevices = await this.getRunningAndroidDevices();
                for (const device of runningDevices) {
                    runningEmuNames.add(device.avdName);
                }
            } catch (error) {
                warnings.Android = this.options.warnings.adb;
                this.logError(
                    "Failed to list running Android emulators",
                    error,
                );
            }

            return avds.map((avd) => {
                let osVersion = "Unknown";
                try {
                    const content = this.getAndroidAvdConfigContent(avd);
                    if (content) {
                        osVersion = this.getAndroidOsVersionFromConfig(content);
                    }
                } catch (error) {
                    this.logError(
                        `Failed to read Android AVD configuration for ${avd}`,
                        error,
                    );
                }

                return {
                    id: avd,
                    name: avd.replace(/_/g, " "),
                    os: "Android",
                    osVersion,
                    state: runningEmuNames.has(avd) ? "running" : "stopped",
                };
            });
        } catch (error) {
            warnings.Android = this.options.warnings.android;
            this.logError("Failed to fetch Android emulators", error);
            return [];
        }
    }

    public async startEmulator(
        emulator: Emulator,
        signal?: AbortSignal,
        launchOptions: Partial<AndroidLaunchOptions> = {},
    ): Promise<void> {
        const androidHome = this.getAndroidSdkPath();
        const emulatorCommand = getAndroidToolPath(
            androidHome,
            "emulator",
            "emulator",
            process.platform,
        );
        this.throwIfCancelled(signal);
        const options = mergeAndroidLaunchOptions(
            this.defaultAndroidLaunchOptions,
            launchOptions,
            this.getConfiguredAndroidEmulatorArgs(),
        );
        await this.options.runner.spawnDetached(
            emulatorCommand,
            getAndroidEmulatorStartArgs(emulator.id, options),
        );
        const serial = await this.waitForAndroidDevice(emulator, signal);
        await this.waitForAndroidBootCompletion(emulator, serial, signal);
    }

    private async waitForAndroidDevice(
        emulator: Emulator,
        signal?: AbortSignal,
    ): Promise<string> {
        const deadline = Date.now() + ANDROID_DEVICE_DETECTION_TIMEOUT_MS;

        this.log?.(
            `Waiting for Android Emulator ${emulator.name} to appear in ADB.`,
        );
        const serial = await this.pollForAndroidStartup(
            () => this.getRunningAndroidSerial(emulator.id, signal),
            deadline,
            `Timed out waiting for ${emulator.name} to appear in ADB.`,
            signal,
        );
        this.log?.(
            `Android Emulator ${emulator.name} is available in ADB as ${serial}.`,
        );
        return serial;
    }

    private async waitForAndroidBootCompletion(
        emulator: Emulator,
        serial: string,
        signal?: AbortSignal,
    ): Promise<void> {
        const deadline = Date.now() + ANDROID_BOOT_COMPLETION_TIMEOUT_MS;
        const adbCommand = this.getAdbCommand();

        this.log?.(
            `Waiting for Android Emulator ${emulator.name} to finish booting.`,
        );
        await this.pollForAndroidStartup(
            async () => {
                try {
                    const bootCompleted = await this.options.runner.executeFile(
                        adbCommand,
                        [
                            "-s",
                            serial,
                            "shell",
                            "getprop",
                            "sys.boot_completed",
                        ],
                        { signal },
                    );
                    if (bootCompleted.trim() === "1") {
                        return true;
                    }
                } catch (error) {
                    this.throwIfCancelled(signal);
                    this.logError(
                        `Failed to check Android boot status for ${emulator.name}`,
                        error,
                    );
                }
                return undefined;
            },
            deadline,
            `Timed out waiting for ${emulator.name} to finish booting.`,
            signal,
        );
        this.log?.(`Android Emulator ${emulator.name} finished booting.`);
    }

    private async pollForAndroidStartup<T>(
        check: () => Promise<T | undefined>,
        deadline: number,
        timeoutMessage: string,
        signal?: AbortSignal,
    ): Promise<T> {
        if (Date.now() >= deadline) {
            throw new Error(timeoutMessage);
        }
        this.throwIfCancelled(signal);
        const result = await check();
        if (result !== undefined) {
            return result;
        }

        await this.sleep(STARTUP_POLL_INTERVAL_MS, signal);
        return this.pollForAndroidStartup(
            check,
            deadline,
            timeoutMessage,
            signal,
        );
    }

    private throwIfCancelled(signal?: AbortSignal): void {
        if (signal?.aborted) {
            throw new Error("Operation cancelled.");
        }
    }

    private sleep(durationMs: number, signal?: AbortSignal): Promise<void> {
        return new Promise((resolve, reject) => {
            this.throwIfCancelled(signal);

            const onAbort = () => {
                clearTimeout(timer);
                reject(new Error("Operation cancelled."));
            };
            const timer = setTimeout(() => {
                signal?.removeEventListener("abort", onAbort);
                resolve();
            }, durationMs);

            signal?.addEventListener("abort", onAbort, { once: true });
        });
    }

    public async stopEmulator(
        emulator: Emulator,
        signal?: AbortSignal,
    ): Promise<void> {
        const serial = await this.getRunningAndroidSerial(emulator.id, signal);
        if (!serial) {
            throw new Error(
                `${emulator.name} is not running or its ADB serial could not be found.`,
            );
        }

        await this.options.runner.executeFile(
            this.getAdbCommand(),
            ["-s", serial, "emu", "kill"],
            { signal },
        );
    }

    public async installApp(
        emulator: Emulator,
        apkPath: string,
        signal?: AbortSignal,
    ): Promise<void> {
        if (path.extname(apkPath).toLowerCase() !== ".apk") {
            throw new Error(
                "Please select an .apk file for Android emulators.",
            );
        }

        const serial = await this.getRunningAndroidSerial(emulator.id, signal);
        if (!serial) {
            throw new Error(`${emulator.name} is not running.`);
        }

        await this.options.runner.executeFile(
            this.getAdbCommand(),
            ["-s", serial, "install", "-r", apkPath],
            {
                signal,
                timeoutMs: APP_INSTALL_TIMEOUT_MS,
            },
        );
    }

    public async getRunningAndroidSerial(
        avdName: string,
        signal?: AbortSignal,
    ): Promise<string | undefined> {
        const runningDevices = await this.getRunningAndroidDevices(signal);
        return runningDevices.find((device) => device.avdName === avdName)
            ?.serial;
    }

    private async getRunningAndroidDevices(
        signal?: AbortSignal,
    ): Promise<RunningAndroidDevice[]> {
        const adbCommand = this.getAdbCommand();
        const adbOutput = await this.options.runner.executeFile(
            adbCommand,
            ["devices"],
            {
                signal,
            },
        );
        const serials = adbOutput
            .split("\n")
            .map((line) => this.getAdbDeviceSerial(line))
            .filter((serial): serial is string => serial !== undefined);
        const devices = await Promise.all(
            serials.map(async (serial) => {
                const avdName = await this.getAndroidAvdName(
                    adbCommand,
                    serial,
                    signal,
                );
                return avdName ? { avdName, serial } : undefined;
            }),
        );

        return devices.filter(
            (device): device is RunningAndroidDevice => device !== undefined,
        );
    }

    private getAdbDeviceSerial(line: string): string | undefined {
        const [serial, state] = line.split("\t");
        return serial?.startsWith("emulator-") && state?.trim() === "device"
            ? serial
            : undefined;
    }

    private async getAndroidAvdName(
        adbCommand: string,
        serial: string,
        signal?: AbortSignal,
    ): Promise<string | undefined> {
        try {
            const avdNameOut = await this.options.runner.executeFile(
                adbCommand,
                ["-s", serial, "emu", "avd", "name"],
                { signal },
            );
            return avdNameOut.split("\n")[0]?.trim() || undefined;
        } catch (error) {
            this.throwIfCancelled(signal);
            this.logError(
                `Failed to query Android AVD name for ${serial}`,
                error,
            );
        }

        return undefined;
    }
}
