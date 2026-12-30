# Third-party notices

## mili-tts

This plugin bundles the WebAssembly build and model files of
[mili-tts](https://github.com/kevinzhow/mili-tts) by Kevin Zhou (kevinzhow),
licensed under the Apache License, Version 2.0.

- Upstream repository: https://github.com/kevinzhow/mili-tts
- Upstream commit inspected: `bda66e16983d871b4c7719f634ad3a4f7cfffc18`
- Model repository: https://huggingface.co/kevinzhow/mili-tts

### Bundled files and SHA-256

| File | Source | SHA-256 (upstream bytes) |
| --- | --- | --- |
| `assets/mili/mili.wasm` | `https://kevinzhow.github.io/mili-tts/bin/simd-2e2e24ddc0.wasm` | `2e2e24ddc05da3808a40ac426f33ce3171d7c5ee1a6d8cf7cb5ea164b699a5c1` |
| `assets/mili/yomi.gguf` | `https://kevinzhow.github.io/mili-tts/bin/yomi-fe32d8f5f5.gguf` | `fe32d8f5f578ffae197ff47a2e3851adc4b15ceafe1a2394245f40fe69d10a7d` |
| `assets/mili/suqing.gguf` | `https://kevinzhow.github.io/mili-tts/bin/suqing-37d2f9f175.gguf` | `37d2f9f1754fe12b677038dc17d2cbfef2ca4c29d0d1af244312efb31af5c8f0` |
| `assets/mili/linxi.gguf` | `https://kevinzhow.github.io/mili-tts/bin/linxi-8896fa5bcf.gguf` | `8896fa5bcf90febedffa89674152c9da0a23a58ae4e03b5997af30d185a0c12e` |
| `assets/mili/luchuan.gguf` | `https://kevinzhow.github.io/mili-tts/bin/luchuan-4628d5b23f.gguf` | `4628d5b23f1f43fc59fee7ba1264cd3b62963849cc3648ccb3e2e3e2db86193e` |
| `src/vendor/mili_glue.js` | `https://kevinzhow.github.io/mili-tts/bin/simd-cd0c0c9bce.js` | `cd0c0c9bce400703b791926ff47cc1a012d59f7f794d54a66a713792c4329b08` (before local patch) |
| `assets/mili/LICENSE-mili-tts.txt` | Upstream `LICENSE` at the commit above | `6aff0b9ff4a341dd7cccd11103147a598085be21a240102f8a75719f374e97d8` |
| `assets/mili/NOTICE-mili-tts.txt` | Upstream `NOTICE` at the commit above | `028dfe205f4176e51dc7ea68ea30326a1eea0f9e26bcdb92cd96480cf1760885` |

`npm run fetch-assets` re-downloads these files and verifies the hashes above.
The Complete upstream license text is included at
`assets/mili/LICENSE-mili-tts.txt`; the upstream NOTICE is at
`assets/mili/NOTICE-mili-tts.txt`.

### Local modification to `src/vendor/mili_glue.js`

The upstream wasm-bindgen 0.2.130 glue code falls back to
`new URL('mili_web_bg.wasm', import.meta.url)` when `init()` is called without
an explicit module. In this plugin the WASM bytes are always passed explicitly
from `worker.ts`, so that unreachable branch was replaced with an explicit
`throw new Error('mili-tts: WASM bytes were not provided')` to avoid
`import.meta.url` rewriting in the bundled classic Worker. A short header
comment was added. No other code was changed.

## Upstream credits (from mili-tts README)

mili-tts in turn credits and/or derives from:

- `simulacra-inc/chibi-tts` (MIT / Apache-2.0) and `simulacra-inc/chibi-runtime` (MIT / Apache-2.0)
- `tiny-voca` by Muhammed Nazeem (n4ze3m) (Apache-2.0)
- `jieba-rs` (MIT), `mozillazg/phrase-pinyin-data` and `pinyin-data` (MIT), `BYVoid/OpenCC` (Apache-2.0), Montreal Forced Aligner `mandarin_mfa` v3.0 (MIT)
- AISHELL-3, Qwen3-TTS, `kakaobrain/g2pM` CPP, `bert-base-chinese`, and Wikipedia Chinese (CC-BY-SA-4.0) for training data / teachers

See the upstream `NOTICE` and `README.md` for the complete statements.
