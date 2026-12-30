import { PluginSettingTab, Setting, type App } from "obsidian";
import type MiliTtsPlugin from "./main";
import {
  PITCH_MAX,
  PITCH_MIN,
  SPEED_MAX,
  SPEED_MIN,
  SPEED_STEP,
  VOICES,
  formatPitch,
  formatSpeed,
  isVoiceId,
} from "./constants";

export class MiliTtsSettingTab extends PluginSettingTab {
  private readonly plugin: MiliTtsPlugin;

  constructor(app: App, plugin: MiliTtsPlugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("mili-settings");

    new Setting(containerEl).setName("mili-tts 朗读").setHeading();

    containerEl.createEl("p", {
      cls: "setting-item-description",
      text:
        "使用本地 mili-tts 引擎离线朗读当前笔记，文本和音频都不会离开这台设备。" +
        "引擎主要面向普通话，英文和其他语种效果有限。",
    });

    new Setting(containerEl)
      .setName("默认音色")
      .setDesc("苏晴、林溪为女声，陆川为男声。首次使用某个音色时会加载约 5 MB 的模型。")
      .addDropdown((dropdown) => {
        for (const voice of VOICES) dropdown.addOption(voice.id, `${voice.label}（${voice.gender}）`);
        dropdown.setValue(this.plugin.settings.voice);
        dropdown.onChange(async (value) => {
          if (!isVoiceId(value)) return;
          this.plugin.settings.voice = value;
          await this.plugin.saveSettings();
          this.plugin.applySettingsDefaults();
        });
      });

    new Setting(containerEl)
      .setName("默认语速")
      .setDesc(`当前：${formatSpeed(this.plugin.settings.speed)}（0.6 慢速 – 1.6 快速）`)
      .addSlider((slider) => {
        slider
          .setLimits(SPEED_MIN, SPEED_MAX, SPEED_STEP)
          .setValue(this.plugin.settings.speed)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.speed = Math.round(value * 10) / 10;
            await this.plugin.saveSettings();
            this.plugin.applySettingsDefaults();
          });
      });

    new Setting(containerEl)
      .setName("默认音高")
      .setDesc(`当前：${formatPitch(this.plugin.settings.pitch)}（-6 到 +6 半音）`)
      .addSlider((slider) => {
        slider
          .setLimits(PITCH_MIN, PITCH_MAX, 1)
          .setValue(this.plugin.settings.pitch)
          .setDynamicTooltip()
          .onChange(async (value) => {
            this.plugin.settings.pitch = Math.round(value);
            await this.plugin.saveSettings();
            this.plugin.applySettingsDefaults();
          });
      });

    new Setting(containerEl)
      .setName("从光标所在段落开始")
      .setDesc("开启后，“朗读当前笔记”会从光标所在段落开始；关闭或处于阅读视图时从头开始。")
      .addToggle((toggle) => {
        toggle.setValue(this.plugin.settings.startFromCursor).onChange(async (value) => {
          this.plugin.settings.startFromCursor = value;
          await this.plugin.saveSettings();
        });
      });

    containerEl.createEl("p", {
      cls: "setting-item-description mili-settings__note",
      text:
        "播放时引擎会边合成边播放，前方保持约 20–40 秒的音频缓存；跳转、切换音色或停止时旧队列会立即丢弃并重新合成。",
    });
    containerEl.createEl("p", {
      cls: "setting-item-description mili-settings__note",
      text: "语音引擎与模型来自 kevinzhow/mili-tts（Apache-2.0），已随插件打包在 assets/mili 中。",
    });
  }
}
