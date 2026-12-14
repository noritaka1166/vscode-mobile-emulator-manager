import { randomBytes } from "node:crypto";
import * as vscode from "vscode";
import {
    ANDROID_GPU_MODES,
    type AndroidLaunchOptions,
    type AndroidLaunchProfile,
    getAndroidLaunchProfiles,
    normalizeAndroidLaunchOptions,
    normalizeAndroidLaunchProfileName,
} from "./androidSdk";

export const ANDROID_LAUNCH_OPTIONS_KEY = "androidLaunchOptions";
export const ANDROID_LAUNCH_PROFILES_KEY = "androidLaunchProfiles";
export async function selectAndroidLaunchOptions(
    context: vscode.ExtensionContext,
    onSaveAsDefault: (options: AndroidLaunchOptions) => void,
): Promise<AndroidLaunchOptions | undefined> {
    const initialOptions = normalizeAndroidLaunchOptions(
        context.globalState.get<unknown>(ANDROID_LAUNCH_OPTIONS_KEY),
    );
    let profiles = getAndroidLaunchProfiles(
        context.globalState.get<unknown>(ANDROID_LAUNCH_PROFILES_KEY),
    );
    const panel = vscode.window.createWebviewPanel(
        "androidLaunchOptions",
        vscode.l10n.t("Android Launch Options"),
        vscode.ViewColumn.Active,
        { enableScripts: true },
    );

    panel.webview.html = getAndroidLaunchOptionsHtml(
        panel.webview,
        initialOptions,
        profiles,
    );

    return new Promise((resolve) => {
        let completed = false;
        const finish = (options?: AndroidLaunchOptions) => {
            if (completed) {
                return;
            }
            completed = true;
            resolve(options);
            panel.dispose();
        };

        panel.onDidDispose(() => finish());
        panel.webview.onDidReceiveMessage(async (message: unknown) => {
            if (typeof message !== "object" || message === null) {
                return;
            }

            const data = message as {
                type?: unknown;
                options?: unknown;
                saveAsDefault?: unknown;
                profileName?: unknown;
            };
            if (data.type === "cancel") {
                finish();
                return;
            }
            if (data.type !== "start") {
                const profileName = normalizeAndroidLaunchProfileName(
                    data.profileName,
                );
                if (data.type === "saveProfile" && profileName) {
                    const options = normalizeAndroidLaunchOptions(data.options);
                    profiles = [
                        ...profiles.filter(
                            (profile) =>
                                profile.name.toLocaleLowerCase() !==
                                profileName.toLocaleLowerCase(),
                        ),
                        { name: profileName, options },
                    ].sort((left, right) =>
                        left.name.localeCompare(right.name),
                    );
                    await context.globalState.update(
                        ANDROID_LAUNCH_PROFILES_KEY,
                        profiles,
                    );
                    await panel.webview.postMessage({
                        type: "profilesUpdated",
                        profiles,
                        selectedProfileName: profileName,
                    });
                } else if (data.type === "deleteProfile" && profileName) {
                    profiles = profiles.filter(
                        (profile) =>
                            profile.name.toLocaleLowerCase() !==
                            profileName.toLocaleLowerCase(),
                    );
                    await context.globalState.update(
                        ANDROID_LAUNCH_PROFILES_KEY,
                        profiles,
                    );
                    await panel.webview.postMessage({
                        type: "profilesUpdated",
                        profiles,
                    });
                }
                return;
            }

            const options = normalizeAndroidLaunchOptions(data.options);
            if (data.saveAsDefault === true) {
                await context.globalState.update(
                    ANDROID_LAUNCH_OPTIONS_KEY,
                    options,
                );
                onSaveAsDefault(options);
            }
            finish(options);
        });
    });
}

function getAndroidLaunchOptionsHtml(
    webview: vscode.Webview,
    options: AndroidLaunchOptions,
    profiles: AndroidLaunchProfile[],
): string {
    const nonce = randomBytes(16).toString("base64url");
    const labels = {
        title: vscode.l10n.t("Android Launch Options"),
        description: vscode.l10n.t(
            "Choose options for this start. Saved defaults apply to future starts.",
        ),
        coldBoot: vscode.l10n.t("Cold Boot (do not load snapshot)"),
        noBootAnimation: vscode.l10n.t("Disable boot animation"),
        noAudio: vscode.l10n.t("Disable audio"),
        gpuMode: vscode.l10n.t("GPU mode"),
        defaultGpu: vscode.l10n.t("Use AVD default"),
        memory: vscode.l10n.t("Memory (MB)"),
        memoryHint: vscode.l10n.t(
            "Leave empty to use the AVD setting (1536–8192).",
        ),
        additionalArgs: vscode.l10n.t("Additional arguments"),
        argsHint: vscode.l10n.t(
            "Enter one complete argument per line. They are appended after the selected options.",
        ),
        saveAsDefault: vscode.l10n.t("Save as default"),
        start: vscode.l10n.t("Start"),
        cancel: vscode.l10n.t("Cancel"),
        memoryError: vscode.l10n.t(
            "Memory must be an integer from 1536 to 8192.",
        ),
        profile: vscode.l10n.t("Launch profile"),
        savedDefault: vscode.l10n.t("Saved default"),
        profileName: vscode.l10n.t("Profile name"),
        saveProfile: vscode.l10n.t("Save profile"),
        deleteProfile: vscode.l10n.t("Delete profile"),
        profileNameRequired: vscode.l10n.t("Enter a profile name."),
    };
    const serializedOptions = JSON.stringify(options).replace(
        /</g,
        String.raw`\u003c`,
    );
    const serializedLabels = JSON.stringify(labels).replace(
        /</g,
        String.raw`\u003c`,
    );
    const serializedProfiles = JSON.stringify(profiles).replace(
        /</g,
        String.raw`\u003c`,
    );

    return String.raw`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'nonce-${nonce}'; script-src 'nonce-${nonce}';">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <style nonce="${nonce}">
    body { color: var(--vscode-foreground); font-family: var(--vscode-font-family); margin: 20px; max-width: 640px; }
    h1 { font-size: 1.3em; margin: 0 0 8px; }
    p { color: var(--vscode-descriptionForeground); line-height: 1.5; }
    fieldset { border: 1px solid var(--vscode-editorWidget-border); margin: 20px 0; padding: 14px; }
    .field { display: grid; gap: 6px; margin: 14px 0; }
    label { display: flex; align-items: center; gap: 8px; }
    input, select, textarea { background: var(--vscode-input-background); border: 1px solid var(--vscode-input-border); color: var(--vscode-input-foreground); font: inherit; padding: 6px; }
    textarea { min-height: 92px; resize: vertical; }
    small { color: var(--vscode-descriptionForeground); }
    .profileActions { display: flex; gap: 8px; }
    .profileActions input { flex: 1; }
    .actions { display: flex; gap: 8px; justify-content: flex-end; margin-top: 24px; }
    button { background: var(--vscode-button-background); border: 0; color: var(--vscode-button-foreground); cursor: pointer; font: inherit; padding: 7px 14px; }
    button.secondary { background: var(--vscode-button-secondaryBackground); color: var(--vscode-button-secondaryForeground); }
  </style>
</head>
<body>
  <h1 id="title"></h1>
  <p id="description"></p>
  <form id="form">
    <fieldset>
      <label><input id="coldBoot" type="checkbox"> <span id="coldBootLabel"></span></label>
      <label><input id="disableBootAnimation" type="checkbox"> <span id="noBootAnimationLabel"></span></label>
      <label><input id="disableAudio" type="checkbox"> <span id="noAudioLabel"></span></label>
    </fieldset>
    <div class="field">
      <label for="profileSelect" id="profileLabel"></label>
      <select id="profileSelect"></select>
    </div>
    <div class="field">
      <label for="profileName" id="profileNameLabel"></label>
      <div class="profileActions"><input id="profileName" type="text" maxlength="64"><button type="button" id="saveProfile"></button><button class="secondary" type="button" id="deleteProfile"></button></div>
    </div>
    <div class="field">
      <label for="gpuMode" id="gpuModeLabel"></label>
      <select id="gpuMode"></select>
    </div>
    <div class="field">
      <label for="memoryMb" id="memoryLabel"></label>
      <input id="memoryMb" type="number" min="1536" max="8192" step="1" inputmode="numeric">
      <small id="memoryHint"></small>
    </div>
    <div class="field">
      <label for="additionalArgs" id="additionalArgsLabel"></label>
      <textarea id="additionalArgs" spellcheck="false"></textarea>
      <small id="argsHint"></small>
    </div>
    <label><input id="saveAsDefault" type="checkbox"> <span id="saveAsDefaultLabel"></span></label>
    <div class="actions">
      <button class="secondary" type="button" id="cancel"></button>
      <button type="submit" id="start"></button>
    </div>
  </form>
  <script nonce="${nonce}">
    const vscode = acquireVsCodeApi();
    const options = ${serializedOptions};
    const labels = ${serializedLabels};
    let profiles = ${serializedProfiles};
    const setText = (id, text) => document.getElementById(id).textContent = text;
    setText('title', labels.title); setText('description', labels.description);
    setText('coldBootLabel', labels.coldBoot); setText('noBootAnimationLabel', labels.noBootAnimation);
    setText('noAudioLabel', labels.noAudio); setText('gpuModeLabel', labels.gpuMode);
    setText('memoryLabel', labels.memory); setText('memoryHint', labels.memoryHint);
    setText('additionalArgsLabel', labels.additionalArgs); setText('argsHint', labels.argsHint);
    setText('saveAsDefaultLabel', labels.saveAsDefault); setText('cancel', labels.cancel); setText('start', labels.start);
    setText('profileLabel', labels.profile); setText('profileNameLabel', labels.profileName); setText('saveProfile', labels.saveProfile); setText('deleteProfile', labels.deleteProfile);
    const gpuMode = document.getElementById('gpuMode');
    const modes = ${JSON.stringify(ANDROID_GPU_MODES)};
    modes.forEach((mode) => { const option = document.createElement('option'); option.value = mode; option.textContent = mode === 'default' ? labels.defaultGpu : mode; gpuMode.append(option); });
    const applyOptions = (value) => { document.getElementById('coldBoot').checked = value.coldBoot; document.getElementById('disableBootAnimation').checked = value.disableBootAnimation; document.getElementById('disableAudio').checked = value.disableAudio; gpuMode.value = value.gpuMode; document.getElementById('memoryMb').value = value.memoryMb || ''; document.getElementById('additionalArgs').value = value.additionalArgs.join('\n'); };
    const readOptions = () => ({ coldBoot: document.getElementById('coldBoot').checked, disableBootAnimation: document.getElementById('disableBootAnimation').checked, disableAudio: document.getElementById('disableAudio').checked, gpuMode: gpuMode.value, memoryMb: document.getElementById('memoryMb').value === '' ? undefined : Number(document.getElementById('memoryMb').value), additionalArgs: document.getElementById('additionalArgs').value.split('\n').map((value) => value.trim()).filter(Boolean) });
    const profileSelect = document.getElementById('profileSelect');
    const updateProfiles = (selectedProfileName) => { profileSelect.textContent = ''; const defaultOption = document.createElement('option'); defaultOption.value = ''; defaultOption.textContent = labels.savedDefault; profileSelect.append(defaultOption); profiles.forEach((profile) => { const option = document.createElement('option'); option.value = profile.name; option.textContent = profile.name; profileSelect.append(option); }); profileSelect.value = selectedProfileName || ''; document.getElementById('deleteProfile').disabled = !selectedProfileName; };
    updateProfiles(); applyOptions(options);
    profileSelect.addEventListener('change', () => { const profile = profiles.find((item) => item.name === profileSelect.value); document.getElementById('profileName').value = profile ? profile.name : ''; document.getElementById('deleteProfile').disabled = !profile; if (profile) applyOptions(profile.options); });
    document.getElementById('saveProfile').addEventListener('click', () => { const profileName = document.getElementById('profileName').value.trim(); if (!profileName) { document.getElementById('profileName').setCustomValidity(labels.profileNameRequired); document.getElementById('profileName').reportValidity(); return; } document.getElementById('profileName').setCustomValidity(''); vscode.postMessage({ type: 'saveProfile', profileName, options: readOptions() }); });
    document.getElementById('deleteProfile').addEventListener('click', () => { if (profileSelect.value) vscode.postMessage({ type: 'deleteProfile', profileName: profileSelect.value }); });
    window.addEventListener('message', (event) => { const message = event.data; if (message.type === 'profilesUpdated') { profiles = message.profiles; updateProfiles(message.selectedProfileName); if (message.selectedProfileName) document.getElementById('profileName').value = message.selectedProfileName; } });
    document.getElementById('cancel').addEventListener('click', () => vscode.postMessage({ type: 'cancel' }));
    document.getElementById('form').addEventListener('submit', (event) => {
      event.preventDefault();
      const memoryInput = document.getElementById('memoryMb');
      const memoryMb = memoryInput.value === '' ? undefined : Number(memoryInput.value);
      if (memoryMb !== undefined && (!Number.isInteger(memoryMb) || memoryMb < 1536 || memoryMb > 8192)) {
        memoryInput.setCustomValidity(labels.memoryError); memoryInput.reportValidity(); return;
      }
      memoryInput.setCustomValidity('');
      vscode.postMessage({ type: 'start', saveAsDefault: document.getElementById('saveAsDefault').checked, options: readOptions() });
    });
  </script>
</body>
</html>`;
}
