// Holds each captured frame for its share of the narrated scene, then muxes the voice track.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const ff = 'C:/Users/shaha_aqyzcmu/AppData/Local/Programs/ChimeraX 1.12/bin/ffmpeg.exe';
const frames = JSON.parse(readFileSync('work/frames.json', 'utf8'));
const tl = JSON.parse(readFileSync('work/timeline.json', 'utf8'));
const step = { search: 0.45, mc: 0.15, outro: 0 };
let list = '', last = '';
for (const sc of tl.scenes) {
  const fs = frames[sc.scene], dur = sc.end - sc.start;
  if (sc.scene === 'outro') { list += `file '${fs[0]}'\nduration ${(dur - 3).toFixed(3)}\nfile '${fs[1]}'\nduration 3.6\n`; last = fs[1]; continue; }
  const s = step[sc.scene] ?? 0, lead = s * (fs.length - 1);
  fs.forEach((f, i) => { list += `file '${f}'\nduration ${(i < fs.length - 1 ? s : dur - lead).toFixed(3)}\n`; });
  last = fs[fs.length - 1];
}
list += `file '${last}'\n`;
writeFileSync('work/list.txt', list.replaceAll("'work/frames/", "'frames/"));
execFileSync(ff, ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', 'work/list.txt', '-i', 'work/voice.wav',
  '-vf', 'fps=30,scale=1920:1080:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-tune', 'stillimage',
  '-c:a', 'aac', '-b:a', '160k', '-shortest', '-movflags', '+faststart', '../NoiseLab_Demo.mp4'], { stdio: 'inherit' });
