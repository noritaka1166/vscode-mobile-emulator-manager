import { rejects } from "node:assert/strict";
import { test } from "node:test";
import { NodeCommandRunner } from "../commandRunner";

const wait = ["-e", "setTimeout(() => {}, 10000)"];
test("command timeout terminates a waiting child", async () => {
    await rejects(
        new NodeCommandRunner().executeFile(process.execPath, wait, {
            timeoutMs: 50,
        }),
        /Command timed out after 50 ms/,
    );
});
test("command cancellation is distinct from timeout", async () => {
    const controller = new AbortController();
    const pending = new NodeCommandRunner().executeFile(
        process.execPath,
        wait,
        { signal: controller.signal },
    );
    controller.abort();
    await rejects(pending, /Operation cancelled/);
});
test("command failures surface stderr", async () => {
    await rejects(
        new NodeCommandRunner().executeFile(process.execPath, [
            "-e",
            "console.error('tool unavailable');process.exitCode=1",
        ]),
        /tool unavailable/,
    );
});
