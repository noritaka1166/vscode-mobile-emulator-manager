const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const script = path.resolve(__dirname, "../scripts/l10n.cjs");

function fixture(t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "emulator-l10n-"));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    fs.mkdirSync(path.join(dir, "src"));
    fs.mkdirSync(path.join(dir, "l10n"));
    function write(file, value) {
        fs.writeFileSync(path.join(dir, file), JSON.stringify(value));
    }
    write("package.json", { displayName: "%name%" });
    write("package.nls.json", { name: "Name" });
    write("package.nls.ja.json", { name: "名前" });
    return { dir, write };
}

test("ローカライズの不足、置換引数の不一致、動的な文字列を検出する", (t) => {
    const { dir, write } = fixture(t);
    write("package.nls.ja.json", {});
    write("l10n/bundle.l10n.json", { "Hello {0}": "Hello {0}" });
    write("l10n/bundle.l10n.ja.json", { "Hello {0}": "こんにちは {1}" });
    fs.writeFileSync(
        path.join(dir, "src/a.ts"),
        'vscode.l10n.t("Hello {0}", name);\nvscode.l10n.t("Missing");\nvscode.l10n.t(dynamic);\n',
    );
    const result = spawnSync(process.execPath, [script], {
        cwd: dir,
        encoding: "utf8",
    });
    assert.equal(result.status, 1);
    assert.match(result.stderr, /package.nls.ja.json: キーがありません: name/);
    assert.match(result.stderr, /キーがありません: Missing/);
    assert.match(result.stderr, /置換引数が一致しません: Hello \{0\}/);
    assert.match(result.stderr, /翻訳文字列はリテラルで指定してください/);
});

test("抽出はコメントを無視し、エスケープとテンプレートリテラルを扱う", (t) => {
    const { dir, write } = fixture(t);
    write("l10n/bundle.l10n.json", { Old: "Old" });
    write("l10n/bundle.l10n.ja.json", {
        "It's ready": "準備完了",
        "Hello {0}": "こんにちは {0}",
    });
    fs.writeFileSync(
        path.join(dir, "src/a.ts"),
        '// vscode.l10n.t("Ignored")\nvscode.l10n.t("It\\\'s ready");\nvscode.l10n.t(`Hello {0}`, name);\n',
    );
    const result = spawnSync(process.execPath, [script, "--generate"], {
        cwd: dir,
        encoding: "utf8",
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(
        JSON.parse(
            fs.readFileSync(path.join(dir, "l10n/bundle.l10n.json"), "utf8"),
        ),
        { "It's ready": "It's ready", "Hello {0}": "Hello {0}" },
    );
});

test("英語ファイルを新規生成し、名前付き引数の変更を検出する", (t) => {
    const { dir, write } = fixture(t);
    fs.writeFileSync(
        path.join(dir, "src/a.ts"),
        'vscode.l10n.t("Hi {name}", {name: "A"});',
    );
    write("l10n/bundle.l10n.ja.json", { "Hi {name}": "こんにちは {name}" });
    const options = { cwd: dir, encoding: "utf8" };
    const generated = spawnSync(
        process.execPath,
        [script, "--generate"],
        options,
    );
    assert.equal(generated.status, 0, generated.stderr);
    assert.deepEqual(
        JSON.parse(
            fs.readFileSync(path.join(dir, "l10n/bundle.l10n.json"), "utf8"),
        ),
        { "Hi {name}": "Hi {name}" },
    );
    write("l10n/bundle.l10n.ja.json", { "Hi {name}": "こんにちは {wrong}" });
    const checked = spawnSync(process.execPath, [script], options);
    assert.equal(checked.status, 1);
    assert.match(checked.stderr, /置換引数が一致しません: Hi \{name\}/);
});
