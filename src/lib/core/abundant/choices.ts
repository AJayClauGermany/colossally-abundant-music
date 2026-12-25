/** What the options inside Abundant Music's own lists mean, in the same plain words as its settings. */
import { choicesOf, drumWords, soundWords, type Choice } from '../choices';
import { DRUMS, GM, GM_GROUPS } from '../gm';
import type { ParamDef } from '../graph';
import { amWords } from './help';
import { amSchema } from './settings';

/** The pieces that phrase shapes are built from. The longest match wins. */
const PIECES: [RegExp, string][] = [
  [/^complete change scale type$/, 'comes home again with the mood swapped between major and minor'],
  [/^complete( plagial)$/, 'comes home gently, like an “amen”'],
  [/^complete imperfect$/, 'comes home softly, not quite finished'],
  [/^complete weak tonic$/, 'comes home softly'],
  [/^complete lengthen dominant$/, 'holds the suspense, then comes home'],
  [/^complete lengthen final tonic$/, 'comes home and stays there a while'],
  [/^complete$/, 'comes home firmly'],
  [/^incomplete shorter$/, 'breaks off early, like a short question'],
  [/^incomplete weak$/, 'trails off, like a shy question'],
  [/^incomplete initial$/, 'starts away from home and works its way back'],
  [/^incomplete$/, 'stops before home, like a question'],
  [/^deceptive$/, 'heads for home but turns aside at the last moment'],
  [/^tonic prolong$/, 'stays around home'],
  [/^domina(i)?nt prolong cadence$/, 'builds tension, then lets it go'],
  [/^domina(i)?nt prolong$/, 'hangs on in tension'],
  [/^tonic cadence prolong$/, 'comes home and lingers'],
  [/^phrase modulate$/, 'jumps straight to a new home note'],
  [/^modulate back$/, 'returns to the old one'],
  [/^modulate$/, 'moves to a new home note'],
  [/^tonicize$/, 'visits another home note for a moment'],
];
const WHOLE: Record<string, string> = {
  'Antecedent consequent': 'A question, then an answer that comes home.', 'Antecedent consequent shorten': 'A question, then a shorter answer that comes home.', 'Single silent': 'Silence instead of a phrase.', Custom: 'Phrases you name yourself.',
  'Single custom harmony': 'One phrase with chords of your own.', 'Double custom harmony': 'Two phrases with chords of your own.',
};
function phraseShape(label: string): string | undefined {
  if (WHOLE[label]) return WHOLE[label];
  const single = label.startsWith('Single ');
  const parts = label.replace(/^Single /, '').split(' + ').map((p) => PIECES.find(([r]) => r.test(p.toLowerCase()))?.[1]);
  if (parts.some((p) => !p)) return;
  if (single || parts.length === 1) return `One phrase. It ${parts[0]}.`;
  const last = parts.pop();
  return parts[0] === last && !parts[1] ? `Twice in a row, it ${last}.` : `First it ${parts.join(', then ')}. Then it ${last}.`;
}

const PART = (kind: string) => `${kind} Sections with the same name sound alike.`;
const ENUMS: Record<string, Record<string, string>> = {
  e0: {
    'Verse 1': PART('Verses tell the story.'), 'Verse 2': PART('A second kind of verse.'), 'Chorus 1': PART('Choruses are the part you remember.'), 'Chorus 2': PART('A second kind of chorus.'), 'Bridge 1': PART('Bridges step away before the end.'), 'Bridge 2': PART('A second kind of bridge.'), 'Misc 1': PART('For anything else.'), 'Misc 2': PART('For anything else.'),
  },
  e1: { Default: 'The seed decides.', 'Very Weak': 'As few parts as possible.', Weak: 'Thin and quiet.', Medium: 'In between.', Strong: 'Full.', 'Very Strong': 'Everyone plays. For the big moment.' },
  e2: {
    None: 'Stays where it is.', Supertonic: 'Home moves one step up. A small lift.', Mediant: 'Home moves to the third note. A soft change of colour.', Subdominant: 'Home moves to the fourth note. Close by and relaxed.', Dominant: 'Home moves to the fifth note. Close by and brighter. The most common move.',
    Submediant: 'Home moves to the sixth note. From major, this is the sad cousin.', Subtonic: 'Home moves one step down. A little unexpected.',
  },
  e3: { Major: 'Bright.', Minor: 'Sad or serious.' },
  e7: { 'Count and length pattern': 'You say how many chords there are, and list how long each one lasts.', 'Count and rythm': 'You say how many chords there are, and a rhythm sets their lengths.', 'Rythm only': 'One chord for each note of a rhythm.' },
  e8: {
    Measures: 'Counted in bars.', Beats: 'Counted in beats.', 'Whole notes': 'Counted in fours of a beat.', 'Half notes': 'Counted in twos of a beat.', 'Quarter notes': 'Usually the same as a beat.', 'Eighth notes': 'Half a beat.', 'Sixteenth notes': 'A quarter of a beat.', 'Beats plus one measure': 'In beats, with one bar added.',
    'Beat thirds': 'A beat split in 3. Rolling.', 'Beat fourths': 'A beat split in 4.', 'Beat fifths': 'A beat split in 5. Unusual.', 'Beat sixths': 'A beat split in 6. Quick and rolling.', 'Beat sevenths': 'A beat split in 7. Very unusual.', 'Beat eighths': 'A beat split in 8. A blur.', 'Beat ninths': 'A beat split in 9. A rolling blur.',
    'Harmony index': 'By chord number: 0 is the first chord.', Harmony: 'As a multiple of the whole chord sequence.', 'Beats plus harmony length': 'In beats, with the whole chord sequence added.', 'Beats plus harmony element length': 'In beats, with one chord’s length added.', 'Harmony elements': 'Counted in chords.', Phrase: 'Counted in phrases.',
  },
  e10: { 'Length percent': 'A share of the phrase’s length.', 'Count percent': 'A share of the number of chords.', Length: 'An exact length.', Count: 'An exact number of chords.' },
  e11: { Custom: 'A scale you define yourself.', Major: 'Bright and settled.', Minor: 'Sad or serious.', 'Harmonic minor': 'Minor with one sharp, dramatic step near the top.', 'Melodic minor': 'Minor below, major above. Smooth and jazzy.', Persian: 'Wide and tight steps side by side. Ornate and tense.', Diminished: 'Small and large steps in turn. Suspense.', 'Whole note': 'Six equal steps, so there is no home. Dreamy.' },
  e9: {
    Complete: 'Comes home firmly.', 'Complete imperfect': 'Comes home softly, not quite finished.', Incomplete: 'Stops before home, like a question.', Deceptive: 'Heads for home but turns aside at the last moment.', 'Antecedent consequent': 'A question and its answer.', 'Prolonged tonic': 'Stays around home.', 'Prolonged tonic incomplete': 'Stays around home, then stops on a question.',
    'Prolonged tonic complete': 'Stays around home and ends there firmly.', 'Prolonged tonic imperfect': 'Stays around home and ends there softly.', 'Complete modulate': 'Moves to a new home note and settles there.', Consequent: 'Only the answer: short, and it comes home.', 'Complete modulate imperfect': 'Moves to a new home note and settles softly.', 'Incomplete initial': 'Starts away from home and works its way back.',
    'Prolonged dominant': 'Hangs on in tension.', 'Prolonged dominant cadence': 'Hangs on in tension, then lets it go.', 'Complete plagial': 'Comes home gently, like an “amen”.', 'Chromatic transition incomplete': 'Slides in half steps and stops on a question.', 'Chromatic transition complete': 'Slides in half steps, then comes home.', 'Chromatic transition modulate': 'Slides in half steps into a new home note.',
    'Chromatic transition tonicize': 'Slides in half steps to visit another home note.', 'Complete tonicize': 'Visits another home note and settles there for a moment.', 'Complete tonicize imperfect': 'Visits another home note, softly.', 'Complete lengthen final tonic': 'Comes home and stays there a while.', 'Complete lengthen cadence dominant': 'Holds the suspense, then comes home.',
    'Incomplete no dominant': 'Stops early, without any tension building up.', 'Chromatic oscillation': 'Sways back and forth in half steps.',
  },
};

export function amOptionWords(list: string, value: number, label: string): string | undefined {
  if (list === 'program') return soundWords(value);
  if (list === 'drum') return drumWords(value);
  return list === 'e4' ? phraseShape(label) : ENUMS[list]?.[label];
}
export const amChoices = (list: string): Choice[] => (amSchema.enums[list] ?? []).map(([value, label]) => ({ value, label, about: amOptionWords(list, value, label), group: list === 'program' ? GM_GROUPS[value >> 3] : undefined }));
export const amChoiceKeys = ENUMS;

/** Everything a menu needs to offer the options of one knob, whatever kind of list it is. */
export function menuOf(type: string, key: string, def: ParamDef): Choice[] {
  if (def.kind === 'program') return GM.map((label, value) => ({ value, label, about: soundWords(value), group: GM_GROUPS[value >> 3] }));
  if (def.kind === 'drum') return Object.entries(DRUMS).map(([d, label]) => ({ value: +d, label, about: drumWords(+d) }));
  const list = choicesOf(type, key, def);
  // These two lists name settings, so they borrow the words of each setting.
  if (key === 'what' && (type === 'am-setting' || type === 'am-seed')) for (const c of list) c.about = amWords(String(c.value))?.[0];
  return list;
}
