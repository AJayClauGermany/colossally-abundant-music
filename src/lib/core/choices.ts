/**
 * What every option in every list means. The rule for this file: a name nobody could guess, such as “Alberti”, gets one
 * line that says what you will hear. Checked against the code of each node, and a test fails when one is missing.
 */
import { DRUMS, GM } from './gm';
import type { ParamDef } from './graph';

type Lines = Record<string, string>;

const STEPS: Lines = {
  '1/32': 'Eight to a beat. A blur.', '1/16': 'Four to a beat. Busy, like hi-hats.', '1/8 triplet': 'Three to a beat. A rolling, galloping feel.', '1/8': 'Two to a beat. Easy to tap along with.',
  '1/4': 'One on every beat. Walking pace.', '1/2': 'One every two beats. Calm.', Whole: 'One every four beats. Very slow.',
};
const SCALES: Lines = {
  Major: 'Bright and settled. Most happy songs.', Minor: 'Sad or serious. Most dark songs.', Dorian: 'Minor with some hope in it. Folk, funk and “Scarborough Fair”.', Phrygian: 'Dark and tense, with a Spanish edge.',
  Lydian: 'Brighter than major, as if floating. Film wonder and dreams.', Mixolydian: 'Major with the shine taken off. Rock, blues and bagpipes.', Locrian: 'Restless, with no solid ground under it. The oddest of the seven.',
  'Harmonic minor': 'Minor with one sharp, dramatic step near the top. Classical and gothic.', 'Melodic minor': 'Minor below, major above. Smooth and jazzy.',
  'Major pentatonic': 'Five notes that never clash. Open and cheerful, hard to get wrong.', 'Minor pentatonic': 'Five notes that never clash. The sound of rock and blues solos.', Blues: 'Minor pentatonic with one extra sour note to slide through.',
  'Phrygian dominant': 'Fiery. Flamenco, klezmer and Middle Eastern music.', 'Hungarian minor': 'Two wide, dramatic gaps. Mysterious.', 'Lydian dominant': 'Floating but cheeky. Cartoon themes and jazz.',
  Hirajoshi: 'Five notes from Japanese koto music. Still and a little sad.', 'In (Japanese)': 'Five notes from Japanese court and folk songs. Darker than Hirajoshi.', Pelog: 'Five notes in the spirit of Indonesian gamelan. Shimmering.',
  'Whole tone': 'Six equal steps, so there is no home. Like a dream scene.', Diminished: 'Small and large steps in turn. Suspense.', Chromatic: 'All twelve notes. No key at all, so anything may clash.',
};
const PLANS: Lines = {
  AAAB: 'The same idea three times, then a surprise.', AABA: 'Idea, again, something new, then home. The classic song shape.', ABAB: 'Two ideas take turns. Question, answer, question, answer.', ABAC: 'The same question with a different answer each time.',
  AABB: 'Each idea is said twice before moving on.', AAAA: 'One idea all the way. Hypnotic.', ABCD: 'Always something new. Nothing returns.',
};
const KITS: Lines = { 'Drum kit': 'Kick, snare, hi-hats, toms and cymbals.', 'Hand drums': 'Congas, bongos, shakers and woodblocks. Warm and human.', 'Clicks and bells': 'Woodblocks, claves, cowbell and triangles. Light and dry.' };
const COMMON: Record<string, Lines> = { step: STEPS, scale: SCALES, plan: PLANS, kit: KITS };

const OWN: Record<string, Lines> = {
  'random.shape': {
    Even: 'Every value is equally likely.', 'Bell curve': 'Mostly near the middle, rarely at the ends. Calm.', 'Mostly low': 'Low values, with a rare high one that stands out.', 'Mostly high': 'High values, with a rare low one that stands out.',
    Edges: 'Mostly near the two ends, seldom in between. Big leaps.', 'Coin flips': 'Only the lowest or the highest, nothing between.',
  },
  'wave.shape': {
    Sine: 'A smooth swell, up and down.', Triangle: 'Straight up, straight down.', 'Ramp up': 'Climbs steadily, then drops back at once.', 'Ramp down': 'Starts at the top and falls steadily, then jumps back up.',
    Square: 'Jumps between high and low, with nothing between.', Arch: 'Rises and falls like a hill, with a sharp turn at the bottom.', Valley: 'Falls and rises like a bowl, with a sharp peak at the top.',
  },
  'chaos.map': {
    Logistic: 'Jumpy. Turn “Wildness” down and it falls into a short loop.', Tent: 'Climbs step by step, then is thrown back.', Hénon: 'Hops between a few places, never quite the same way twice.',
    Lorenz: 'Glides in circles, then suddenly switches sides. The “butterfly” weather equation.', Circle: 'Steps evenly round a circle. More “Wildness” makes it stumble.',
  },
  'sequence.which': {
    Counting: '0, 1, 2, 3. A plain staircase.', Fibonacci: '0, 1, 1, 2, 3, 5, 8. Each number is the last two added together.', Primes: '2, 3, 5, 7, 11. Climbs with uneven gaps.', 'Digits of π': '3, 1, 4, 1, 5, 9. Looks random but is always the same.',
    'Digits of e': '2, 7, 1, 8, 2, 8. Looks random but is always the same.', 'Digits of φ': '1, 6, 1, 8, 0, 3. The golden ratio, digit by digit.', Squares: '0, 1, 4, 9, 16. Climbs faster and faster.', Triangular: '0, 1, 3, 6, 10. Climbs, each step one bigger than the last.',
    'Thue–Morse': 'Only 0 and 1, in an order that never settles into a loop. Good for on and off.', 'Bit count': 'Small numbers that slowly build, fall back and build again.', Ruler: '0, 1, 0, 2, 0, 1, 0, 3. Like the marks on a ruler: a rare high one among many low.',
    'Infinity series': 'A melody hidden inside itself: every fourth note is the same tune again. By the composer Per Nørgård.', Recamán: 'Leaps back when it can and forward when it must. Eerie zigzags.', 'Collatz steps': 'How long each number takes to shrink to 1 by a simple rule. Lumpy and unpredictable.',
    "Pascal's triangle": 'Swells from 1 up and back to 1, a little higher every time.',
  },
  'lsystem.preset': {
    'Fibonacci word': 'Two letters in an order that never repeats. Turn “Turtle” off to hear it.', 'Dragon curve': 'Folded paper: small zigzags inside bigger zigzags.', Koch: 'Up, back, down, back, inside itself. Snowflake edges.', Sierpinski: 'Dips and returns, at every size.',
    Plant: 'Branches grow out, then fall back to where they split off.', 'My own': 'Type your own starting letters and rules.',
  },
  'words.as': { 'Letters (a=0)': 'A is 0, B is 1, and so on up to Z.', 'Vowels high': 'Vowels jump up, other letters stay low, so words get a sing-song shape.', 'Word lengths': 'One number per word: how many letters it has.' },
  'combine.op': {
    Add: 'A plus B. B shifts A up or down.', Subtract: 'A minus B.', Multiply: 'A times B. A B of 0 silences, 2 doubles the jumps.', Mix: 'Somewhere between the two. “Mix” says how close to B.', Smaller: 'Whichever is lower at each step.', Larger: 'Whichever is higher at each step.',
    'Take turns': 'One from A, one from B, one from A. Twice as long.', 'One after the other': 'All of A, then all of B.', 'Pick at random': 'Each step comes from A or B by chance.',
  },
  'fitrange.how': { Stretch: 'The lowest number lands on “Lowest”, the highest on “Highest”, the rest between.', 'Cut off': 'Anything too low or too high stops at the edge.', 'Wrap around': 'Off the top, back in at the bottom, like a clock.', 'Bounce back': 'Turns round at the edge, like a ball off a wall.' },
  'reorder.how': {
    Reverse: 'Back to front.', Rotate: 'Starts further along, and the beginning moves to the end.', Sort: 'Lowest to highest. Any mess becomes a climb.', Shuffle: 'The same numbers in a random order.', 'There and back': 'Forwards, then backwards to the start.',
    'Repeat each': 'Every number is said several times before the next.', 'Repeat all': 'The whole list several times.', 'Keep every nth': 'Skips some, so it gets shorter and jumpier.', Differences: 'How far it moved at each step, rather than where it was.',
    'Running total': 'Adds as it goes, so small numbers become a long journey.', Smooth: 'Averages neighbours, so jumps turn into glides.', 'Upside down': 'High becomes low and low becomes high.',
  },
  'automaton.start': { 'One cell': 'A single dot in the middle. Shows the rule’s own shape most clearly.', 'Random cells': 'A random row. Busier, and every seed is different.', 'Every other': 'On, off, on, off. Often gives very regular patterns.' },
  'randomgrid.mirror': { None: 'No mirror.', 'In time': 'The second half is the first half backwards.', 'Up and down': 'High and low mirror each other.', Both: 'Mirrored both ways, like a snowflake.' },
  'gridmath.op': {
    Either: 'A cell is on if it is on in A or in B. Fuller.', Both: 'Only cells that are on in both. Sparser.', 'Only where they differ': 'On in one but not the other. Brings out new patterns.', 'A but not B': 'B cuts holes in A.',
    'Swap filled and empty': 'Notes become rests and rests become notes.', 'Turn sideways': 'Time becomes pitch and pitch becomes time.', 'Reverse time': 'Plays from right to left.', 'Upside down': 'High becomes low.',
  },
  'gridnumbers.how': { 'How many': 'How full each column is.', 'Highest cell': 'Follows the top edge, like a skyline.', 'Lowest cell': 'Follows the bottom edge.', 'As binary': 'Reads each column as one big on and off number. Jumpy.' },
  'numberrhythm.how': {
    'Higher is longer': 'Big numbers become long notes.', 'Higher is shorter': 'Big numbers become quick notes.', 'Number is steps': 'A 3 lasts three steps, a 1 lasts one. 0 is left out.', 'Play if above half': 'Big numbers play, small ones are rests.', 'Higher is louder': 'A steady pulse, where big numbers hit harder.',
  },
  'clave.which': {
    'Son clave 3-2': 'Three hits, then two. The heartbeat of Cuban music.', 'Son clave 2-3': 'The same heartbeat, starting from its second half.', 'Rumba clave': 'Son clave with the third hit held back a moment. More tension.', 'Bossa nova': 'Soft and swaying, from Brazil.',
    Tresillo: 'Three uneven hits, long, long, short. Under a lot of pop and reggaeton.', Cinquillo: 'Five quick hits that roll forward. Cuban.', Habanera: 'The slow, swaying beat of early tango.', Gahu: 'Five hits, with the last one very late. From Ghana.',
    Shiko: 'Five plain, steady hits. From Nigeria.', Soukous: 'Starts like son clave, then squeezes in the last two hits. From the Congo.', 'West African bell': 'Seven hits over twelve quick steps. Rolls along in threes.', Bembé: 'The same seven hits at a slower, wider pace.',
    Fandango: 'The clapping of flamenco: twelve counts with uneven accents.', 'Samba necklace': 'Nine hits that never sit still. Carnival.', 'Money beat': 'One hit on every beat. As plain as it gets.', Gallop: 'Long, short-short, long, short-short. Horses.',
    Charleston: 'Two hits a bar, the second one early. 1920s jazz.', Waltz: 'Three even hits. One, two, three.', Tala: 'Fourteen quick steps instead of sixteen, so it always arrives a little early. Indian music.', 'Morse “music”': 'The word “music” in Morse code.', 'My own': 'Type your own: x plays, a dot rests.',
  },
  'rhythmops.op': {
    Layer: 'Both at once.', 'Fill the gaps': 'Plays only where A is silent, like an answer.', 'Only together': 'Only the hits that A and B share.', 'One after the other': 'A, then B.', 'Hold notes': 'Every hit lasts until the next one.',
    'Twice as fast': 'The same rhythm in half the time.', 'Half as fast': 'The same rhythm, stretched out.', Reverse: 'Plays from the end to the start.',
  },
  'progression.preset': {
    'Four chords': 'The most used four chords in pop. Hopeful.', 'Sad four chords': 'The same four, starting on the sad one.', 'Doo-wop': '1950s slow dances.', Pachelbel: 'The famous Canon. Eight chords walking gently down.', 'Jazz turnaround': 'Smooth, and ready to go round again.',
    'Circle of fifths': 'Each chord falls into the next, like dominoes.', 'Royal road': 'Bittersweet. The sound of Japanese pop and anime.', 'Twelve-bar blues': 'The blues, and most early rock and roll.', 'Minor epic': 'Dark and heroic. Trailers and anthems. Set the scale to minor.', 'Minor ballad': 'A long, sad story that finds its way home. Set the scale to minor.',
    Andalusian: 'Four steps down. Flamenco. Set the scale to minor.', 'Dorian groove': 'Two chords, dark and light. Funk and jams.', 'Lydian float': 'Two bright chords side by side. Weightless.', 'Mixolydian rock': 'Swaggering classic rock.', 'Film wonder': 'Two chords from outside the key, then a triumphant return.',
    'Chromatic drama': 'Slides through unexpected chords. Villains and storms.', 'Gospel climb': 'Warm, keeps leaning into the next chord.', 'Creeping line': 'Bright, brighter, then the third chord turns sad.', 'Two chords': 'Back and forth. Leaves room for everything else.', Drone: 'One chord, forever. Good for calm or for chaos on top.', 'My own': 'Type your own, such as I V vi IV.',
  },
  'chordwalk.perBar': { 'Every 2 bars': 'Slow and spacious.', 'Every bar': 'The usual pace of a song.', 'Twice a bar': 'Restless, always moving.' },
  'chordwalk.end': { Home: 'Comes to rest. Sounds finished.', Tension: 'Stops on the chord that wants to go home. Best for loops.', Anything: 'Ends wherever it happens to be.' },
  'numberchords.kind': { Triads: 'Three notes. Plain and clear.', Sevenths: 'One note more. Soft and jazzy.', Ninths: 'Two notes more. Rich and dreamy.', 'Stacked fourths': 'Wide and modern, neither happy nor sad.', Power: 'Two notes. Strong and open, like rock guitar.' },
  'harmonise.key': { Guess: 'Works out the home note from the melody.' },
  'chordops.speed': { Quarter: 'Every chord lasts four times as long.', Half: 'Every chord lasts twice as long.', Normal: 'As it came in.', Double: 'Chords change twice as fast.' },
  'playchords.style': {
    Held: 'All notes together, held until the chord changes.', Strummed: 'Rolled from low to high very quickly, like a guitar.', 'Open and wide': 'Held, with the notes spread far apart. Airy.', Pulse: 'The whole chord on every beat.', 'Off-beat': 'The whole chord between the beats. Bouncy, like reggae.', Broken: 'One note at a time, rippling.',
  },
  'fitchords.to': { 'Scale notes': 'Any note of the scale is fine. Keeps most of the tune.', 'Chord notes': 'Only notes of the chord. Very safe, less of a tune.', 'Chord on the beat, scale between': 'Safe on the beat, free in between. How most melodies work.' },
  'playnumbers.how': {
    Guess: 'Looks at the numbers and picks one of the others.', Height: '0 is the lowest note, 1 is the highest.', 'Scale steps': '0 is the home note, 1 the next note of the scale, and so on.', 'Chord notes': 'Counts up through the notes of the chord. Always sweet.',
    Semitones: 'Counts every piano key, black and white. Can clash.', 'MIDI notes': 'The number is the piano key itself. 60 is the middle.',
  },
  'playnumbers.each': { 'One per note': 'Each note takes the next number.', 'Stretched over the piece': 'The list is spread over the whole length, so it draws one big shape.', 'Start again every bar': 'Every bar begins from the first number, so it repeats like a riff.' },
  'melody.shape': { Arch: 'Rises, then comes back down. The most natural one to sing.', Rising: 'Climbs through the phrase. Builds hope.', Falling: 'Starts high and sinks. A sigh.', Valley: 'Dips in the middle, ends high.', Wandering: 'Drifts up and down, different in every phrase.' },
  'arp.dir': {
    Up: 'Low to high, then starts again at the bottom.', Down: 'High to low, then starts again at the top.', 'Up and down': 'Climbs, then walks back. Like a wave.', 'Inside out': 'Starts in the middle and reaches further out each time.',
    Alberti: 'Lowest, highest, middle, highest, round and round. The left hand of Mozart’s piano music, named after Domenico Alberti.', Random: 'Any note of the chord, in no order. The seed decides.', 'By numbers': 'Follows the numbers you wire into “Order”. Without any, it goes up.',
  },
  'bass.style': {
    'Long notes': 'One deep note per chord.', 'Root and fifth': 'Rocks between two notes, one every two beats. Country and folk.', 'Rock eighths': 'The same note, twice a beat. Drives forward.', Octaves: 'Low, high, low, high. Disco.', Walking: 'A new note on every beat, strolling to the next chord. Jazz.',
    Syncopated: 'Lands around the beat rather than on it. Pop and funk.', Reggae: 'Leaves the first beat empty, then answers.', 'Follow the rhythm': 'Plays exactly when the wired rhythm does. Without one, once a beat.',
  },
  'bells.where': { Above: 'Always just above the melody. Glitters.', Below: 'Always just below the melody. Warm.', 'Taking turns': 'Above, below, above. Circles the tune.' },
  'counter.style': { Independent: 'A tune of its own, moving when the melody rests.', 'Thirds and sixths': 'Moves along with the melody, like a second singer.', 'Slow notes': 'One long note every two beats, filling in behind.' },
  'scalerun.chord': { Triad: 'Three notes. Plain and clear.', Seventh: 'Four notes. Softer and jazzier.', Power: 'Two notes. Open, leaves the mood to the other parts.', 'Whole scale': 'Every note of the scale counts as part of the chord, so anything goes.' },
  'drumbeat.style': {
    Rock: 'Kick, snare on two and four, steady hi-hats.', Pop: 'Like rock, but lighter, with busier hi-hats.', 'Four on the floor': 'A kick on every beat. House, disco and techno.', 'Hip-hop': 'Heavy and laid back, with soft extra snare taps.', Trap: 'Rattling hi-hats over one big clap in the middle of the bar.',
    Funk: 'Tight and busy, full of quiet snare taps.', 'Bossa nova': 'Soft kick and a swaying stick click. Brazil.', Reggae: 'Nothing on the first beat, one heavy hit in the middle of the bar.', 'Jazz swing': 'A ride cymbal going “ting, ting-a-ting”.', 'Drum and bass': 'Broken and urgent. Set the tempo near 170.',
    Waltz: 'Boom, chick, chick. Three beats to the bar.', Samba: 'Shakers and drums in constant motion. Carnival.', March: 'Left, right, with rolling snares.', Tribal: 'Toms, bongos and shakers, no snare.', Ambient: 'A cymbal here, a triangle there. Hardly a beat at all.', Breakbeat: 'A chopped-up funk break. The root of hip-hop and jungle.',
  },
  'drumbeat.fills': { Never: 'The beat never breaks.', '2 bars': 'A flourish every other bar. Restless.', '4 bars': 'A flourish at the end of each phrase. The usual.', '8 bars': 'Long steady stretches, then a flourish.' },
  'drumgrid.only': { 'When a cell turns on': 'A long filled stretch gives one hit, at its start. Cleaner.', 'Every filled cell': 'Every filled cell is a hit. Dense, with rolls.' },
  'flip.speed': { '¼×': 'Four times slower.', '½×': 'Half speed.', '⅔×': 'A third slower. Lines up with the original every so often.', '¾×': 'A quarter slower. Slides against the original.', '1×': 'As it came in.', '1½×': 'Three notes in the time of two.', '2×': 'Double speed.', '3×': 'Three times faster.', '4×': 'Four times faster. Turns a tune into a flurry.' },
  'human.grid': { Eighths: 'A slow swing you can hear clearly. Jazz and shuffle.', Sixteenths: 'A quick, subtle swing. Hip-hop and house.' },
  'thin.only': { 'Any note': 'No preference. Only “Keep” decides.', 'Top line': 'The highest note at each moment, usually the tune.', 'Bottom line': 'The lowest note at each moment, the bass.', 'On the beat': 'Notes that start on a beat. Solid.', 'Off the beat': 'Notes that start between beats. Skippy.', 'Long notes': 'The longer half of the notes.', 'Short notes': 'The shorter half of the notes.' },
  'snap.grid': { 'Leave alone': 'Timing stays as it is.', ...STEPS },
  'snap.length': { 'As is': 'Lengths stay as they are.', Short: 'Little taps. Bouncy.', Half: 'Half as long, with air between the notes.', 'Until the next note': 'Joined up, with no gaps.', 'Very long': 'Notes ring over each other, like a held pedal.' },
  'ornament.kind': {
    Mixture: 'A bit of everything except thirds.', 'Grace notes': 'A tiny note just before the real one. A little flick.', Trills: 'Flutters quickly between two neighbours. Long notes only.', Turns: 'Circles the note: up, back, down, back.', 'Passing notes': 'Fills a jump with a step on the way.', Octaves: 'Adds the same note an octave away. Bigger.', Thirds: 'Adds a second singer just below.',
  },
  'breed.how': { 'Bar by bar': 'Each bar comes whole from A or from B.', 'Pitches of one, rhythm of the other': 'One lends its notes, the other its timing.', 'Note by note': 'Every note is drawn from A or B. Very mixed.', Gradually: 'Starts mostly as A and ends mostly as B.' },
  'gate.how': { 'Chop with the rhythm': 'Long notes are cut into pieces by the rhythm. A stutter.', 'Only notes that start on it': 'Keeps notes that land with a hit.', 'Only notes that miss it': 'Keeps notes that land between the hits.' },
  'layer.len': { Longest: 'Goes on until the longest part is done.', Shortest: 'Stops when the shortest part is done.' },
  'randomsound.from': {
    'Anything musical': 'All instruments, without the sound effects.', Acoustic: 'Instruments you could pick up and play.', Electronic: 'Synths and electric keyboards.', Soft: 'Gentle sounds only. Good for calm pieces.', Piano: 'Pianos, harpsichord and clavinet.', 'Mallets and bells': 'Things you strike: bells, marimba, music box.', Organ: 'Organs, accordions and harmonica.',
    Guitar: 'From nylon strings to distortion.', Bass: 'Low guitars and synth basses.', Strings: 'Single strings, harp and timpani.', Ensemble: 'String sections and choirs.', Brass: 'Trumpets, horns and trombones.', Reed: 'Saxophones, oboe and clarinet.', Pipe: 'Flutes, whistles and pan pipes.', 'Synth lead': 'Bright electronic solo sounds.',
    'Synth pad': 'Slow, wide electronic washes.', 'Synth effects': 'Atmospheres and odd textures.', World: 'Sitar, banjo, koto, kalimba and more.', Percussive: 'Steel drums, woodblocks and big drums.', 'Sound effects': 'Birds, sea, telephones. Hardly music.',
  },
  'motion.what': { Filter: 'From muffled to bright, like opening a door.', 'Left and right': 'Drifts between your speakers.', 'Filter sharpness': 'Adds a whistling edge to the filter.' },
  'output.length': { 'Longest part': 'Plays until the longest part is done. Shorter ones loop.', Chords: 'Stops when the wired chords run out.' },
  'am-seeds.what': {
    Melody: 'A new tune over the same chords, bass and drums.', Harmony: 'New chords. Every part follows them, so a lot moves.', Bass: 'A new bassline under the same song.', 'Inner voices': 'New patterns for the parts between tune and bass.', Drums: 'A new drummer in the same band.', Instruments: 'The same notes, played by other instruments.',
    Structure: 'A new order of sections, with a new way of building up.', 'Key and scale': 'A new home note and mood. Bars may count differently too.', Tempo: 'A new speed.', Effects: 'New movement in the sound. The notes stay the same.',
  },
  'am-basics.scale': { Either: 'The seed decides.', Major: 'Bright.', Minor: 'Sad or serious.' },
  'am-basics.key': { Any: 'The seed decides.' },
  'am-basics.meter': { Any: 'The seed decides.', '2': 'One, two. A march.', '3': 'One, two, three. A waltz.', '4': 'One, two, three, four. Most pop.' },
  'am-basics.band': { Any: 'The seed decides.', Acoustic: 'Instruments you could pick up and play.', Electric: 'Electric guitars, basses and keyboards.', Electronic: 'Synths.' },
};

/** A line per instrument, in the order of the list. */
const SOUNDS = `Full and clear, from soft to thunder.|The same piano with a harder edge.|A stage piano, thinner and more electric.|An old saloon piano, slightly out of tune.|Mellow and bell-like. Soul and lo-fi.|Glassy 1980s ballad keys.|Plucky and old. Baroque music.|Snappy, funky plucked keys.
Tiny, sweet bells. The Sugar Plum Fairy.|Bright metal bars. Sparkles on top.|Wind-up lullaby.|Soft metal bars with a shimmer. Late-night jazz.|Warm wooden bars.|Hard, dry wooden bars. Skeletons.|Church bells and clock towers.|Hammered strings. Folk and dreams.
Smooth and round. Gospel and jazz.|The same organ with a click at the start.|Growling, for loud songs.|Huge pipes in a stone hall.|A small, wheezy foot-pumped organ.|Squeezebox. French cafés.|Blues and campfires.|A sadder, reedier squeezebox.
Soft and round. Classical and bossa nova.|Bright strumming.|Mellow and dark.|Clean electric, ringing.|Damped strings, short and ticking.|Warm crunch.|Heavy and buzzing. Metal.|Glassy, ringing dots.
Big wooden bass, plucked. Jazz.|Round electric bass. Fits almost anything.|Sharper attack. Rock.|Sliding and singing.|Popping and funky.|Snappier still.|Thick and electronic.|Rounder and deeper.
High, singing strings.|Darker and warmer than a violin.|Rich, like a human voice.|Deep, bowed.|Nervous, shivering strings. Suspense.|Plucked with a finger. Sneaky.|Rippling, heavenly.|Big tuned kettledrums.
A whole string section.|The same, fading in gently.|1970s string machine.|Softer and slower.|A choir singing “ah”.|A choir singing “ooh”.|A robotic choir.|The whole orchestra in one stab.
Bright and proud.|Broad and warm, can slide.|Huge and low.|Pinched and distant. Film noir.|Round and noble.|A punchy section.|Fat 1980s stabs.|Softer electronic brass.
Bright and piercing.|Smooth and lyrical.|Husky. The classic solo.|Low and gruff.|Thin and plaintive.|A darker, sadder oboe.|Low and a bit comic.|Smooth, woody and round.
The highest flute. Birds and marches.|Clear and airy.|Simple school flute. Medieval.|Breathy pipes. Mountains.|Air over a bottle top.|Breathy Japanese flute that bends.|Someone whistling a tune.|Small, round clay flute.
Old video games.|Bright and buzzing. Dance music.|A steam-organ whistle.|A lead with a puff of air at the start.|A gritty, guitar-like lead.|An electronic voice.|Plays a second note above itself.|Bass and lead in one.
Bells melting into a wash.|Soft and wide. Hides behind anything.|Brassy 1980s wash.|Breathy voices.|Glass rubbed with a bow.|Cold and shiny.|Angelic, slowly swelling.|Opens up over time.
Falling, tinkling texture.|Wide film chords.|Small, sharp chimes.|Plucks with a cloud behind them.|Glittering and bright.|Eerie and swirling.|Notes that answer themselves.|Space ships.
Buzzing Indian strings.|Twangy and quick. Bluegrass.|Sharp Japanese lute.|Delicate Japanese zither.|Thumb piano. Soft plinks.|Loud, droning, proud.|A rougher, folky violin.|A loud Indian reed pipe.
A tiny bright bell.|Two-tone metal bells. Samba.|Caribbean and sunny.|A dry knock.|Huge Japanese drum.|A tuned drum.|An electronic “pew”.|A cymbal played backwards. Whoosh.
Fingers sliding on strings.|A puff of air.|Waves.|Chirps.|Ringing.|Chopping blades.|A crowd clapping.|A bang.`
  .split('\n')
  .flatMap((l) => l.split('|'));

const HITS: Record<number, string> = {
  35: 'The deepest thud.', 36: 'The low thump at the bottom of a beat.', 37: 'A dry stick click on the rim.', 38: 'The sharp crack on two and four.', 39: 'Hands clapping.', 40: 'A snappier, electronic crack.', 41: 'The lowest tom. A deep boom.', 42: 'A short “tss”. Keeps time.', 43: 'A deep, round boom.',
  44: 'A soft “chick” made with the foot.', 45: 'A low, round drum.', 46: 'A long “tssh”.', 47: 'A middle drum, on the low side.', 48: 'A middle drum, on the high side.', 49: 'A big splash for important moments.', 50: 'The highest tom.', 51: 'A clear “ting”. Keeps time in jazz.', 52: 'A trashy, gong-like crash.', 53: 'A bright ping.',
  54: 'Jingling.', 55: 'A small, quick crash.', 56: 'A metal “tonk”.', 57: 'Another crash, for variety.', 58: 'A rattling buzz.', 59: 'Another ride, for variety.', 60: 'A small, high hand drum.', 61: 'Its lower twin.', 62: 'A tall hand drum, slapped short.', 63: 'A tall hand drum, ringing.', 64: 'The deep one of the pair.',
  65: 'A bright metal drum. Salsa.', 66: 'Its lower twin.', 67: 'A high metal bell.', 68: 'A lower metal bell.', 69: 'A scratchy shake.', 70: 'A soft shake.', 71: 'A short referee’s whistle.', 72: 'A long referee’s whistle.', 73: 'A quick scrape.', 74: 'A long scrape.', 75: 'Two hard sticks. A sharp click.', 76: 'A high wooden knock.', 77: 'A lower wooden knock.',
  78: 'A short squeaky drum from Brazil.', 79: 'A long squeaky drum from Brazil.', 80: 'A short, bright ding.', 81: 'A long, bright ding.',
};
export const soundWords = (program: number): string | undefined => SOUNDS[program];
export const drumWords = (drum: number): string | undefined => HITS[drum];

/** What one option of a node's list means. Keys need no words: a C is a C. */
export function optionWords(type: string, key: string, label: string): string | undefined {
  return OWN[`${type}.${key}`]?.[label] ?? COMMON[key]?.[label];
}
/** One choice, ready to show in a menu. */
export interface Choice {
  value: string | number;
  label: string;
  about?: string;
  /** Heading it stands under */ group?: string;
}
export function choicesOf(type: string, key: string, def: ParamDef): Choice[] {
  return (def.options ?? []).map((o) => {
    const [value, label] = typeof o === 'string' ? [o, o] : o;
    return { value, label, about: optionWords(type, key, label) };
  });
}
/** For the test that keeps this file complete and free of leftovers. */
export const choiceKeys = { own: OWN, common: COMMON, sounds: SOUNDS.length === GM.length, drums: Object.keys(DRUMS).every((d) => HITS[+d]) };
