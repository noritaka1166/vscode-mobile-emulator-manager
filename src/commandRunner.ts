import { execFile, spawn } from "node:child_process";

const COMMAND_TIMEOUT_MS = 30_000;
export interface CommandOptions {
    signal?: AbortSignal;
    timeoutMs?: number;
    env?: NodeJS.ProcessEnv;
}

export interface CommandRunner {
    executeFile(
        command: string,
        args: string[],
        options?: CommandOptions,
    ): Promise<string>;
    spawnDetached(command: string, args: string[]): Promise<void>;
}
export class NodeCommandRunner implements CommandRunner {
    constructor(private readonly log?: (message: string) => void) {}
    executeFile(
        command: string,
        args: string[],
        options: CommandOptions = {},
    ): Promise<string> {
        this.log?.(
            `$ ${[command, ...args].map((arg) => this.formatCommandArg(arg)).join(" ")}`,
        );
        return new Promise((resolve, reject) => {
            execFile(
                command,
                args,
                {
                    signal: options.signal,
                    timeout: options.timeoutMs ?? COMMAND_TIMEOUT_MS,
                    env: options.env,
                },
                (error, stdout, stderr) => {
                    if (error) {
                        const commandError = error as NodeJS.ErrnoException & {
                            killed?: boolean;
                        };
                        let message = stderr.trim() || error.message;
                        if (
                            options.signal?.aborted ||
                            commandError.code === "ABORT_ERR"
                        ) {
                            message = "Operation cancelled.";
                        } else if (commandError.killed) {
                            message = `Command timed out after ${options.timeoutMs ?? COMMAND_TIMEOUT_MS} ms.`;
                        }
                        this.log?.(`Command failed: ${message}`);
                        reject(new Error(message));
                    } else {
                        this.logOutput(stdout);
                        resolve(stdout);
                    }
                },
            );
        });
    }

    spawnDetached(command: string, args: string[]): Promise<void> {
        this.log?.(
            `$ ${[command, ...args].map((arg) => this.formatCommandArg(arg)).join(" ")}`,
        );
        return new Promise((resolve, reject) => {
            const child = spawn(command, args, {
                detached: true,
                stdio: "ignore",
            });

            child.once("error", reject);
            child.once("spawn", () => {
                child.unref();
                resolve();
            });
        });
    }

    private formatCommandArg(arg: string): string {
        return /[\s"'\\]/.test(arg) ? JSON.stringify(arg) : arg;
    }

    private logOutput(output: string): void {
        const trimmedOutput = output.trim();
        if (!trimmedOutput) {
            return;
        }

        const maxLength = 4000;
        this.log?.(
            trimmedOutput.length > maxLength
                ? `${trimmedOutput.slice(0, maxLength)}...`
                : trimmedOutput,
        );
    }
}
