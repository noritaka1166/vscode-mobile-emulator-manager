import type { Emulator, EmulatorService } from "./emulatorService";

export class EmulatorListCache {
    private current?: Promise<Emulator[]>;

    constructor(
        private readonly service: Pick<EmulatorService, "getEmulators">,
    ) {}

    get(): Promise<Emulator[]> {
        if (!this.current) {
            const request = this.service.getEmulators();
            this.current = request;
            request.catch(() => {
                // A refresh may already have started a newer request.
                if (this.current === request) {
                    this.clear();
                }
            });
        }
        return this.current;
    }

    clear(): void {
        this.current = undefined;
    }
}
