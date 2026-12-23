English · [简体中文](README.zh-CN.md)

# Air de Noël

Make a musical Christmas card in your browser. Choose the instruments, hum a melody, and turn it into an arrangement with your own fal.ai API key. Add a letter, flowers, ribbon, and a hand-drawn wax seal, then share the card or export an HTML file that opens offline.

<img src="docs/cover.png" width="420" alt="A navy envelope with ivory ribbon, flowers, and a blue wax seal on a silver tray">

## Features

- Eight instrument choices, with a Christmas tree that reacts to your mix.
- Up to 10 seconds of humming, with playback before you confirm generation.
- Server-side [ACE-Step Audio-to-Audio](https://fal.ai/models/fal-ai/ace-step/audio-to-audio) integration, using your own `FAL_KEY`.
- Custom envelopes, flowers, ribbons, and wax seals.
- A recipient page with music and a postbox that delivers the letter.
- A self-contained HTML export containing the card, music, fonts, and animation.
- English and Simplified Chinese interfaces.

This edition runs as a local Python application. It has no checkout, activation keys, purchase requirements, or application-level usage quotas. Music generation is billed separately by fal.ai to the account that owns your API key.

## Run locally

Install [uv](https://docs.astral.sh/uv/getting-started/installation/) and [FFmpeg](https://ffmpeg.org/download.html). The launcher uses Python 3.12 and installs the dependencies pinned in `uv.lock` into this project's own `.venv`.

Create a key in the [fal.ai dashboard](https://fal.ai/dashboard/keys), then run these commands from the project directory:

```bash
export FAL_KEY="your-fal-api-key"
bash start.sh
```

Open [http://127.0.0.1:8765](http://127.0.0.1:8765) and allow microphone access. Add `?lang=en` to select English. Set `PORT` before launching to use another port.

Without `FAL_KEY`, you can explore the interface and card editor; generating music requires a configured key. The launcher reads environment variables directly and does not automatically load a `.env` file. Keep the key on the server, outside browser code and Git.

## Share a card

The server stores locally created cards in the ignored `shares/` directory. Links remain usable while that server is reachable and its saved files remain available; this edition does not impose automatic expiration.

A `127.0.0.1` link only works on the same computer. For sending a card from a local installation, download its standalone HTML file and send that file. It opens without the server or an API key, and the recipient may need to tap the page before the browser allows audio.

The default server listens only on `127.0.0.1`. It does not include user authentication or public-service rate limits. Add access controls before exposing a server that can spend your fal.ai credit.

## Development

```bash
uv sync --locked --python 3.12
.venv/bin/python -m unittest discover -s tests -v
npm test
```

Use Node.js 22 or newer for `npm test`; no npm dependencies are required. The API regression suite mocks music generation and does not make paid fal.ai requests.

For optional browser checks, install the browser dependency group and Chromium, then start a local server with an empty key:

```bash
uv sync --locked --python 3.12 --group browser
.venv/bin/python -m playwright install chromium --only-shell
FAL_KEY= .venv/bin/python -m uvicorn air_de_noel.server:app --host 127.0.0.1 --port 8765
```

In a second terminal, run:

```bash
FAL_KEY= .venv/bin/python tests/e2e_smoke.py --base-url http://127.0.0.1:8765 --screenshot log/atelier.png
FAL_KEY= .venv/bin/python tests/studio_flow.py --base-url http://127.0.0.1:8765
```

The studio flow test supplies a synthesized microphone stream and intercepts the generation response; it checks recording and download controls without a paid request or physical microphone.

Logs and test output belong in `log/` or `output/`, both ignored by Git.

The project is organized into a Python backend package, a browser frontend, and tests:

```text
air_de_noel/  Python backend: music generation, card storage, and offline export
web/          Editor, recipient page, styles, and bundled assets
tests/        API, audio, and browser regression checks
docs/         Documentation images
licenses/     Third-party license texts
```

Project configuration and `start.sh` stay at the repository root. Runtime card data remains in the ignored root-level `shares/` directory. No production account configuration, payment backend, monitoring service, user recordings, or saved customer cards is included.

## License and bundled media

The original application source is offered under the [MIT License](LICENSE). Third-party libraries and fonts retain their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

The MIT grant does **not** cover the images and music in `web/assets/` or the media in `docs/`. Those files preserve the existing visual demo, but their redistribution permissions have not been established in this source export. Before publicly redistributing them, verify their rights or replace them with assets you are licensed to share.
