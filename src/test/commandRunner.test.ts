import { equal, rejects } from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { setTimeout as delay } from "node:timers/promises";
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

test("both command runners preserve spaces in executable paths and arguments", async (t) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "SDK test "));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const bin = path.join(root, "platform tools");
    fs.symlinkSync(path.dirname(process.execPath), bin, "junction");
    const executable = path.join(bin, path.basename(process.execPath));
    const apk = path.join(root, "My App.apk");
    const runner = new NodeCommandRunner();
    equal(
        await runner.executeFile(executable, [
            "-e",
            "process.stdout.write(process.argv[1])",
            apk,
        ]),
        apk,
    );

    const marker = path.join(root, "launch args");
    await runner.spawnDetached(executable, [
        "-e",
        "const fs = require('node:fs'); fs.writeFileSync(process.argv[1]+'.tmp', process.argv[2]); fs.renameSync(process.argv[1]+'.tmp', process.argv[1])",
        marker,
        apk,
    ]);
    const deadline = Date.now() + 5000;
    while (!fs.existsSync(marker) && Date.now() < deadline) await delay(20);
    equal(fs.readFileSync(marker, "utf8"), apk);
});
