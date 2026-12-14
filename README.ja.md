# Mobile Emulator Manager: iOS & Android

**VS Code のサイドバーから、端末の起動とアプリのインストールをまとめて実行できます。** Android Emulator または iOS Simulator とビルド済みのアプリを選ぶと、端末の起動完了後にインストールが始まります。

[VS Code Marketplace からインストール](https://marketplace.visualstudio.com/items?itemName=noritaka1166.mobile-emulator-manager) · [English](README.md) · [変更履歴](CHANGELOG.md) · [不具合を報告](https://github.com/noritaka1166/vscode-mobile-emulator-manager/issues)

![VS Code のサイドバーで Pixel 7 の起動ボタンを強調し、Android の起動からホーム画面の表示までを紹介するデモ](assets/android-demo.gif)

端末名の横にある **▶ 起動** を押すと、端末が起動します。デモでは Pixel 7 の起動シーンを3倍速で再生しています。

## ビルドしたアプリを試す

1. アクティビティバーの **エミュレータ** を開き、**Android** または **iOS**、OS バージョンの順に展開します。
2. 停止中の端末にマウスを合わせ、**More Actions... → 起動してアプリをインストール...** を選びます。
3. 次の表を参考にアプリを選びます。起動とインストールの進み具合は通知で確認できます。

| インストール先 | 選択するもの | 例 |
| --- | --- | --- |
| Android Emulator | Android パッケージ（`.apk`） | `app-debug.apk` |
| iOS Simulator | Simulator 向けの `.app`、またはそれを含む `.ipa` | `Runner.app` |

たとえば Flutter で iOS Simulator 向けにビルドした場合は、`build/ios/iphonesimulator/Runner.app` を直接選べます。React Native や Xcode でも Simulator 向けのビルドを使ってください。実機専用のビルドはインストールできません。

**同じ場所に再ビルドしたら**、起動中の端末で **最後のアプリをインストール** を選ぶだけです。最後にインストールに成功したパスを Android と iOS で別々に記憶するので、同じプラットフォームの別の端末でも使えます。

## 初めて使うときの準備

VS Code 1.80 以降で、信頼済みのワークスペースを開いてください。拡張機能はローカルの開発ツールを使って、作成済みの端末を表示します。使うプラットフォームだけ準備すれば始められます。

| 対象 | 開発環境 | 準備するもの |
| --- | --- | --- |
| Android | macOS、Windows、Linux | Android Studio の SDK Manager で Android Emulator と SDK Platform-Tools（`adb`）をインストールし、Device Manager で仮想端末（AVD）を作成します。 |
| iOS | macOS | Xcode と iOS Simulator ランタイムをインストールし、`xcrun simctl list devices available` で端末が表示されることを確認します。 |

ターミナルから拡張機能をインストールする場合は、次のコマンドを実行します。

```sh
code --install-extension noritaka1166.mobile-emulator-manager
```

## サイドバーの操作早見表

端末にマウスを合わせると、使える操作が表示されます。よく使う端末は **Add to Favorites** で一覧の先頭にある **お気に入り** に固定できます。

| 端末の状態 | 操作 | できること |
| --- | --- | --- |
| 停止中 | **起動** | 端末を起動し、使えるようになるまで進捗を表示 |
| 停止中 | **More Actions... → 起動してアプリをインストール...** | 起動前にアプリを選び、起動後に自動でインストール |
| 起動中 | **アプリをインストール...** | 新しいビルドを選択してインストール |
| 起動中 | **最後のアプリをインストール** | 前回と同じパスから再インストール |
| 起動中 | **停止** | 端末をシャットダウン |

端末を右クリックすると、iOS Simulator では **UDID をコピー**、起動中の Android Emulator では **ADB serial をコピー** を選べます。Android のシリアルは `emulator-5554` のような形式です。

**キーボードで操作する場合**は、`Ctrl+Shift+P`（macOS は `Cmd+Shift+P`）でコマンドパレットを開きます。`Mobile Emulator Manager` と入力し、**端末を起動...**、**起動してアプリをインストール...**、**最後のアプリをインストール...** から選びます。

## Android の起動プロファイル

停止中の Android 端末で **More Actions...** を開きます。

- **コールドブート** は保存済みのスナップショットを読み込まずに起動します。起動が途中で止まるときに試してください。
- **起動オプションを指定して起動...** では、起動アニメーション、音声、GPU モード、メモリ、追加引数を調整できます。普段の設定は既定値として、特定のテスト用の設定は名前付きプロファイルとして保存できます。
- **起動プロファイルを選択...** はプロファイルを保存すると表示されます。たとえば画面共有用に音声を無効にした設定を呼び出せます。

## 設定

VS Code の設定で `Mobile Emulator Manager` を検索します。端末が正しく表示されていれば、パスは空欄のままで使えます。

| 設定 | 使い方 |
| --- | --- |
| `mobileEmulatorManager.androidSdkPath` | SDK を自動検出できないときに、Android SDK のルートディレクトリを指定します。 |
| `mobileEmulatorManager.xcodeDeveloperPath` | 使用する Xcode の Developer ディレクトリ（例 `/Applications/Xcode.app/Contents/Developer`）を指定します。アプリのインストールにも適用されます。空欄の場合は `xcode-select --print-path` の選択に従います。 |
| `mobileEmulatorManager.androidEmulatorArgs` | `["-gpu", "software"]` のように、引数を1項目ずつ指定します。 |

Android SDK は、VS Code の設定、`ANDROID_SDK_ROOT`、`ANDROID_HOME`、OS の既定パスの順に探します。既定パスは macOS では `~/Library/Android/sdk`、Windows では `%LOCALAPPDATA%\Android\Sdk`、Linux では `~/Android/Sdk` または `~/Android/sdk` です。

Android の起動時は、画面で選んだ起動オプション、VS Code の設定にある引数、選択したオプションやプロファイルの追加引数の順に適用します。追加引数を明示すると保存済みの既定値を置き換え、省略すると既定値を使います。

## トラブルシューティング

| 症状 | 確認すること |
| --- | --- |
| サイドバーに警告が出る | **設定を開く** で SDK または Xcode のパスを確認し、**再試行** を選びます。`adb` のエラーでは SDK Platform-Tools も確認してください。 |
| 「端末が登録されていません」と表示される | Android Studio または Xcode で端末を作成し、**デバイス** ビューの **更新** を選びます。 |
| VS Code の外で起動した端末が停止中と表示される | **更新** でキャッシュを破棄して一覧を読み込み直します。 |
| インストールに失敗する | ビルドの対象を確認します。保存場所を変えた場合は **アプリをインストール...** で選び直してください。 |
| 操作が終わらない | 進捗通知からキャンセルできます。外部コマンドにはタイムアウトがあります。起動処理が始まった Android Emulator は、キャンセル後もバックグラウンドで起動を続ける場合があります。 |

実行コマンドやエラーの詳細は、**表示 → 出力** で **Mobile Emulator Manager** を選ぶと確認できます。[不具合を報告](https://github.com/noritaka1166/vscode-mobile-emulator-manager/issues)する際は、OS、拡張機能のバージョン、個人情報を除いた関連ログを添えてください。

[セキュリティポリシー](SECURITY.md) · [MIT ライセンス](LICENSE)
