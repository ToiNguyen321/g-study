#!/usr/bin/env python3
"""Local-only sherpa-onnx 2.0.3 spike; no app dependencies or network calls.

Run --help for inputs. Models/binaries are supplied explicitly, never downloaded
or installed by this runner. Output is a disposable cache/preview, not an app
schema or an acoustic-confidence certificate. Rollback: remove the output folder.
"""

import argparse
import array
import base64
import hashlib
import html
import json
import math
from pathlib import Path
import re
import resource
import statistics
import subprocess
import sys
import time
import wave


def tokens(text):
    """Conservative English spike tokenizer; unknown spellings fail preflight."""
    return re.findall(r"[a-z0-9]+(?:'[a-z0-9]+)*", text.lower().replace("’", "'"))


def read_words(textgrid):
    """Read the official long TextGrid word tier; empty intervals are silence."""
    tiers = re.split(r"\n\s*item \[\d+\]:", textgrid)
    matches = [tier for tier in tiers if re.search(r'name\s*=\s*"words"', tier)]
    if len(matches) != 1:
        raise ValueError("Expected exactly one word tier")
    intervals = re.findall(
        r'intervals \[\d+\]:\s*xmin = (\S+)\s*xmax = (\S+)\s*text = "((?:[^"]|"")*)"',
        matches[0],
    )
    if not intervals:
        raise ValueError("Empty alignment")
    return [
        {"text": text.replace('""', '"'), "start": float(start), "end": float(end)}
        for start, end, text in intervals
        if text.strip()
    ]


def paragraph_lexicon(lexicon, transcript):
    """Keep every pronunciation of needed words/phrases, without rewriting phones.

    The supplied dictionary remains intact. This temporary subset avoids building
    the full dictionary FST for a paragraph of only a few dozen words.
    """
    wanted = tokens(transcript)
    needed, found, selected = set(wanted), set(), []
    with lexicon.open() as source:
        for line in source:
            if not line.strip():
                continue
            if " || " in line:
                phrase = tokens(line.split(" || ", 1)[0])
                if phrase and any(
                    wanted[i : i + len(phrase)] == phrase
                    for i in range(len(wanted) - len(phrase) + 1)
                ):
                    selected.append(line)
            else:
                key = line.split()[0]
                if key in needed or key in {"<eps>", "<unk>"}:
                    selected.append(line)
                    found.add(key)
    missing = sorted(needed - found)
    if missing:
        raise ValueError(f"Unsupported words in model lexicon: {', '.join(missing)}")
    return "".join(selected)


def sentence_cues(sentences, words, duration):
    """Map by the complete token sequence, never by word count alone.

    This checks structural consistency only. Forced alignment can still produce
    plausible timestamps for the wrong spoken transcript; listening QA is needed.
    """
    if not math.isfinite(duration) or duration <= 0 or not words:
        raise ValueError("Invalid duration or no aligned speech")
    expected = [word for sentence in sentences for word in tokens(sentence["text"])]
    if [word["text"] for word in words] != expected:
        raise ValueError("Word sequence differs from transcript; keep paragraph playback")
    previous_end = 0.0
    for word in words:
        start, end = word["start"], word["end"]
        if (
            not math.isfinite(start)
            or not math.isfinite(end)
            or start < previous_end - 0.0001
            or end <= start
            or end > duration + 0.03
        ):
            raise ValueError("Invalid/overlapping word timeline")
        previous_end = end
    result, offset = [], 0
    for sentence in sentences:
        count = len(tokens(sentence["text"]))
        if not count:
            raise ValueError("Sentence has no supported words")
        part = words[offset : offset + count]
        result.append(
            {
                **sentence,
                "startMs": round(part[0]["start"] * 1000),
                "endMs": round(part[-1]["end"] * 1000),
            }
        )
        offset += count
    return result


def write_preview(path, audio_bytes, report):
    """Standalone player uses actual media time and keeps the WAV intact."""
    rows = "".join(
        f'<button class="sentence" data-index="{index}" type="button">'
        f'<small>Câu {index + 1} · {cue["startMs"] / 1000:.2f}–{cue["endMs"] / 1000:.2f}s</small>'
        f'<span>{html.escape(cue["text"])}</span></button>'
        for index, cue in enumerate(report["sentences"])
    )
    # Script data contains only validated numeric timestamps, never source text.
    starts = json.dumps([cue["startMs"] for cue in report["sentences"]])
    audio = base64.b64encode(audio_bytes).decode("ascii")
    path.write_text(
        """<!doctype html><html lang="vi"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GStudy · Thử căn chỉnh audio Gemini</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#f6f9fb;color:#102a2a;font:17px system-ui}
main{max-width:650px;margin:28px auto;padding:20px}h1{font-size:25px;margin-bottom:10px}
p{line-height:1.55}audio{width:100%;margin:16px 0}.reader{height:350px;overflow:auto;
border:1px solid #d8e2e6;border-radius:18px;padding:12px;background:white;scroll-padding:18px}
.sentence{display:block;text-align:left;width:100%;min-height:150px;border:2px solid transparent;
background:white;color:#102a2a;border-radius:12px;padding:20px;margin-bottom:10px;font:inherit;
line-height:1.6;cursor:pointer}.sentence small{display:block;color:#526568;margin-bottom:8px}
.sentence.active{background:#ccfbf1;border-color:#0f766e}.sentence:focus-visible{outline:3px solid #0f766e}
.status{min-height:30px;font-weight:600;color:#0f766e}footer{margin-top:18px;font-size:14px;color:#526568}
.controls{display:flex;gap:12px;margin-bottom:14px}.controls button{min-height:48px;padding:10px 16px;
border:1px solid #0f766e;border-radius:12px;background:#0f766e;color:white;font:inherit}
</style><main><h1>Audio một đoạn · Theo dõi từng câu</h1>
<p>Bản thử local trên audio Gemini đã cache. Bấm phát hoặc chọn một câu để tua.
Đổi tốc độ và tua vẫn dùng vị trí thật của audio.</p>
"""
        + f'<audio id="audio" controls preload="metadata" src="data:audio/wav;base64,{audio}"></audio>'
        + '<div class="controls"><button id="play" type="button">Phát audio thử</button>'
        + '<button id="rate" type="button">Tốc độ 1×</button></div>'
        + '<div id="status" class="status" role="status" aria-live="polite">Sẵn sàng</div>'
        + f'<div class="reader" aria-label="Nội dung bài đọc">{rows}</div>'
        + """<footer>Spike trên trình duyệt; chưa tích hợp vào Reader native.
Mốc do forced alignment suy ra, chưa phải kết quả nghiệm thu độ chính xác.</footer></main>
<script>
"""
        + f"const starts={starts};\n"
        + """const audio=document.getElementById('audio'),rows=[...document.querySelectorAll('.sentence')];
let active=-1,frame=0;
const play=document.getElementById('play'),rate=document.getElementById('rate');
play.addEventListener('click',()=>{if(audio.paused)audio.play().catch(()=>{
document.getElementById('status').textContent='Không phát được audio';});else audio.pause();});
rate.addEventListener('click',()=>{audio.playbackRate=audio.playbackRate===1?1.5:1;
rate.textContent=`Tốc độ ${audio.playbackRate}×`;});
function sync(){const ms=audio.currentTime*1000;let next=0;
for(let i=0;i<starts.length;i++){if(ms>=starts[i])next=i;else break;}
if(next!==active){active=next;rows.forEach((row,i)=>{row.classList.toggle('active',i===next);
if(i===next)row.setAttribute('aria-current','true');else row.removeAttribute('aria-current');});
rows[next].scrollIntoView({block:'nearest',behavior:'auto'});
document.getElementById('status').textContent=`Câu ${next+1}/${rows.length}`;}}
function tick(){sync();if(!audio.paused&&!audio.ended)frame=requestAnimationFrame(tick);}
audio.addEventListener('play',()=>{play.textContent='Tạm dừng audio thử';cancelAnimationFrame(frame);tick();});
audio.addEventListener('pause',()=>{play.textContent='Phát audio thử';cancelAnimationFrame(frame);});
for(const event of ['loadedmetadata','timeupdate','seeked','ratechange','ended'])audio.addEventListener(event,sync);
rows.forEach((row,i)=>row.addEventListener('click',()=>{audio.currentTime=starts[i]/1000;sync();}));
window.addEventListener('pagehide',()=>cancelAnimationFrame(frame));
</script></html>""",
        encoding="utf-8",
    )


def run(args):
    audio_path, model, binary = args.audio.resolve(), args.model.resolve(), args.sherpa.resolve()
    data = audio_path.read_bytes()
    if len(data) > 3 * 1024 * 1024:
        raise ValueError("WAV exceeds the app's 3 MiB reference-audio cap")
    with wave.open(str(audio_path)) as wav:
        if wav.getnchannels() != 1 or wav.getsampwidth() != 2:
            raise ValueError("Expected mono 16-bit PCM WAV")
        duration = wav.getnframes() / wav.getframerate()
        pcm = array.array("h", wav.readframes(wav.getnframes()))
        if sys.byteorder != "little":
            pcm.byteswap()
        if not pcm or max(abs(sample) for sample in pcm) < 32:
            raise ValueError("No audible PCM signal")
    sentences = json.loads(args.sentences.read_text())
    if (
        not isinstance(sentences, list)
        or not 1 <= len(sentences) <= 32
        or any(
            not isinstance(item, dict)
            or set(item) != {"id", "text"}
            or not isinstance(item["id"], str)
            or not item["id"]
            or not isinstance(item["text"], str)
            or not tokens(item["text"])
            for item in sentences
        )
        or len({item["id"] for item in sentences}) != len(sentences)
    ):
        raise ValueError("Expected unique {id,text} sentences")
    transcript = "\n".join(item["text"] for item in sentences)
    if len(transcript) > 480:
        raise ValueError("This spike accepts one app paragraph up to 480 characters")
    lexicon = model / "lexicon.txt"
    # Reject OOV instead of accepting the aligner's generic OOV-phone timing.
    subset = paragraph_lexicon(lexicon, transcript)
    args.output.mkdir(parents=True, exist_ok=False)
    if args.lexicon_scope == "paragraph":
        lexicon = args.output.resolve() / "paragraph-lexicon.txt"
        lexicon.write_text(subset)
    text_file = args.output / "transcript.txt"
    text_file.write_text(transcript)
    textgrid = args.output / "alignment.TextGrid"
    elapsed, init, compute = [], [], []
    words = None
    for index in range(args.repeats):
        started = time.perf_counter()
        completed = subprocess.run(
            [str(binary), f"--model-dir={model}", f"--lexicon={lexicon}",
             f"--wav={audio_path}", f"--text-file={text_file.resolve()}",
             f"--out={textgrid.resolve()}", "--print-args=false"],
            capture_output=True, text=True, timeout=60, check=False,
        )
        elapsed.append(time.perf_counter() - started)
        log = completed.stdout + completed.stderr
        (args.output / f"run-{index+1}.log").write_text(log)
        if completed.returncode:
            raise RuntimeError(f"Aligner failed; inspect run-{index+1}.log")
        for pattern, destination in [
            (r"Init is done in ([\d.]+) s", init),
            (r"Elapsed seconds: ([\d.]+) s", compute),
        ]:
            match = re.search(pattern, log)
            if not match:
                raise ValueError("Unexpected sherpa 2.0.3 timing log")
            destination.append(float(match[1]))
        current = read_words(textgrid.read_text())
        if words is not None and words != current:
            raise ValueError("Repeated alignment changed its word timeline")
        words = current
    report = {
        "kind": "experimental-alignment",
        "runtime": "sherpa-onnx 2.0.3 CLI, host desktop (not mobile)",
        "model": model.name,
        "lexiconScope": args.lexicon_scope,
        "lexiconBytes": lexicon.stat().st_size,
        "audioSha256": hashlib.sha256(data).hexdigest(),
        "textSha256": hashlib.sha256(transcript.encode()).hexdigest(),
        "durationMs": round(duration * 1000),
        "modelBytes": sum(p.stat().st_size for p in model.rglob('*') if p.is_file()),
        "runs": args.repeats,
        "wallSeconds": elapsed,
        "medianWallSeconds": statistics.median(elapsed),
        "modelInitSeconds": init,
        "alignmentSeconds": compute,
        "peakChildRssBytes": resource.getrusage(resource.RUSAGE_CHILDREN).ru_maxrss
        * (1 if sys.platform == 'darwin' else 1024),
        "structuralChecks": "passed; not an acoustic confidence score",
        "sentences": sentence_cues(sentences, words, duration),
        "words": words,
    }
    (args.output / "report.json").write_text(json.dumps(report, indent=2))
    write_preview(args.output / "preview.html", data, report)
    print(json.dumps({key: value for key, value in report.items() if key != "words"}, indent=2))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sherpa", type=Path, required=True, help="Verified sherpa-onnx-fa v2.0.3 executable")
    parser.add_argument("--model", type=Path, required=True, help="Verified english-mfa-v3.0.0 directory")
    parser.add_argument("--audio", type=Path, required=True, help="Local QA mono PCM WAV; no upload")
    parser.add_argument("--sentences", type=Path, required=True, help="JSON array of {id,text}")
    parser.add_argument("--output", type=Path, required=True, help="New disposable local output folder")
    parser.add_argument("--repeats", type=int, choices=range(1, 11), default=5)
    parser.add_argument("--lexicon-scope", choices=["full", "paragraph"], default="paragraph")
    run(parser.parse_args())
