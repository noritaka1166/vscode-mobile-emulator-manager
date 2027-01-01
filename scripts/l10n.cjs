const fs = require("node:fs");
const path = require("node:path");
const { parse } = require("@babel/parser");

const errors = [];
const generate = process.argv.includes("--generate");

function readJson(file) {
    try {
        const value = JSON.parse(fs.readFileSync(file, "utf8"));
        if (!value || typeof value !== "object" || Array.isArray(value))
            throw new Error("JSON オブジェクトが必要です");
        return value;
    } catch (error) {
        errors.push(`${file}: ${error.message}`);
        return {};
    }
}

function sourceFiles(dir) {
    return fs
        .readdirSync(dir, { withFileTypes: true })
        .sort((a, b) => a.name.localeCompare(b.name))
        .flatMap((entry) => {
            const file = path.join(dir, entry.name);
            return entry.isDirectory()
                ? sourceFiles(file)
                : entry.isFile() && /\.tsx?$/.test(entry.name)
                  ? [file]
                  : [];
        });
}

function runtimeKeys() {
    const keys = new Set();
    for (const file of sourceFiles("src")) {
        let ast;
        try {
            ast = parse(fs.readFileSync(file, "utf8"), {
                sourceType: "module",
                plugins: [
                    "typescript",
                    ...(file.endsWith(".tsx") ? ["jsx"] : []),
                ],
            });
        } catch (error) {
            errors.push(`${file}: 構文を解析できません: ${error.message}`);
            continue;
        }
        const visit = (node) => {
            if (!node || typeof node !== "object") return;
            if (node.type === "CallExpression") {
                const callee = node.callee;
                const l10n = callee?.object;
                if (
                    callee?.type === "MemberExpression" &&
                    !callee.computed &&
                    callee.property.name === "t" &&
                    l10n?.type === "MemberExpression" &&
                    !l10n.computed &&
                    l10n.property.name === "l10n" &&
                    l10n.object.type === "Identifier" &&
                    l10n.object.name === "vscode"
                ) {
                    const message = node.arguments[0];
                    if (message?.type === "StringLiteral")
                        keys.add(message.value);
                    else if (
                        message?.type === "TemplateLiteral" &&
                        message.expressions.length === 0
                    )
                        keys.add(message.quasis[0].value.cooked);
                    else
                        errors.push(
                            `${file}:${node.loc.start.line}: 翻訳文字列はリテラルで指定してください`,
                        );
                }
            }
            for (const value of Object.values(node)) {
                if (Array.isArray(value)) value.forEach(visit);
                else if (
                    value &&
                    typeof value === "object" &&
                    typeof value.type === "string"
                )
                    visit(value);
            }
        };
        visit(ast.program);
    }
    return keys;
}

function manifestKeys(value, keys = new Set()) {
    if (typeof value === "string" && /^%[^%]+%$/.test(value))
        keys.add(value.slice(1, -1));
    else if (value && typeof value === "object")
        for (const child of Object.values(value)) manifestKeys(child, keys);
    return keys;
}

function placeholders(value) {
    return (value.match(/\$?\{[\w.-]+\}/g) || []).sort().join(" ");
}

function check(file, data, required, original) {
    for (const key of required)
        if (!Object.hasOwn(data, key))
            errors.push(`${file}: キーがありません: ${key}`);
    for (const [key, value] of Object.entries(data)) {
        if (!required.has(key)) errors.push(`${file}: 不要なキー: ${key}`);
        if (typeof value !== "string" || !value.trim())
            errors.push(`${file}: 翻訳が空です: ${key}`);
        else if (
            typeof original(key) === "string" &&
            placeholders(value) !== placeholders(original(key))
        )
            errors.push(`${file}: 置換引数が一致しません: ${key}`);
    }
}

const keys = runtimeKeys();
const baseFile = "l10n/bundle.l10n.json";
let base = generate && !fs.existsSync(baseFile) ? {} : readJson(baseFile);
if (generate && errors.length === 0) {
    const updated = Object.create(null);
    for (const key of Object.keys(base)) if (keys.has(key)) updated[key] = key;
    for (const key of keys)
        if (!Object.hasOwn(updated, key)) updated[key] = key;
    base = updated;
    fs.writeFileSync(baseFile, `${JSON.stringify(base, null, 2)}\n`);
}
check(baseFile, base, keys, (key) => key);
check(
    "l10n/bundle.l10n.ja.json",
    readJson("l10n/bundle.l10n.ja.json"),
    keys,
    (key) => key,
);
const manifest = readJson("package.json");
const manifestReferences = manifestKeys(manifest);
const manifestBase = readJson("package.nls.json");
check("package.nls.json", manifestBase, manifestReferences, () => undefined);
check(
    "package.nls.ja.json",
    readJson("package.nls.ja.json"),
    manifestReferences,
    (key) => manifestBase[key],
);
if (errors.length) {
    console.error(errors.join("\n"));
    process.exitCode = 1;
} else console.log("ローカライズの検証に成功しました。");
