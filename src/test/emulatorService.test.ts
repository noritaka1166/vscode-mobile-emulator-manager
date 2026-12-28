import { deepEqual, equal, rejects } from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { type TestContext, test } from "node:test";
import type { CommandOptions } from "../commandRunner";
import { type Emulator, EmulatorService } from "../emulatorService";

const android: Emulator = {
    os: "Android",
    id: "Pixel_8",
    name: "Pixel 8",
    state: "stopped",
};
const ios: Emulator = {
    os: "iOS",
    id: "udid",
    name: "iPhone",
    state: "stopped",
};

function setup(t: TestContext) {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "emulator-service-"));
    t.after(() => fs.rmSync(root, { recursive: true, force: true }));
    const calls: {
        command: string;
        args: string[];
        options?: CommandOptions;
    }[] = [];
    const runner = {
        async spawnDetached(command: string, args: string[]) {
            calls.push({ command, args });
        },
        async executeFile(
            command: string,
            args: string[],
            options?: CommandOptions,
        ): Promise<string> {
            calls.push({ command, args, options });
            if (args[0] === "devices")
                return "emulator-5554\tdevice\nemulator-5556\tdevice\n";
            if (args[args.length - 1] === "name")
                return args[1] === "emulator-5556" ? "Pixel_8\nOK" : "Other";
            if (args[args.length - 1] === "sys.boot_completed") return "1\n";
            return "";
        },
    };
    const service = new EmulatorService({
        runner,
        settings: () => ({ androidSdkPath: root, xcodeDeveloperPath: root }),
        warnings: {
            ios: "ios",
            sdk: "sdk",
            tool: "tool",
            adb: "adb",
            android: "android",
        },
    });
    return { root, service, runner, calls };
}
test("Android cold boot waits for the matching AVD to finish booting", async (t) => {
    const { service, calls } = setup(t);
    await service.startEmulator(android, undefined, { coldBoot: true });
    deepEqual(calls[0].args, ["-avd", "Pixel_8", "-no-snapshot-load"]);
    deepEqual(calls[calls.length - 1].args, [
        "-s",
        "emulator-5556",
        "shell",
        "getprop",
        "sys.boot_completed",
    ]);
});
test("Android install and stop target only the matching serial", async (t) => {
    const { service, calls } = setup(t);
    await service.installApp(android, "my app.apk");
    deepEqual(calls[calls.length - 1].args, [
        "-s",
        "emulator-5556",
        "install",
        "-r",
        "my app.apk",
    ]);
    equal(calls[calls.length - 1].options?.timeoutMs, 120000);
    await service.stopEmulator(android);
    deepEqual(calls[calls.length - 1].args, [
        "-s",
        "emulator-5556",
        "emu",
        "kill",
    ]);
});
test("Android refuses invalid packages and missing serials", async (t) => {
    const { service, calls } = setup(t);
    await rejects(service.installApp(android, "invalid.zip"), /apk/);
    equal(calls.length, 0);
    const missing = { ...android, id: "missing" };
    await rejects(service.stopEmulator(missing), /not running/);
    await rejects(service.installApp(missing, "test.apk"), /not running/);
    equal(
        calls.some(
            (c) => c.args.includes("kill") || c.args.includes("install"),
        ),
        false,
    );
});
test("cancelled Android start never spawns an emulator", async (t) => {
    const { service, calls } = setup(t);
    await rejects(
        service.startEmulator(android, AbortSignal.abort()),
        /cancelled/,
    );
    equal(calls.length, 0);
});
test("Android cancellation interrupts the ADB polling delay", async (t) => {
    const { service, runner } = setup(t);
    const controller = new AbortController();
    runner.executeFile = async () => {
        setImmediate(() => controller.abort());
        return "";
    };
    await rejects(
        service.startEmulator(android, controller.signal),
        /cancelled/,
    );
});
test("Android startup stops at the device detection deadline", async (t) => {
    const { service } = setup(t);
    let now = 0;
    t.mock.method(Date, "now", () => {
        now += 60001;
        return now;
    });
    await rejects(service.startEmulator(android), /Timed out.*ADB/);
});
test("iOS boot waits for bootstatus before opening the configured Simulator", async (t) => {
    const { root, service, calls } = setup(t);
    const app = path.join(root, "Applications", "Simulator.app");
    fs.mkdirSync(app, { recursive: true });
    await service.startEmulator(ios);
    await service.stopEmulator(ios);
    deepEqual(
        calls.map((c) => [c.command, ...c.args]),
        [
            ["xcrun", "simctl", "boot", "udid"],
            ["xcrun", "simctl", "bootstatus", "udid", "-b"],
            ["open", "-a", app],
            ["xcrun", "simctl", "shutdown", "udid"],
        ],
    );
    equal(calls[1].options?.timeoutMs, 120000);
    equal(calls[3].options?.env?.DEVELOPER_DIR, root);
});
test("iOS installs a bundle directly and preserves its contents", async (t) => {
    const { root, service, calls } = setup(t);
    const app = path.join(root, "Test App.app");
    fs.mkdirSync(app);
    const signal = new AbortController().signal;
    await service.installApp(ios, app, signal);
    equal(calls.length, 1);
    deepEqual(calls[0].args, ["simctl", "install", "udid", app]);
    equal(calls[0].options?.signal, signal);
    equal(calls[0].options?.env?.DEVELOPER_DIR, root);
    equal(fs.existsSync(app), true);
});
test("failed IPA installation removes extracted files and preserves the archive", async (t) => {
    const { root, service, runner } = setup(t);
    const ipa = path.join(root, "Test.ipa");
    fs.writeFileSync(ipa, "");
    let temp = "";
    runner.executeFile = async (command, args) => {
        if (command === "/usr/bin/unzip") {
            temp = args[3];
            fs.mkdirSync(path.join(temp, "Payload", "Test.app"), {
                recursive: true,
            });
            return "";
        }
        deepEqual(args, [
            "simctl",
            "install",
            "udid",
            path.join(temp, "Payload", "Test.app"),
        ]);
        throw new Error("install failed");
    };
    await rejects(service.installApp(ios, ipa), /install failed/);
    equal(fs.existsSync(temp), false);
    equal(fs.existsSync(ipa), true);
});

test("Android detects the API from a Windows system image path", async (t) => {
    const { root, service, runner } = setup(t);
    const variable = process.platform === "win32" ? "USERPROFILE" : "HOME";
    const previous = process.env[variable];
    process.env[variable] = root;
    t.after(() => {
        if (previous === undefined) delete process.env[variable];
        else process.env[variable] = previous;
    });
    const avd = path.join(root, ".android", "avd", "Pixel.avd");
    fs.mkdirSync(avd, { recursive: true });
    fs.writeFileSync(
        path.join(avd, "config.ini"),
        String.raw`image.sysdir.1=system-images\android-35\google_apis\x86_64` +
            "\r\n",
    );
    fs.mkdirSync(path.join(root, "emulator"));
    const tool = process.platform === "win32" ? "emulator.exe" : "emulator";
    fs.writeFileSync(path.join(root, "emulator", tool), "");
    runner.executeFile = async (_, args) =>
        args[0] === "-list-avds" ? "Pixel\r\n" : "";
    const [device] = await service.android.getEmulators({});
    equal(device.osVersion, "Android 15 (API 35)");
});

test("iOS distinguishes runtimes with different patch versions", async (t) => {
    const { service, runner } = setup(t);
    runner.executeFile = async () =>
        JSON.stringify({
            devices: {
                "com.apple.CoreSimulator.SimRuntime.iOS-17-0": [
                    { udid: "a", name: "iPhone", state: "Shutdown" },
                ],
                "com.apple.CoreSimulator.SimRuntime.iOS-17-0-1": [
                    { udid: "b", name: "iPhone", state: "Shutdown" },
                ],
            },
        });
    const devices = await service.ios.getEmulators({});
    deepEqual(
        devices.map((device) => device.osVersion),
        ["iOS 17.0", "iOS 17.0.1"],
    );
});

test("IPA installation skips AppleDouble files next to the app bundle", async (t) => {
    const { root, service, runner } = setup(t);
    const ipa = path.join(root, "Test.ipa");
    fs.writeFileSync(ipa, "");
    let installed = "";
    runner.executeFile = async (command, args) => {
        if (command === "/usr/bin/unzip") {
            const payload = path.join(args[3], "Payload");
            fs.mkdirSync(payload);
            fs.writeFileSync(path.join(payload, "._Test.app"), "");
            fs.mkdirSync(path.join(payload, "Test.app"));
        } else {
            installed = path.basename(args[3]);
        }
        return "";
    };
    await service.installApp(ios, ipa);
    equal(installed, "Test.app");
});
