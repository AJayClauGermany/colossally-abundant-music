/**
 * Every Abundant Music setting in plain words, with what it moves in the song. The words describe what you hear;
 * the numbers in impact.json were measured by changing one setting at a time and comparing the finished songs.
 */
import type { Words } from '../help';
import { amProps, amSchema, type AmProp } from './settings';
import impactJson from './impact.json';

const impact = impactJson as Record<string, string>;
export const AM_PARTS = ['Melody', 'Inner parts', 'Bass', 'Drums', 'Chords', 'Speed', 'Song order', 'Sound'];

type Help = { text: string; ends?: [string, string]; tryIt?: string };
const h = (text: string, low?: string, high?: string, tryIt?: string): Help => ({ text, ...(low ? { ends: [low, high!] } : {}), ...(tryIt ? { tryIt } : {}) });

const LINES = { melody: 'melody', bass: 'bass', inner1: 'busier inner part', inner2: 'slower inner part', percussion: 'drums' } as const;
const FAMILY = { electronic: 'electronic', electric: 'electric', acoustic: 'acoustic' } as const;

const HELP: Record<string, Help> = {
  // Structure seeds
  scaleSeed: h('Picks the home note and whether the song is bright or sad.', '', '', 'Roll this one alone to hear the same song in a different mood.'),
  tsSeed: h('Picks how many beats are in a bar: 2, 3 or 4.'),
  introSeed: h('Decides whether there is an opening, and what it sounds like.'),
  endSeed: h('Decides whether there is a proper ending, and what it sounds like.'),
  renderAmountSeed: h('Decides how full each section is: which parts are playing hard and which hold back.'),
  modulationSeed: h('Meant to choose where the song moves to a new home note.'),
  tonicizationSeed: h('Chooses short visits to another home note before coming back.'),
  songStructureSeed: h('Decides the order of verses, choruses and bridges.', '', '', 'One of the biggest changes a single seed can make.'),
  tempoSeed: h('Picks the speed. Faster songs also change chords less often, so some notes move too.'),
  glueSeed: h('Decides on the short linking passages between sections.'),
  phraseGroupSeed: h('Picks the shape of the chord phrases: complete, question and answer, or a surprise turn.'),
  phraseGroupSimilaritySeed: h('Decides which phrases inside a section sound alike.'),
  groupSimilaritySeed: h('Decides how closely a verse resembles the last verse.'),
  groupDifferenceSeed: h('Decides in which ways a verse and a chorus differ.'),

  // Content seeds
  instrumentTypeSeed: h('Picks the kind of band: electronic, electric or acoustic. No notes change.'),
  melodyMotifSeed: h('Invents the small ideas the melody is built from.', '', '', 'Roll this if you like the song but not the tune.'),
  melodyMotifRythmSeed: h('Invents the rhythms the melody uses.'),
  melodyMotifEmbellishConnectSeed: h('Picks the little passing notes that join the melody together.'),
  bassMotifSeed: h('Invents the small ideas the bass is built from.'),
  bassMotifRythmSeed: h('Invents the rhythms the bass uses.', '', '', 'A quick way to a new groove under the same tune.'),
  bassMotifEmbellishConnectSeed: h('Picks the passing notes between bass notes. Not every song uses them.'),
  harmonyMotifSeed: h('Invents the patterns the inner parts play around the chords.'),
  harmonyMotifRythmSeed: h('Invents the rhythms of the inner parts.'),
  harmonyMotifEmbellishConnectSeed: h('Picks the passing notes inside the inner parts.'),
  percussionMotifSeed: h('Invents the drum beats.', '', '', 'Roll this alone for a new drummer in the same band.'),
  percussionFillMotifSeed: h('Invents the drum fills. You only hear it in songs that have fills.'),
  percussionInstrumentSeed: h('Picks which drums and cymbals are in the kit.'),
  percussionFillInstrumentSeed: h('Picks which drums play the fills. You only hear it in songs that have fills.'),
  percussionMotifRythmSeed: h('Decides where the drum hits land.'),
  percussionFillMotifRythmSeed: h('Decides where the hits of a drum fill land. You only hear it in songs that have fills.'),
  melodyShapeSeed: h('Draws the path of the melody: where it climbs and where it falls. The inner parts follow along.'),
  bassShapeSeed: h('Draws the path of the bass. Upper parts shift a little to keep out of its way.'),
  harmonyRythmSeed: h('Decides when the chords change. Every part follows the chords, so everything shifts.'),
  melodyMotifDistributionSeed: h('Decides which idea the melody plays in which bar.'),
  inner1MotifDistributionSeed: h('Decides which bars the busier inner part shares ideas with the melody.'),
  inner2MotifDistributionSeed: h('Meant to arrange ideas for the slower inner part.'),
  bassMotifDistributionSeed: h('Decides which idea the bass plays in which bar.'),
  percussionMotifDistributionSeed: h('Decides which beat the drums play in which bar.'),
  percussionFillMotifDistributionSeed: h('Decides where the drum fills go.'),
  melodyHarmonyPunctationSeed: h('Decides where the melody pauses to breathe with the chords.'),
  innerHarmonyPunctationSeed: h('Decides where the inner parts pause with the chords.'),
  harmonySeed: h('Picks the chords themselves.', '', '', 'Same rhythm and shape, different feeling.'),
  channelDistributionSeed: h('Meant to share parts out between instruments.'),
  tempoChangeSeed: h('Decides on small changes of speed along the way, such as slowing down at the end.'),
  effectChangeSeed: h('Decides how the sound opens, closes and moves from side to side while the notes stay the same.'),
  suspendSeed: h('Picks notes that hang on while the chord moves, then settle.'),

  // Parameters
  minorScaleLikelihood: h('How often songs come out sad or serious.', 'never sad', 'mostly sad', 'Set the major one to 0 to hear only minor songs.'),
  majorScaleLikelihood: h('How often songs come out bright.', 'never bright', 'mostly bright'),
  timeSignature2Likelihood: h('How often songs count to two, like a march.', 'never', 'mostly'),
  timeSignature3Likelihood: h('How often songs count to three, like a waltz.', 'never', 'mostly', 'Set this to 10 and any seed can turn into a waltz.'),
  timeSignature4Likelihood: h('How often songs count to four, like most pop.', 'never', 'mostly'),
  electronicLikelihood: h('How often the band is electronic. Notes stay the same.', 'never', 'mostly'),
  electricLikelihood: h('How often the band is electric, with guitars and organs. Notes stay the same.', 'never', 'mostly'),
  acousticLikelihood: h('How often the band is acoustic, with pianos and strings. Notes stay the same.', 'never', 'mostly'),
  strictBuildSongStructureLikelihoodMultiplier: h('How often a song adds one layer at a time, in strict order.', 'never', 'often'),
  buildSongStructureLikelihoodMultiplier: h('How often a song grows fuller from start to finish.', 'never', 'often'),
  verseChorusSongStructureLikelihoodMultiplier: h('How often a song swaps between verse and chorus.', 'never', 'often'),
  verseChorusBridgeSongStructureLikelihoodMultiplier: h('How often a song has verse, chorus and one contrasting section.', 'never', 'often'),
  noMelodyPartSongStructureLikelihoodMultiplier: h('How often a song has a stretch where the melody rests.', 'always a tune', 'room to breathe'),
  percussionFillProbabilities: h('How often the drums play a flourish before a new section.', 'steady beat', 'lots of fills'),
  raiseLeadingInMinorProbabilities: h('In sad songs, how often one note is raised to pull harder towards home.', 'mellow', 'dramatic'),
  tonicizeLikelihoodMultipliers: h('How often the chords visit another home note for a moment.', 'stays home', 'keeps travelling', 'Use 5 for a song that keeps turning corners.'),
  modulateLikelihoodMultiplier: h('How often the song moves to a new home note and stays a while.', 'one home', 'moves house'),
  simpleMixtureLikelihoods: h('How often a bright song borrows a sad chord, or the other way round.', 'pure', 'bittersweet'),
  sus2ChordsLikelihoods: h('Meant to add open, unsettled chords.'),
  sus4ChordsLikelihoods: h('How often a chord hangs unsettled before it resolves.', 'settled', 'full of longing'),
  neighbourChordsLikelihoods: h('How often a chord steps next door and comes back.', 'plain', 'more movement'),
  passingChordsLikelihoods: h('How often an extra chord is slipped in between two others.', 'plain', 'smooth walks'),
  allInstrumentsDifferentProbability: h('How often a part changes instrument from one idea to the next.', 'one sound per part', 'a new sound each time'),
  adaptHarmonyRythmToTempo: h('Fast songs change chords less often, so they do not feel rushed.', 'off: same at any speed', 'on: suits the speed'),
  adaptHarmonyRythmToTimeSignature: h('Chord changes suit how many beats are in a bar.', 'off: any mix', 'on: suits the bar'),
  adaptSuspensionToTempo: h('Fast songs use fewer held-over notes.', 'off: same at any speed', 'on: fewer when fast'),
  adaptMotifRythmsToTempo: h('Meant to make rhythms simpler in fast songs.'),
  filterFEffectsProbMultiplier: h('How often an instrument slowly opens and closes, like a hand over a speaker.', 'still', 'always moving'),
  filterBWEffectsProbMultiplier: h('How often that open and close effect becomes sharper or softer over time.', 'still', 'always moving'),
  panEffectsProbMultiplier: h('How often an instrument drifts between left and right.', 'stays put', 'wanders'),
  oddHarmonyRythmProbability: h('How often phrases last an unusual number of bars.', 'even and tidy', 'lopsided', 'Set it to 1 for songs that keep catching you out.'),
  melodyShareProbabilities: h('How often the inner part joins in with the melody’s ideas.', 'melody alone', 'they talk together'),
  endSongTempoChangeProbability: h('How often the song slows down to finish.', 'stops dead', 'always winds down'),
  endPhraseGroupTempoChangeProbabilities: h('How often each section eases off at its end.', 'steady', 'breathes every time', 'Use 1 for a solo-pianist feel.'),
  adaptTempoToRenderAmount: h('Full sections play a little faster than quiet ones.', 'off: one speed', 'on: speeds up when full'),
  tempoAdaptBias: h('How much faster full sections play.', 'barely', 'clearly faster'),
  tempoAdaptRandomMultiplier: h('How much that extra speed varies from song to song.', 'always alike', 'unpredictable'),
  useNaturalTempoChanges: h('Speed changes glide instead of jumping in steps.', 'off: in steps', 'on: smooth'),
  voiceLineSuspensionProbabilities: h('How often a note hangs on after the chord has changed, then slides into place.', 'neat', 'aching'),
  songIntroProbability: h('How often there is an opening before the first section.', 'straight in', 'always an intro'),
  songEndProbability: h('How often there is a closing passage.', 'just ends', 'always an ending'),
  withinPhraseGroupSimilarRandomFraction: h('How much the likeness of phrases varies from section to section.', 'always alike', 'hard to predict'),
  withinPhraseGroupSimilarBias: h('How alike the phrases inside one section are.', 'always new', 'sticks to one idea'),
  samePhraseGroupIndexSimilarRandomFraction: h('How much the likeness of verses varies.', 'always alike', 'hard to predict'),
  samePhraseGroupIndexSimilarBias: h('How much verse two resembles verse one.', 'a new song each time', 'nearly identical'),
  differentPhraseGroupIndexDifferentRandomFraction: h('How much the contrast between sections varies.', 'always alike', 'hard to predict'),
  differentPhraseGroupIndexDifferentBias: h('How much a chorus stands out from a verse.', 'one long mood', 'strong contrast'),
  prefixGlueProbabilityMultiplier: h('How often a short passage leads into a section.', 'straight in', 'as designed'),
  postfixGlueProbabilityMultiplier: h('How often a short passage follows a section.', 'straight on', 'as designed'),
  useMaxHarmonyElementLength: h('Keeps a single chord from lasting too long.', 'off: long chords allowed', 'on: keeps moving'),
  prolongStaticLikelihoods: h('How often extra time is spent on the calm opening of a phrase.', 'gets going', 'takes its time'),
  prolongDynamicLikelihoods: h('How often extra time is spent on the moving middle of a phrase.', 'short middle', 'long journey'),
  prolongDominantCadenceLikelihoods: h('How often extra time is spent on the tense chord before home.', 'quick release', 'makes you wait'),
  prolongTonicCadenceLikelihoods: h('How often extra time is spent resting at home.', 'moves on', 'settles down'),
  prolongHarmonyPartBiases: h('How much longer the chosen part of a phrase gets, in percent.', 'even phrases', 'stretched'),
  prolongHarmonyPartRandomFractions: h('How much that stretching varies, in percent.', 'always alike', 'hard to predict'),

  // Domains
  tempoRange: h('The slowest and fastest speed the seed may choose, in beats per minute.', 'calm', 'racing', 'Use 60 70 for ballads or 150 170 for dancing.'),
  overwriteSongPartStructureRndInfos: h('Uses your own list of song orders, below, instead of the built-in ones. Nothing happens until that list has something in it.'),
  songPartStructureRndInfos: h('Your own song orders for the seed to choose from. Turn on the switch above to use them.'),
  phraseGroupTypes: h('Shapes a chord phrase may take, and how likely each one is. Some come home, some leave you waiting, some move to a new home note.'),
  modulatePhraseGroupTypes: h('Shapes a phrase may take when the song moves to a new home note. Only matters in songs that do.'),
  majorDeceptiveRootRndInfos: h('In bright songs, where a phrase lands when it tricks you instead of coming home.'),
  minorDeceptiveRootRndInfos: h('In sad songs, where a phrase lands when it tricks you instead of coming home. Rarely heard.'),
  introGroupTypes: h('Shapes the opening may take.'),
  endGroupTypes: h('Shapes the ending may take.'),
  glueGroupTypes: h('Shapes the short linking passages may take.'),
  majorModulationTargetInfos: h('In bright songs, which new home notes the song may move to.'),
  minorModulationTargetInfos: h('In sad songs, which new home notes the song may move to. Only matters in songs that move.'),
  bassDrumRndInfos: h('Which sounds may be the low thump.'),
  snareRndInfos: h('Which sounds may be the sharp crack.'),
  crashRndInfos: h('Which cymbals may crash.'),
  rideRndInfos: h('Which sounds may keep the steady ticking.', '', '', 'Leave just one, such as a tambourine, for a very different feel.'),

  // Details
  setScaleBaseNote: h('Fixes the home note instead of letting the seed pick it.', 'off: seed picks', 'on: the note below'),
  scaleBaseNote: h('The home note. 60 is the middle of a piano, and each step is one key. Turn on the switch above to use it.', 'deeper', 'higher'),
  overwriteSongPartStructure: h('Uses your own running order, below, instead of the seed’s. With an empty list you only hear the opening and the ending.', 'off: seed decides', 'on: your order'),
  songPartStructure: h('Your running order, one entry per section. Turn on the switch above to use it.'),
  songPartTypeOverrideInfos: h('Pins things down for one kind of section, such as every chorus.'),
  harmonyRythmMeasureCountOverrides: h('How many bars each run of chords takes.', 'short song, chords race', 'long and roomy'),
  harmonyRythmNoteCountOverrides: h('How often the chords change.'),
  harmonyRythmDensityCurveAmplitudeOverrides: h('How uneven the chord changes are: rushed here, slow there.', 'even', 'uneven'),
  harmonyRythmDensityCurveFrequencyOverrides: h('How many times the chord changes speed up and slow down in a phrase.', 'one long wave', 'many small ones'),
  melodyMotifRythmNoteCountOverrides: h('How many notes the melody’s ideas have.', 'few, long notes', 'many quick notes', 'Use 0.5 and then 2.'),
  bassMotifRythmNoteCountOverrides: h('How many notes the bass’s ideas have.', 'few, long notes', 'many quick notes'),
  percussionFillMotifIndicesOverride: h('Chooses which drum fills are used, by number.'),
  addBassDrumsOverride: h('Whether each beat has a low thump. 1 is yes, 0 is no.'),
  addSnareDrumsOverride: h('Whether each beat has a sharp crack. 1 is yes, 0 is no.'),
  addCrashDrumsOverride: h('Whether each beat has a crash cymbal. 1 is yes, 0 is no.'),
  addRideDrumsOverride: h('Whether each beat has a steady ticking. 1 is yes, 0 is no.'),
  overrideBassDrumNote: h('Uses the low drum chosen below.', 'off: seed picks', 'on: your choice'),
  bassDrumNote: h('The sound of the low thump. Turn on the switch above to use it.'),
  overrideSnareDrumNote: h('Uses the snare chosen below.', 'off: seed picks', 'on: your choice'),
  snareDrumNote: h('The sound of the sharp crack. Turn on the switch above to use it.'),
  overrideCrashDrumNote: h('Uses the crash chosen below.', 'off: seed picks', 'on: your choice'),
  crashDrumNote: h('The sound of the crash. Turn on the switch above to use it.'),
  overrideRideDrumNotes: h('Uses the ticking sounds chosen below.', 'off: seed picks', 'on: your choice'),
  rideDrumNotes: h('The sounds that keep the steady ticking, by drum number. Turn on the switch above to use them.'),
  harmonyElements: h('Your own chord sequences. A section only plays one if you point it there. It is easier to plug chords into the node instead.'),
  customMelodyCurveInfos: h('Your own paths for the melody. It is easier to plug a drawing into the node instead.'),
  customBassCurveInfos: h('Your own paths for the bass. It is easier to plug a drawing into the node instead.'),

  // Export
  exportVolume: h('Was for the original’s MIDI file. This site always saves the loudness.'),
  exportEffects: h('Was for the original’s MIDI file. This site always saves the effects.'),
  mergeChannels: h('Plays each part on a single instrument instead of switching between several.', 'off: several sounds', 'on: one sound per part'),
  exportChordsToNewChannel: h('Was for the original’s MIDI file. To get the chords here, use “Take it apart”.'),
  percussionVolumeMultiplier: h('How loud the drums are.', 'silent', 'loud'),
  percussionReverbSend: h('How much room you hear around the drums.', 'dry', 'far away'),
  percussionChorusSend: h('How much shimmer the drums have.', 'clean', 'shimmering'),
};

/** Settings that come in families, one per part or kind of band. */
function family(p: string): Help | undefined {
  let m = p.match(/^(melody|bass|inner1|inner2)InstrumentSeed$/);
  if (m) return h(`Picks the instruments for the ${LINES[m[1] as 'melody']}. No notes change.`);
  m = p.match(/^(melody|bass)MotifZone1(.+)$/);
  if (m) {
    const who = LINES[m[1] as 'melody'];
    const as = (what: string) => h(`One rhythm the special stretch of the ${who} may use: ${what}.`, 'never', 'often');
    return {
      Probabilities: h(`How often a stretch of the ${who} gets a special rhythm, such as a skip or a gallop.`, 'plain', 'lilting'),
      TripletLikelihoods: as('three even notes in the time of two, which rolls along'),
      DotFirstLikelihoods: as('long then short, like a skip'),
      DotSecondLikelihoods: as('short then long, like a hiccup'),
      DotNormalDotLikelihoods: as('long, short, long'),
      NormalDotDotLikelihoods: as('short, long, long'),
      DotDotNormalLikelihoods: as('long, long, short, a classic Latin feel'),
      StartPosRanges: h(`The earliest and latest point where the special stretch may start, from 0 to 1 along the ${who}’s idea.`),
      EndPosRanges: h(`Used with the start to place the special stretch, from 0 to 1 along the ${who}’s idea.`),
      StartEnds: h(`Fixes exactly where the special stretch starts and ends, from 0 to 1 along the ${who}’s idea.`),
    }[m[2]];
  }
  m = p.match(/^(melody|bass)MotifRythmCountIncrease(.+)$/);
  if (m) {
    const who = LINES[m[1] as 'melody'];
    return m[2] === 'PerIndex'
      ? h(`How much busier each new idea of the ${who} is than the one before.`, 'all calm', 'quickly gets busy', 'One of the easiest ways to make a song livelier or calmer.')
      : h(`How many notes the ${who}’s first ideas start out with, as a lowest and highest amount.`, 'few, long notes', 'many quick notes');
  }
  m = p.match(/^(melody|bass)Shape(Amp|Bias)Ranges$/);
  if (m) {
    const who = LINES[m[1] as 'melody'];
    return m[2] === 'Amp'
      ? h(`How far the ${who} swings up and down, as a lowest and highest amount in piano keys.`, 'stays level', 'big swings')
      : h(`How high the ${who} sits, as a lowest and highest note. 60 is the middle of a piano.`, 'deep', 'high', m[1] === 'melody' ? 'Use 80 86 for a music-box tune.' : undefined);
  }
  m = p.match(/^(electronic|electric|acoustic)(Melody|InnerFast|InnerSlow|Bass)InstrInfos$/);
  if (m) {
    const who = { Melody: LINES.melody, InnerFast: LINES.inner1, InnerSlow: LINES.inner2, Bass: LINES.bass }[m[2]];
    return h(`Which instruments may play the ${who} in an ${FAMILY[m[1] as 'electric']} band, and how likely each one is.`);
  }
  m = p.match(/^overwrite(Melody|Inner1|Inner2|Bass)Instruments$/);
  if (m) return h(`Uses the instruments you list below for the ${LINES[m[1].toLowerCase() as 'melody']}.`, 'off: seed picks', 'on: your list');
  m = p.match(/^(melody|inner1|inner2|bass)Instruments$/);
  if (m) return h(`The instruments for the ${LINES[m[1] as 'melody']}, by number, starting at 0 for piano. Turn on the switch above to use them.`);
  m = p.match(/^(melody|inner1|inner2|bass)(VolumeMultipliers|ReverbSends|ChorusSends)$/);
  if (m) {
    const who = LINES[m[1] as 'melody'];
    return { VolumeMultipliers: h(`How loud the ${who} is.`, 'silent', 'full'), ReverbSends: h(`How much room you hear around the ${who}.`, 'close and dry', 'far away'), ChorusSends: h(`How much shimmer the ${who} has.`, 'clean', 'shimmering') }[m[2]];
  }
  // The song prepares several versions of everything, and these seeds say which section uses which.
  if (p.endsWith('IndicesSeed')) {
    const what = INDICES[p.slice(0, -'IndicesSeed'.length)];
    if (what) return h(`The song prepares several ${what}. This picks which section gets which one.`);
  }
}
const INDICES: Record<string, string> = {
  melodyShape: 'paths for the melody', bassShape: 'paths for the bass', harmony: 'chord plans', harmonyRythm: 'timings for the chord changes', suspend: 'patterns of held-over notes',
  melodyChannelDistribution: 'ways to share the melody between its instruments', inner1ChannelDistribution: 'ways to share the busier inner part between its instruments', inner2ChannelDistribution: 'ways to share the slower inner part between its instruments', bassChannelDistribution: 'ways to share the bass between its instruments',
  melodyMotifDistribution: 'orders for the melody’s ideas', inner1MotifDistribution: 'orders for the busier inner part’s ideas', inner2MotifDistribution: 'orders for the slower inner part’s ideas', bassMotifDistribution: 'orders for the bass’s ideas',
  percussionMotifDistribution: 'orders for the drum beats', percussionFillMotifDistribution: 'places for the drum fills', harmonyExtra: 'flavours of chord', renderAmount: 'levels of fullness', tempo: 'speeds', sequentialTempoChange: 'changes of speed', parallelTempoChange: 'overlapping changes of speed',
  sequentialMelodyEffectChange: 'sound movements for the melody', sequentialInner1EffectChange: 'sound movements for the busier inner part', sequentialInner2EffectChange: 'sound movements for the slower inner part', sequentialBassEffectChange: 'sound movements for the bass', sequentialPercussionEffectChange: 'sound movements for the drums',
};

/** Knobs inside the lists, such as one entry of a song order. */
const ITEM: Record<string, string> = {
  data: 'The choice this entry stands for.',
  likelihood: 'How often this one is picked compared with the others. 2 is twice as often as 1, and 0 is never.',
  active: 'Untick to leave this one out without deleting it.',
  partType: 'Which kind of section this is about.',
  strength: 'How full and intense this section is.',
  prefixProbsOverride: 'How likely a short lead-in before this section is, from 0 to 1.',
  postfixProbsOverride: 'How likely a short passage after this section is, from 0 to 1.',
  harmonyRythmCountOverrides: 'How many chords this section gets.',
  harmonyTotalLengthOverrides: 'How long this section’s chords last altogether.',
  scaleBaseNote: 'The home note. 60 is the middle of a piano.',
  scaleType: 'Bright (major) or sad (minor).',
  phraseGroupType: 'The shape of the chord phrases. “Complete” comes home, “Antecedent consequent” asks and answers.',
  phraseType: 'The shape of this phrase. “Complete” comes home, “Incomplete” leaves you waiting.',
  customPhraseTypes: 'Your own series of phrase shapes, by number.',
  harmonyElementIndices: 'Which of your own chord sequences to play here, by number.',
  customMelodyCurveIndices: 'Which of your own melody paths to follow here, by number.',
  customBassCurveIndices: 'Which of your own bass paths to follow here, by number.',
  extraMelodyRenderElementIndices: 'Extra tunes to play on top here, by number.',
  sameGroupIndexSames: 'What must stay the same when this kind of section returns, by number.',
  sameGroupIndexDifferents: 'What must change when this kind of section returns, by number.',
  majorDeceptiveRoot: 'In bright songs, the chord it lands on when it tricks you.',
  minorDeceptiveRoot: 'In sad songs, the chord it lands on when it tricks you.',
  raiseLeadingTone: 'In sad songs, raises one note so it pulls harder towards home.',
  seed: 'The dice for the details of this phrase.',
  harmonyLengthMode: 'How the length of the chords is worked out.',
  count: 'How many chords there are.',
  lengthPattern: 'How long the chords last, one number each. Starts over when it runs out.',
  totalLength: 'How long all the chords last together.',
  setTotalLengthExternally: 'Lets the song decide the length instead.',
  setTsNumeratorExternally: 'Lets the song decide the beats in a bar instead.',
  beatStrengths: 'How heavy each beat is, one number per beat.',
  tsNumerators: 'Beats in a bar.',
  rythmTsNumerator: 'Beats in a bar for the rhythm.',
  chordRoots: 'Which step of the scale each chord is built on. 0 is home, 4 pulls back to it.',
  chordInversions: 'Which note of each chord is at the bottom. 0 is the plain way.',
  chordTypes: 'What kinds of chord are used, by number. 0 is a plain three-note chord.',
  scaleBaseNotes: 'The home notes to use. 60 is the middle of a piano.',
  scaleTypes: 'The scales to use, by number.',
  scaleModes: 'Starts the scale from a different step for another shade.',
  customScales: 'Your own scales, as piano keys counted from the home note.',
  customChords: 'Your own chords, as scale steps counted from the bottom note.',
  voiceLineConstraints: 'Extra rules for how the voices move.',
  chordRootPitchClassConstraints: 'Which chord notes the voice is steered to.',
  chordRootPitchClassConstraintCosts: 'How strongly it is steered.',
  xValues: 'Where the points of the path are, from 0 at the start to 1 at the end.',
  yValues: 'How high each point is, as a note. 60 is the middle of a piano.',
};
const STRETCH: Record<string, string> = { static: 'calm opening', dynamic: 'moving middle', dominantCadence: 'tense chord before home', tonicCadence: 'rest at home' };

function item(p: AmProp): string | undefined {
  const k = p.p;
  if (ITEM[k]) return ITEM[k];
  let m = k.match(/^(major|minor)(Group)?ModulationTarget$/);
  if (m) return `${m[1] === 'major' ? 'In bright songs' : 'In sad songs'}, which new home note ${m[2] ? 'this whole section' : 'the phrase'} moves to.`;
  m = k.match(/^(melody|inner1|inner2|bass|percussion)RenderAmountOverride$/);
  if (m) return `How full the ${LINES[m[1] as 'melody']} is here, from 0 (silent) to 1 (everything).`;
  m = k.match(/^(static|dynamic|dominantCadence|tonicCadence)Harmony(.+)$/);
  if (m) {
    const w = STRETCH[m[1]];
    const r: Record<string, string> = { Length: `How long the ${w} lasts.`, LengthUnit: `What the length of the ${w} is counted in.`, Sus2ChordLikelihood: `How likely open, unsettled chords are in the ${w}.`, Sus4ChordLikelihood: `How likely hanging chords are in the ${w}.`, SimpleMixtureLikelihood: `How likely borrowed chords are in the ${w}.` };
    return r[m[2]];
  }
  m = k.match(/^override(.+)$/);
  if (m) return 'Turn this on to use the choice just below it.';
  m = k.match(/^(.+)IndexOverride$/);
  if (m) return `The song prepares several ${INDICES[m[1]] ?? 'versions of this'}. This fixes which one is used here, by number.`;
  m = k.match(/^(start|end)(.+)$/);
  if (m) return `Different values for the ${m[1] === 'start' ? 'first' : 'last'} chords only.`;
  if (k.endsWith('Indices')) return 'Which entry of the list above each chord uses. Starts over when it runs out.';
  if (k.endsWith('Unit')) return 'What the length is counted in.';
}

const LIKELY = 'Only the comparison counts: 2 is twice as likely as 1, and 0 is never.';
const SEVERAL = 'Several numbers with spaces give different sections different values.';

export interface AmHelp { text: string; ends?: [string, string]; tryIt?: string; more?: string; moves?: [string, number][] }

/** Words for a setting, or for a knob inside one of its lists. */
export function amHelp(p: AmProp): AmHelp | undefined {
  if (amProps.get(p.p) !== p) {
    const text = item(p);
    return text ? { text } : undefined;
  }
  const help = HELP[p.p] ?? family(p.p);
  if (!help) return;
  const code = impact[p.p] ?? '';
  const moves = [...code].map((c, i): [string, number] => [AM_PARTS[i], +c]).filter(([, n]) => n);
  const extra: string[] = [];
  if (code && !moves.length) extra.push('It made no difference in any song we tried, here or in the original.');
  if (/Likelihood/.test(p.p) && !/Multiplier/.test(p.p)) extra.push(LIKELY);
  if (p.t === 9 && !/Range/.test(p.p)) extra.push(SEVERAL);
  if (p.t === 17 && /Infos$|Types$/.test(p.p) && p.i?.[0].endsWith('DataSample')) extra.push('Open the list to change the odds or leave some out.');
  return { ...help, ...(moves.length ? { moves } : {}), ...(extra.length ? { more: extra.join(' ') } : {}) };
}
/** How a setting is found when searching: by its caption, its name, or the words that explain it. */
export const amSearch = (p: AmProp): string => `${p.c} ${p.p} ${amHelp(p)?.text ?? ''}`.toLowerCase();
export const amHelpKeys = Object.keys(HELP);
export const amWords = (name: string): Words | undefined => {
  const p = amProps.get(name);
  const w = p && amHelp(p);
  return w && (w.ends ? [w.text, ...w.ends] : [w.text]);
};
/** Every knob inside the lists, for the test that nothing is left unexplained. */
export const amItemProps = () => Object.values(amSchema.items).flatMap((i) => i.props);
