import type { AndroidLaunchOptions } from "./androidSdk";
import { AndroidService } from "./androidService";
import { IosService } from "./iosService";
import type { ServiceOptions } from "./platformService";

export interface Emulator {
    id: string; // uuid for iOS, name for Android
    name: string;
    os: "iOS" | "Android";
    osVersion?: string;
    state: "running" | "stopped";
}

export interface EmulatorList {
    emulators: Emulator[];
    warnings: Partial<Record<Emulator["os"], string>>;
}

export class EmulatorService {
    readonly android: AndroidService;
    readonly ios: IosService;
    constructor(options: ServiceOptions) {
        this.android = new AndroidService(options);
        this.ios = new IosService(options);
    }
    public async getEmulators(): Promise<EmulatorList> {
        const warnings: EmulatorList["warnings"] = {};
        const [iosEmulators, androidEmulators] = await Promise.all([
            process.platform === "darwin"
                ? this.ios.getEmulators(warnings)
                : [],
            this.android.getEmulators(warnings),
        ]);
        return { emulators: [...iosEmulators, ...androidEmulators], warnings };
    }

    public async startEmulator(
        emulator: Emulator,
        signal?: AbortSignal,
        launchOptions: Partial<AndroidLaunchOptions> = {},
    ): Promise<void> {
        return emulator.os === "Android"
            ? this.android.startEmulator(emulator, signal, launchOptions)
            : this.ios.startEmulator(emulator, signal);
    }
    public async stopEmulator(
        emulator: Emulator,
        signal?: AbortSignal,
    ): Promise<void> {
        return this.platform(emulator).stopEmulator(emulator, signal);
    }
    public async installApp(
        emulator: Emulator,
        appPath: string,
        signal?: AbortSignal,
    ): Promise<void> {
        return this.platform(emulator).installApp(emulator, appPath, signal);
    }
    private platform(emulator: Emulator) {
        return emulator.os === "Android" ? this.android : this.ios;
    }
}
