import * as os from "node:os";
import * as path from "node:path";
import type { CommandRunner } from "./commandRunner";
export interface ServiceOptions {
    runner: CommandRunner;
    settings: () => {
        androidSdkPath?: string;
        xcodeDeveloperPath?: string;
        androidEmulatorArgs?: unknown;
    };
    warnings: Record<"ios" | "sdk" | "tool" | "adb" | "android", string>;
    log?: (message: string) => void;
}
export abstract class PlatformService {
    constructor(protected readonly options: ServiceOptions) {}
    protected get log() {
        return this.options.log;
    }
    protected expandHome(filePath: string): string {
        if (filePath === "~") {
            return os.homedir();
        }

        if (filePath.startsWith("~/") || filePath.startsWith("~\\")) {
            return path.join(os.homedir(), filePath.slice(2));
        }

        return filePath;
    }

    protected logError(message: string, error: unknown): void {
        this.log?.(`${message}: ${this.getErrorMessage(error)}`);
    }

    protected getErrorMessage(error: unknown): string {
        return error instanceof Error ? error.message : String(error);
    }
}
export const APP_INSTALL_TIMEOUT_MS = 120_000;
