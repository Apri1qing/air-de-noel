[English](README.md) · 简体中文

# Air de Noël · 冬日咏叹

在浏览器里制作一封会唱歌的圣诞贺卡。选择音色、哼一段旋律，用自己的 fal.ai API Key 将它编成音乐，再写下祝福，搭配花材、丝带和手绘火漆，分享贺卡或下载可离线打开的 HTML 文件。

<img src="docs/cover.png" width="420" alt="银色托盘上的深蓝信封，搭配象牙白丝带、花材和蓝色火漆">

## 功能

- 八种音色自由搭配，圣诞树随选择变化。
- 最多录制 10 秒哼唱，试听后再确认生成。
- 使用自己的 `FAL_KEY`，由服务端调用 [ACE-Step Audio-to-Audio](https://fal.ai/models/fal-ai/ace-step/audio-to-audio)。
- 自定义信封、花材、丝带和火漆印章。
- 收件人打开贺卡后播放音乐，邮筒缓缓送出信笺。
- 导出包含音乐、字体和动画的单个离线 HTML 文件。
- 支持英文与简体中文界面。

这个版本通过本地 Python 服务运行，不含购买、激活码、套餐或应用内使用额度。音乐生成由 fal.ai 向 API Key 所属账户按调用计费。

## 本地运行

先安装 [uv](https://docs.astral.sh/uv/getting-started/installation/) 和 [FFmpeg](https://ffmpeg.org/download.html)。启动脚本使用 Python 3.12，并按照 `uv.lock` 在本项目独立的 `.venv` 中安装依赖。

在 [fal.ai 控制台](https://fal.ai/dashboard/keys) 创建密钥，然后在项目目录执行：

```bash
export FAL_KEY="替换为你的 fal.ai API Key"
bash start.sh
```

打开 [http://127.0.0.1:8765](http://127.0.0.1:8765)，录音时允许浏览器使用麦克风。在地址后加 `?lang=en` 可以切换英文；启动前设置 `PORT` 可以更换端口。

未配置 `FAL_KEY` 时仍可浏览界面和编辑贺卡，但不能生成音乐。启动脚本直接读取环境变量，不会自动加载 `.env` 文件。密钥只放在服务端，不要写入前端或提交到 Git。

## 分享贺卡

本地生成的贺卡保存在被 Git 忽略的 `shares/` 目录。分享链接是否可用取决于服务器能否访问、贺卡文件是否保留；这个版本没有自动过期规则。

`127.0.0.1` 地址只能在当前电脑访问。本地使用时，建议下载贺卡的独立 HTML 文件，再把文件发给收件人。文件无需服务器或 API Key 即可打开；浏览器可能要求收件人先点击页面，才能播放声音。

服务默认只监听本机 `127.0.0.1`，不包含用户认证或面向公网的请求限流。若要部署到公网，需要先加入访问控制，避免他人消耗你的 fal.ai 额度。

## 开发与验证

```bash
uv sync --locked --python 3.12
.venv/bin/python -m unittest discover -s tests -v
npm test
```

`npm test` 需要 Node.js 22 或更高版本，无需安装 npm 依赖。API 回归测试使用模拟音乐生成，不会发起付费 fal.ai 请求。

如需浏览器检查，安装可选依赖与 Chromium，再以空密钥启动本地服务：

```bash
uv sync --locked --python 3.12 --group browser
.venv/bin/python -m playwright install chromium --only-shell
FAL_KEY= .venv/bin/python -m uvicorn air_de_noel.server:app --host 127.0.0.1 --port 8765
```

在另一个终端中执行：

```bash
FAL_KEY= .venv/bin/python tests/e2e_smoke.py --base-url http://127.0.0.1:8765 --screenshot log/atelier.png
FAL_KEY= .venv/bin/python tests/studio_flow.py --base-url http://127.0.0.1:8765
```

录音流程测试使用合成音频代替麦克风输入，并拦截音乐生成响应，验证录音及下载控件，不会调用付费接口，也不需要物理麦克风。

日志与测试产物放在 `log/` 或 `output/`，这两个目录均被 Git 忽略。

项目按 Python 后端包、浏览器前端和测试组织：

```text
air_de_noel/  Python 后端：音乐生成、贺卡存储与离线导出
web/          编辑器、收件页面、样式与附带素材
tests/        API、音频与浏览器回归测试
docs/         文档配图
licenses/     第三方许可证原文
```

项目配置与 `start.sh` 保留在仓库根目录。运行时贺卡数据仍保存在根目录下被 Git 忽略的 `shares/`。此版本不包含生产账户配置、支付后端、运营监控、用户录音或已有客户贺卡。

## 许可证与附带素材

项目原创应用代码采用 [MIT 许可证](LICENSE)。第三方库和字体遵循各自许可证，详见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

MIT 授权**不覆盖** `web/assets/` 中的图片、音乐以及 `docs/` 中的媒体文件。这些素材用于保留现有视觉演示，但本次源码拆分尚未确认其再分发授权。公开分发前，需要核实素材权利，或替换成获准分享的素材。
