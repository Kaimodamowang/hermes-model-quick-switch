## 這是一個快速切換Hermes對話中所選模型的小插件

[English](#hermes-model-quick-switch)

| 中文 - 主選單 | English - Setting Tray Visibility |
| :---: | :---: |
| ![繁體中文的模型切換面板](理想狀態運行截圖/1.jpg) | ![Model switcher in English](理想狀態運行截圖/2.jpg) |

### 爲什麼會有這個插件？

當我在 Hermes Desktop 的對話中更換模型以後，對話區的模型選字始終保持舊名字，並且此時若真的發送消息，也只會送去舊模型，我只好不斷重開對話視窗，或者切到別的對話再切回來。等到刷出新的模型狀態顯示，可能已經過去10多秒鐘。主要是我不知道下一句會交給哪個模型，用錯模型導致費用上漲，很煩的>< .

在 GitHub 到處尋找，發現[也有人遇到一樣的問題][1]。查看 Hermes Desktop 的 canary 已經收進[讓模型名稱跟著更新的修正][2]，但我正在使用的穩定版 `v0.23.5` 還沒有此項修正。我不想使用 canary 版，也沒有找到能快速解決這件小麻煩的插件。

一開始我以為，要做成插件就得想辦法接管原本的模型選單。後來我想到：既然我可以在對話裡打 `/model`來切換模型，為什麼不能直接讓插件送這條指令？在我用的版本裡，[內建選單呼叫 `config.set`][3]，[手打 `/model` 則走 `slash.exec`][4]。插件可以透過 Desktop SDK 送這條指令，不用動原本的選單。兩個入口在共用閘道上仍可交給[同一套模型切換邏輯][5]。

於是我在狀態列上加上一個小入口。點一下選模型，插件就把模型和供應商交給 `/model`，再向 Hermes 確認切換結果。這樣我可以不換版本，也不用反覆切對話才知道模型有沒有改變，這叫高效qwq。

### 使用小撇步

Hermes Desktop 的模型快速切換插件。如果原本的模型選單還顯示舊模型，點狀態列的晶片圖示，查看**面板上方的「目前」**狀態提示。插件會向 Hermes 確認模型與供應商，再回報切換成功。

可搜尋模型或供應商、切換 **「全部模型／已啟用模型」**、釘選常用模型，或按模型名稱、供應商排序。釘選項目固定在最上方。語言按鈕可切換插件本身的中文/英文。

對於支援推理的模型，可單獨設定思考強度。已在 Hermes 設置思考強度的模型會讀取默認思考強度，未設定思考強度的模型列尾留白。

更改思考強度預設不會立刻影響目前的對話。再點一下模型才會套用。 **「沿用 Hermes」** 可以移除插件裡的個別設定，改用 Hermes 原本的預設。

### 安裝

#### 方法1(推薦):

直接複製本項目的 github 地址，貼给 Hermes 並說：「幫我裝這個插件」

#### 方法2:

把 [`model-quick-switch`](model-quick-switch/) 資料夾放進 Hermes Desktop 的 `desktop-plugins` 資料夾（通常是 `~/.hermes/desktop-plugins/`）。安裝後應為 `~/.hermes/desktop-plugins/model-quick-switch/plugin.js`，不需要建置。

### 隱私與資料

- **留在本機：** 搜尋、篩選和排序都在 Hermes Desktop 內處理。釘選的模型與供應商識別碼、個別思考強度、排序順序和語言偏好，儲存在 Desktop 的本機儲存空間。
- **送到你連線的 Hermes 閘道：** 插件使用 Desktop 現有的連線取得模型清單和目前設定，並以對話的工作階段識別碼查詢或套用設定。如果 Desktop 連的是遠端閘道，這些請求就會送到目標閘道。
- **無另接服務：** [插件程式碼](model-quick-switch/plugin.js) 沒有獨立伺服器，也不蒐集使用紀錄。它不讀取對話內容或 API 金鑰，不直接呼叫模型供應商。Hermes 本身仍可能照常聯絡你設定的供應商，查詢可用模型或處理對話。

# Hermes Model Quick Switch

A little plugin for quickly switching models in a Hermes Desktop chat.

## Why did I make this?

After I switched models in Hermes Desktop, the picker in the chat kept showing the old name. If I sent a message while it was stuck, it would still go to the old model. I kept reopening the chat or switching to another one and back. Sometimes it took more than ten seconds for the name to update. The annoying part was not knowing which model would get my next message. Picking the wrong one could cost me more ><

I looked around on GitHub and found [someone else with the same problem][1]. Hermes Desktop canary already had [a fix for the stale model name][2], but the stable version I was using, `v0.23.5`, didn’t. I didn’t want to switch to canary, and I couldn’t find a plugin that would fix this for me.

At first I thought the plugin would have to take over the built-in picker. Then I realized: if I can type `/model` in the chat to switch models, why can’t the plugin send that command for me? In the version I was using, the [built-in picker calls `config.set`][3], while [typing `/model` goes through `slash.exec`][4]. The plugin can send the command through the Desktop SDK without touching the built-in picker. On the shared gateway, both can still reach [the same model-switching logic][5].

So I added a little button to the status bar. Pick a model and the plugin passes the model and provider to `/model`, then checks with Hermes to see whether the switch went through. I get to stay on stable and stop hopping between chats just to see if the model changed. Much quicker qwq

## Tips

If the built-in picker still shows the old model, click the chip icon in the status bar and check **Current** at the top of the panel. The plugin checks the model and provider with Hermes before reporting a successful switch.

Search by model or provider, switch between **All models** and **Enabled models**, pin your favorites, or sort by model name or provider. Pinned models stay at the top. The language button switches the plugin between Traditional Chinese and English without changing the app language.

You can set a separate reasoning effort for each model that supports it. If you’ve already set a level for a model in Hermes, the plugin uses it by default. If no level is set, the end of the row stays blank.

Changing a preset doesn’t take effect in the current chat right away. Click the model again to apply it. Choose **Follow Hermes** to clear the plugin’s override and use the Hermes preset or default again.

## Install

### Method 1 (recommended)

Copy this repository’s GitHub URL, paste it into Hermes, and say: “Install this plugin for me.”

### Method 2

Copy the [`model-quick-switch`](model-quick-switch/) folder into the Hermes Desktop `desktop-plugins` folder (usually `~/.hermes/desktop-plugins/`). The installed file should be at `~/.hermes/desktop-plugins/model-quick-switch/plugin.js`. No build step is needed.

## Privacy and data

- **Stored on this device:** Search, filtering, and sorting run in Hermes Desktop. The plugin saves your pinned model and provider IDs, reasoning overrides, sort order, and language preference in Desktop's local storage.
- **Sent to your Hermes gateway:** The plugin reads the model list and current settings over Desktop's existing gateway connection. It uses the chat's session ID to read or apply settings. If you connect Desktop to a remote gateway, those requests go there.
- **No extra services:** The [plugin code](model-quick-switch/plugin.js) has no separate server or usage tracking. It doesn't read chat messages or API keys, or call model providers directly. Hermes can still contact your configured providers as usual to discover models or handle chats.

## Credits

Kaimo & Guanzi

Language icon: [Bootstrap Icons Translate](https://github.com/twbs/icons/blob/v1.13.1/icons/translate.svg), under the [MIT license](https://github.com/twbs/icons/blob/v1.13.1/LICENSE). The icon’s license notice is included in `plugin.js`.

## Sources

[1]: https://github.com/NousResearch/hermes-agent/issues/150011
[2]: https://github.com/NousResearch/hermes-agent/pull/161014
[3]: https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/apps/desktop/src/app/session/hooks/use-model-controls.ts#L377-L383
[4]: https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/apps/desktop/src/app/session/hooks/use-prompt-actions/slash.ts#L522-L524
[5]: https://github.com/NousResearch/hermes-agent/blob/a428f5344f777ccafe389c79d5b09384abef1437/apps/desktop/src/api/canonical-protocol.ts#L470-L487
