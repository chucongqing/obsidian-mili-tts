# Mili TTS 朗读（Obsidian 插件）

用 [mili-tts](https://github.com/kevinzhow/mili-tts) 在 Obsidian 里离线朗读当前笔记。语音合成完全在本机通过 WebAssembly 完成，文本和音频不会离开设备。

## 功能

- **离线朗读当前笔记**：引擎、模型都打包在插件目录里，装好后朗读不需要联网。
- **流式合成，边播边缓存**：不会等整篇文章合成完。第一句合成好就开始播放，播放时后台继续合成后面的句子，前方保持约 20–40 秒的音频缓存。
- **从光标处开始**：把光标放在想听的位置，执行“朗读当前笔记”即可从该段落开始；播放中再次执行会丢弃旧队列，从新的光标位置重新合成（相当于按光标跳转）。
- **播放器内跳转**：拖动或点击进度条可跳到任意句子，同样会丢弃旧队列并从目标句重新合成。
- **完整播放控制**：暂停、继续、停止、再读一遍；播完自动进入完成状态。
- **三个音色**：苏晴（女声）、林溪（女声）、陆川（男声）。
- **语速 / 音高**：0.6–1.6 倍速，-6 到 +6 半音。播放中修改会从当前句重新开始合成。
- **Markdown 清洗**：跳过 YAML frontmatter、代码块、行内代码、块级公式、HTML 注释、Obsidian 注释、链接地址、图片/嵌入、标签；保留正文、标题、列表、任务、引用、Callout、表格内容；`[[双链|别名]]` 读别名。
- **记忆默认设置**：音色、语速、音高、是否从光标开始都会保存到插件数据里。
- **切换笔记自动停止**，不会把上一篇的音频串到新笔记里。
- **已播放音频及时释放**：每句播放结束后立即断开节点、清空 AudioBuffer 引用并移出队列。

## 安装

### 方式一：从源码构建并安装（推荐）

要求：Node.js 20+（开发时使用 Node 26）。

```bash
git clone git@github.com:chucongqing/obsidian-mili-tts.git
cd obsidian-mili-tts
npm install
npm run fetch-assets     # 下载并校验 mili-tts 官方 WASM 与模型（仓库已附带这些文件，可跳过）
npm run build
npm run install:my-notes -- "D:\path\to\your-vault"
```

`install:my-notes` 默认安装到本仓库旁边的 `../my-notes`，也可以像上面那样传入任意 vault 路径。脚本会：

1. 把 `build/` 完整复制到 `<vault>/.obsidian/plugins/mili-tts-reader/`；
2. 把 `mili-tts-reader` 追加到 `<vault>/.obsidian/community-plugins.json`（不会改动其他插件）；
3. 不改动你的笔记。

如果 Obsidian 已经打开，安装后请重启 Obsidian，或在 **设置 → 第三方插件** 里确认 **Mili TTS 朗读** 已启用。

### 方式二：手动复制

把 `build/` 目录复制为：

```text
<你的 vault>/.obsidian/plugins/mili-tts-reader/
├── main.js
├── manifest.json
├── styles.css
└── assets/mili/
    ├── worker.js
    ├── mili.wasm
    ├── yomi.gguf
    ├── suqing.gguf
    ├── linxi.gguf
    ├── luchuan.gguf
    ├── LICENSE-mili-tts.txt
    └── NOTICE-mili-tts.txt
```

然后在 Obsidian 的“第三方插件”中启用 **Mili TTS 朗读**。首次使用前需要关闭“安全模式 / 受限模式”。

## 使用

### 命令面板

| 命令 | 说明 |
| --- | --- |
| `朗读当前笔记` | 默认从光标所在段落开始；设置里关闭“从光标开始”或在阅读视图下则从头开始。播放中执行会跳到当前光标处重新开始。 |
| `从头朗读当前笔记` | 忽略光标，从第一个可读段落开始。 |
| `暂停 / 继续朗读` | 暂停或继续当前朗读。 |
| `停止朗读` | 立即停止并关闭播放器。 |

左侧 Ribbon 的声音图标等同于“朗读当前笔记”。

### 播放器

播放时右下角会出现迷你播放器：

- 顶部显示状态（正在加载 / 正在准备 / 正在朗读 / 已暂停 / 朗读完成 / 朗读出错）。
- 中间显示当前正在读的句子（最多三行，过长会截断）。
- 进度条显示整篇进度，右侧同时显示当前缓存了多少秒音频；拖动或点击进度条可跳转到指定句子。
- **暂停 / 继续 / 再读一遍 / 重试** 按钮，以及 **停止** 按钮。
- 底部可选音色、语速、音高。播放中修改任意一项会从当前句开始，用新设置重新合成。
- 右上角 `×` 关闭播放器（等同于停止）。

### 设置页

在 **设置 → 第三方插件 → Mili TTS 朗读** 中可设置：

- 默认音色
- 默认语速（0.6–1.6）
- 默认音高（-6 到 +6 半音）
- 是否从光标所在段落开始

## 流式合成与内存策略

```text
当前笔记 → Markdown 清洗/分块 → Web Worker（mili-tts WASM + yomi + 音色模型）
        → 逐句合成 → Web Audio 调度队列 → 播放
```

- 文章先由前端按句切分（只保留句子文本和符号/音调计划，不生成全部音频）。
- 主线程每次最多只向 Worker 请求 **一句** 合成；Worker 合成速度约为实时的 30 倍。
- 用“已调度但尚未播放的音频时长”控制预取：
  - 低于 20 秒时继续请求下一句；
  - 20–30 秒之间，只有估算下一句后仍不超过 40 秒才请求；
  - 达到 30 秒后暂停请求，等播放消耗后再补。
- 第一句音频到达后立即开始播放，不等整段或整篇。
- 每句播放结束后从调度队列移除，断开节点并清空 AudioBuffer 引用；被停止或跳转丢弃的队列也一样。
- 跳转、修改音色/语速/音高、切换笔记、停止时：旧作业立即作废，已调度节点立刻停止，Worker 侧清除旧计划，之后的结果因 `jobId` 不匹配被丢弃。
- 实测 73 句的长文在预热后：前方缓存稳定在约 28–37 秒，调度队列最多 5 个音频块；停止/跳转后旧 AudioBuffer 全部释放。

## 支持范围与已知限制

- **主要面向普通话**。纯英文或其他语种笔记会提示“没有检测到中文内容”并拒绝朗读；中英混排中的英文会被当作拼音式读法处理，效果有限。
- 只读取当前打开的 **Markdown** 笔记；PDF、网页、Canvas 等不支持。
- 播放器显示当前句，但不会在编辑器正文里逐字/逐句高亮。
- Markdown 清洗是规则实现，不解析复杂插件语法（Dataview 查询、Excalidraw、自定义代码块等可能被跳过或留下少量文本）。
- 多音字由 `mili-yomi-zh` 模型和前端规则处理，生僻专有名词仍可能读错。
- 桌面端在 Obsidian 1.16.2（Windows）实测；代码按跨平台方式编写（通过 vault adapter 读取资源、Blob Worker、Web Audio），但移动端尚未真机验证。
- 首次加载某个音色会读取约 5 MB 模型并预热，通常需要几百毫秒；之后切换回已加载音色会更快。

## 开发

```bash
npm install
npm run fetch-assets   # 可选：校验/补齐 assets（带固定 SHA-256）
npm run typecheck      # TypeScript 类型检查
npm test               # Vitest 单元测试（Markdown 清洗、停顿、流式缓存策略、设置校验等）
npm run build          # 输出到 build/
npm run check          # typecheck + test + build
npm run install:my-notes -- "<vault path>"
```

源码结构：

```text
src/
  main.ts             Obsidian 插件入口、命令、光标/笔记读取
  controller.ts       朗读会话状态机、流式预取、队列调度、暂停/跳转/释放
  buffer-policy.ts    20–40 秒缓存窗口的纯函数策略
  engine.ts           主线程侧引擎封装，读取资源并通过 Blob Worker 启动 WASM
  worker.ts           Web Worker：加载 WASM/yomi/音色，按句合成并加停顿
  protocol.ts         主线程 ↔ Worker 消息协议
  markdown.ts         Markdown/Obsidian 语法清洗与光标位置映射
  audio-utils.ts      句子显示文本、停顿、尾部静音、音高转换
  ui.ts               迷你播放器 DOM 视图
  settings.ts         设置页
  constants.ts        音色、范围、默认设置等
  vendor/mili_glue.js mili-tts 官方 wasm-bindgen glue（见下方修改说明）
assets/mili/          官方 WASM、yomi、三个音色与许可文件
scripts/              fetch-assets.mjs、install.mjs
tests/                Vitest 单元测试
```

本仓库不包含 `node_modules/` 和 `build/`，它们由 `.gitignore` 排除。

## 第三方组件与许可

- 本插件代码采用 MIT 许可，见 [LICENSE](LICENSE)。
- 语音引擎与模型来自 [kevinzhow/mili-tts](https://github.com/kevinzhow/mili-tts)（Apache-2.0）：
  - `assets/mili/mili.wasm`：官方 Demo 的 SIMD 版本 WebAssembly（SHA-256 `2e2e24dd…b699a5c1`）。
  - `assets/mili/yomi.gguf`、`suqing.gguf`、`linxi.gguf`、`luchuan.gguf`：官方 Demo/Hugging Face 模型文件。
  - `assets/mili/LICENSE-mili-tts.txt`、`NOTICE-mili-tts.txt`：上游许可与声明原文。
  - `src/vendor/mili_glue.js`：上游 wasm-bindgen 生成胶水代码，仅把“未传入 WASM 字节时回退到 `import.meta.url`”的分支改为显式抛错，其余未改动。
- 更完整的来源、校验值与修改说明见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

## 常见问题

- **启用后没看到播放器？** 播放器只在有朗读任务时出现；先打开一篇中文 Markdown 笔记，点击左侧声音图标或执行“朗读当前笔记”。
- **第一次点朗读要等半秒左右？** 需要初始化 WASM、加载 yomi 与当前音色并合成第一句，属正常现象；后续启动通常在一秒内开始出声。
- **没有声音？** 检查系统输出设备和 Obsidian 音量；暂停状态下按钮会显示“继续”。切换音色后如果仍在加载，状态会显示“正在加载 / 正在准备”。
- **英文笔记提示不支持？** 这是预期行为，mili-tts 主要面向中文。
- **想恢复默认设置？** 在设置页改回默认值，或删除 `<vault>/.obsidian/plugins/mili-tts-reader/data.json` 后重载插件。
