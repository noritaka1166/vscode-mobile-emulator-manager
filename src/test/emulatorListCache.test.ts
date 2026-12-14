import { equal, rejects } from "node:assert/strict";
import { test } from "node:test";
import { EmulatorListCache } from "../emulatorListCache";

test("tree requests share an in-flight and completed list until refresh", async () => {
    let calls = 0;
    const cache = new EmulatorListCache({
        async getEmulators() {
            calls++;
            return { emulators: [], warnings: {} };
        },
    });
    const first = cache.get();
    equal(cache.get(), first);
    await first;
    equal(cache.get(), first);
    equal(calls, 1);
    cache.clear();
    await cache.get();
    equal(calls, 2);
});

test("a rejected list can be retried", async () => {
    let calls = 0;
    const cache = new EmulatorListCache({
        async getEmulators() {
            if (++calls === 1) throw new Error("failed");
            return { emulators: [], warnings: {} };
        },
    });
    await rejects(cache.get(), /failed/);
    await cache.get();
    equal(calls, 2);
});

test("a stale rejection cannot invalidate the refreshed list", async () => {
    let fail!: (error: Error) => void;
    let calls = 0;
    const cache = new EmulatorListCache({
        getEmulators() {
            if (++calls > 1)
                return Promise.resolve({ emulators: [], warnings: {} });
            return new Promise((_, reject) => {
                fail = reject;
            });
        },
    });
    const first = cache.get();
    cache.clear();
    const refreshed = cache.get();
    fail(new Error("stale"));
    await rejects(first, /stale/);
    equal(cache.get(), refreshed);
});

test("retry replaces a platform warning with a successful empty list", async () => {
    let missing = true;
    const cache = new EmulatorListCache({
        async getEmulators() {
            return {
                emulators: [],
                warnings: missing ? { Android: "SDK missing" } : {},
            };
        },
    });
    equal((await cache.get()).warnings.Android, "SDK missing");
    missing = false;
    cache.clear();
    equal((await cache.get()).warnings.Android, undefined);
});
