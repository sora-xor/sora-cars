// Prints the screenplay in play order with each line's speaker, cut art, caption and music cue (review aid).
import { CHAPTERS, RETRY_SCENE, STORY_CAST, storyObjective } from '../src/game/story';
import { resolveStoryFrame, resolveStorySetting, resolveStoryShot } from '../src/game/story-scenes';
import { resolveCutsceneCue } from '../src/game/music-cues';
const name = (id: string) => STORY_CAST.find(c => c.id === id)?.name.en.split(' ')[0] ?? id;
const out: string[] = [];
CHAPTERS.forEach((chapter, position) => {
  out.push(`\n## ${position + 1}. [id ${chapter.id}] ${chapter.title.ja} / ${chapter.title.en}`);
  out.push(`Place: ${chapter.place.ja} / ${chapter.place.en} · ${chapter.route ? `street route ${chapter.route}` : `circuit ${['Hakone', 'Yokohama harbor', 'Nikko'][chapter.trackId!]}`} · objective: ${storyObjective(position).en}`);
  out.push(`Synopsis: ${chapter.synopsis.ja} / ${chapter.synopsis.en}`);
  out.push(`Dossier: ${chapter.dossier.ja} / ${chapter.dossier.en}`);
  for (const phase of ['intro', 'victory'] as const) {
    const lines = chapter[phase], key = `ch${String(chapter.id + 1).padStart(2, '0')}-${phase}`;
    out.push(`\n### ${phase === 'intro' ? 'INTRO (before the race)' : 'AFTERMATH (after a cleared race)'} — ${key}`);
    let lastArt = '', lastCue = '';
    lines.forEach((line, i) => {
      const frame = resolveStoryFrame(lines, i, key), setting = resolveStorySetting(lines, i), shot = resolveStoryShot(lines, i);
      const cue = resolveCutsceneCue(chapter.id, phase, i, shot);
      const cut = frame.art !== lastArt ? ` [CUT → ${frame.art} | ${setting.en}]` : '';
      const music = cue.narrative !== lastCue ? ` {music: ${cue.track === null ? 'SILENCE' : cue.track} “${cue.narrative}”}` : '';
      lastArt = frame.art; lastCue = cue.narrative;
      out.push(`${phase[0]}${i}. ${name(line.speaker)}: ${line.ja}\n    EN: ${line.en}${cut}${music}`);
    });
  }
});
out.push('\n## RETRY scene (after a missed objective)');
RETRY_SCENE.forEach((line, i) => out.push(`r${i}. ${name(line.speaker)}: ${line.ja}\n    EN: ${line.en}`));
console.log(out.join('\n'));
