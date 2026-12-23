"""Run against the local server with FAL_KEY= and PYTHONDONTWRITEBYTECODE=1."""
import os
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright


def check(page):
    base_url = os.environ.get('SNOWGLOBE_BASE_URL', 'http://127.0.0.1:8765').rstrip('/')
    assert urlparse(base_url).hostname in {'localhost', '127.0.0.1', '::1'}
    status = page.request.get(base_url + '/api/status').json()
    assert status['fal_configured'] is False, 'Start the server with FAL_KEY cleared'
    assert not any(key.startswith('pass_') for key in status), 'Use the open-source local server'
    page.route('**/api/accompany**', lambda route: route.abort())
    page.goto(base_url + '/static/audioEngine.js')
    page.evaluate('''async () => {
        const { SnowglobeAudioEngine } = await import('/static/audioEngine.js');
        const engine = window.engine = new SnowglobeAudioEngine();
        engine.ensureContext();
        await engine.ctx.resume();
        // Feed a continuous tone directly into the capture graph, without a physical mic.
        navigator.mediaDevices.getUserMedia = async () => engine.ctx.createMediaStreamDestination().stream;
        engine.ctx.createMediaStreamSource = () => {
            const tone = engine.ctx.createOscillator();
            tone.frequency.value = 317;
            tone.start();
            return tone;
        };
    }''')
    for busy in [False, True]:
        result = page.evaluate('''async busy => {
            const e = window.engine;
            const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
            await e.startMicRecording();
            const start = e.ctx.currentTime;
            await wait(300);
            if (busy) {
                // A long main-thread frame must not interrupt the audio stream.
                const end = performance.now() + 630;
                while (performance.now() < end) {}
            } else await wait(630);
            await wait(400);
            const elapsed = e.ctx.currentTime - start;
            await e.stopMicRecording();
            await e.playInputPreview(null, 'raw');
            const clip = e.previewInputSource.buffer;
            const data = clip.getChannelData(0);
            let jumps = 0;
            for (let i = 1; i < data.length; i++) {
                if (Math.abs(data[i] - data[i-1]) > .025) jumps++;
            }
            e.stopInputPreview();
            return {elapsed, duration: clip.duration, jumps};
        }''', busy)
        print('busy' if busy else 'idle', result, flush=True)
        assert abs(result['duration'] - result['elapsed']) < .1 and result['jumps'] == 0


if __name__ == '__main__':
    log_dir = Path(__file__).resolve().parents[1] / 'log'
    log_dir.mkdir(exist_ok=True)
    os.environ['FAL_KEY'] = ''
    os.environ['TMPDIR'] = str(log_dir)
    with sync_playwright() as p:
        url = os.environ.get('PIANO_TEST_CDP')
        browser = p.chromium.connect_over_cdp(url) if url else p.chromium.launch(headless=True)
        context = browser.new_context()
        try:
            check(context.new_page())
        finally:
            context.close()
            if not url:
                browser.close()
