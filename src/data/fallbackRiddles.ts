import type { RawRiddle } from '../types.ts';

/**
 * Curated, original fallback deck so the app remains sharp and playable
 * when OPENROUTER_API_KEY is unset, offline, or free-tier quota (HTTP 429) hits.
 * Every category (Wordplay, Logic, Everyday Objects, Lateral Thinking) spans
 * easy, medium, and hard tiers with balanced, length-matched distractors.
 */
export const FALLBACK_RIDDLES: RawRiddle[] = [
  // --- WORDPLAY ---
  {
    riddle:
      'Read me forward, rivers obey me without a single oar.\nRead me backward, I howl at the moon between the pines.\nFour simple letters decide whether I drift or hunt.',
    category: 'Wordplay',
    difficulty: 'easy',
    hint: 'Test reversing the four-letter spelling of each option in your head.',
    options: [
      { id: 'A', text: 'The word "flow"' },
      { id: 'B', text: 'The word "tide"' },
      { id: 'C', text: 'The word "step"' },
      { id: 'D', text: 'The word "note"' },
    ],
    correctOptionId: 'A',
    explanation:
      'Read forward, "flow" describes moving water; spelled backward, it becomes "wolf," which howls beneath the pines.',
  },
  {
    riddle:
      'Start with five letters that tell you what a dinner menu costs.\nDrop my opening letter and I feed half the world from a bowl.\nDrop one more letter and I cool the glass beside your plate.',
    category: 'Wordplay',
    difficulty: 'medium',
    hint: 'Remove the first letter twice in a row—each step leaves a common everyday noun.',
    options: [
      { id: 'A', text: 'The word "price"' },
      { id: 'B', text: 'The word "spice"' },
      { id: 'C', text: 'The word "plate"' },
      { id: 'D', text: 'The word "slice"' },
    ],
    correctOptionId: 'A',
    explanation:
      '"Price" lists a menu cost; dropping P gives "rice," and dropping R leaves "ice" to chill your drink.',
  },
  {
    riddle:
      'In five letters, I offer a quiet place to rest your weight.\nDrop my first letter and I grow neatly above your brow.\nDrop the next letter too, and I vanish into every breath.',
    category: 'Wordplay',
    difficulty: 'medium',
    hint: 'Think of a five-letter piece of furniture whose final three letters are invisible.',
    options: [
      { id: 'A', text: 'The word "chair"' },
      { id: 'B', text: 'The word "stair"' },
      { id: 'C', text: 'The word "flair"' },
      { id: 'D', text: 'The word "charm"' },
    ],
    correctOptionId: 'A',
    explanation:
      '"Chair" holds your weight, dropping C leaves "hair" on your head, and dropping H leaves "air" in every breath.',
  },
  {
    riddle:
      'Add two letters ahead of a single digit and I harden into rock.\nDrop just my opening letter and I travel through a song.\nDrop one more letter and I return to the digit where I began.',
    category: 'Wordplay',
    difficulty: 'hard',
    hint: 'All four words end in the same three-letter number—check which middle four-letter word is musical.',
    options: [
      { id: 'A', text: 'The word "stone"' },
      { id: 'B', text: 'The word "clone"' },
      { id: 'C', text: 'The word "shone"' },
      { id: 'D', text: 'The word "scone"' },
    ],
    correctOptionId: 'A',
    explanation:
      '"Stone" is rock; removing S gives "tone," which shapes a melody, and removing T returns to the digit "one."',
  },

  // --- LOGIC ---
  {
    riddle:
      'Four commuters stepped onto the elevator at dawn.\nSam exited before Maya, and Maya exited immediately before Dev.\nIf Priya pressed the very last floor, who stepped off first?',
    category: 'Logic',
    difficulty: 'easy',
    hint: 'Lock Priya into fourth place first, then fit the remaining three into order.',
    options: [
      { id: 'A', text: 'Sam exited first' },
      { id: 'B', text: 'Maya exited first' },
      { id: 'C', text: 'Dev exited first' },
      { id: 'D', text: 'Priya exited first' },
    ],
    correctOptionId: 'A',
    explanation:
      'With Priya fourth, Sam must precede Maya and Dev, forcing the exact sequence Sam, Maya, Dev, Priya.',
  },
  {
    riddle:
      'On a pantry shelf sit four sealed jars: tea, oats, rice, and salt.\nTea sits left of oats, and salt anchors one of the two ends.\nIf rice sits immediately between oats and salt, which jar is furthest left?',
    category: 'Logic',
    difficulty: 'medium',
    hint: 'Try putting salt on the left end first—see if tea can still sit to the left of oats.',
    options: [
      { id: 'A', text: 'The tea jar' },
      { id: 'B', text: 'The oats jar' },
      { id: 'C', text: 'The rice jar' },
      { id: 'D', text: 'The salt jar' },
    ],
    correctOptionId: 'A',
    explanation:
      'Putting salt on the left forces Salt–Rice–Oats, leaving no spot left of oats for tea; only Tea–Oats–Rice–Salt obeys every rule.',
  },
  {
    riddle:
      'Three office drawers are labeled Pens, Clips, and Mixed—every label is wrong.\nYou pull one silver paperclip from the drawer marked Mixed.\nWhat must actually be inside the drawer marked Pens?',
    category: 'Logic',
    difficulty: 'medium',
    hint: 'Since Mixed is falsely labeled, the single paperclip tells you its true contents right away.',
    options: [
      { id: 'A', text: 'A mix of both' },
      { id: 'B', text: 'Only metal pens' },
      { id: 'C', text: 'Only silver clips' },
      { id: 'D', text: 'Empty dividers' },
    ],
    correctOptionId: 'A',
    explanation:
      'Mixed cannot contain both, so holding a clip proves it is Clips-only; the drawer labeled Pens cannot hold pens, so it must hold the Mix.',
  },
  {
    riddle:
      'A watchmaker packs twelve brass boxes: eleven weigh 10 grams and one weighs 9.\nUsing only a two-pan balance scale with no numbered weights,\nwhat is the fewest weighings guaranteed to catch the light box?',
    category: 'Logic',
    difficulty: 'hard',
    hint: 'Each balance weighing gives three possible outcomes: left down, right down, or level.',
    options: [
      { id: 'A', text: 'Three weighings' },
      { id: 'B', text: 'Two weighings' },
      { id: 'C', text: 'Four weighings' },
      { id: 'D', text: 'Six weighings' },
    ],
    correctOptionId: 'A',
    explanation:
      'Two weighings yield at most 3² = 9 outcomes, too few for twelve boxes, while three weighings (starting 4 vs. 4) always isolate the light one.',
  },

  // --- EVERYDAY OBJECTS ---
  {
    riddle:
      'I hold two stubborn halves of fabric in a temporary truce.\nOne tiny metal tug locks every tooth precisely with its twin,\nyet pull me backward and the whole seam gives up at once.',
    category: 'Everyday Objects',
    difficulty: 'easy',
    hint: 'Listen for the fast metallic rasp on a winter coat or backpack.',
    options: [
      { id: 'A', text: 'A metal zipper' },
      { id: 'B', text: 'A safety pin' },
      { id: 'C', text: 'A cuff button' },
      { id: 'D', text: 'A belt buckle' },
    ],
    correctOptionId: 'A',
    explanation:
      'A zipper’s slider interlocks two opposing rows of teeth in one pass and parts them just as cleanly in reverse.',
  },
  {
    riddle:
      'I crouch beside loose pages waiting for their edges to drift.\nPress my flat spine hard and I bite once with silver wire,\nfolding two tiny legs underneath to keep the story together.',
    category: 'Everyday Objects',
    difficulty: 'medium',
    hint: 'Flip a bound packet of paper over and look at the bent metal ends on the back.',
    options: [
      { id: 'A', text: 'A desk stapler' },
      { id: 'B', text: 'A paper punch' },
      { id: 'C', text: 'A binder clip' },
      { id: 'D', text: 'A tape cutter' },
    ],
    correctOptionId: 'A',
    explanation:
      'Pressing a stapler drives a U-shaped wire through the sheets and curls its two legs flat against the underside anvil.',
  },
  {
    riddle:
      'I spend sunny weeks folded neatly inside a coat or tote,\nwaiting quietly for the forecast to lose its temper.\nPop one small latch and my curved ribs raise a portable roof.',
    category: 'Everyday Objects',
    difficulty: 'medium',
    hint: 'It turns sideways in heavy gusts and stays by the front hall door when wet.',
    options: [
      { id: 'A', text: 'A folding umbrella' },
      { id: 'B', text: 'A canvas sun tent' },
      { id: 'C', text: 'A silk hand fan' },
      { id: 'D', text: 'A vinyl rain poncho' },
    ],
    correctOptionId: 'A',
    explanation:
      'An umbrella packs into a tote, opens at the push of a latch, and spreads radial ribs to form a handheld canopy against rain.',
  },
  {
    riddle:
      'I stand on one steel needle while my other foot drags graphite.\nWiden my hinge and my reach doubles without growing an inch,\nyet wherever I travel, I always end exactly where I began.',
    category: 'Everyday Objects',
    difficulty: 'hard',
    hint: 'Picture a tool from geometry class tracing a boundary around one fixed point.',
    options: [
      { id: 'A', text: 'A drafting compass' },
      { id: 'B', text: 'A brass divider' },
      { id: 'C', text: 'A pocket caliper' },
      { id: 'D', text: 'A half protractor' },
    ],
    correctOptionId: 'A',
    explanation:
      'A drafting compass anchors a needle point and swings its hinged pencil leg to draw a closed circle ending at its start.',
  },

  // --- LATERAL THINKING ---
  {
    riddle:
      'During a midnight blackout inside a windowless cabin,\nSam finishes reading the final chapter of a novel with zero light.\nNo screen, flame, or glowing ink was used—how was that possible?',
    category: 'Lateral Thinking',
    difficulty: 'easy',
    hint: 'Reading does not always require your eyes.',
    options: [
      { id: 'A', text: 'It was printed in Braille' },
      { id: 'B', text: 'Sam memorized the ending' },
      { id: 'C', text: 'Starlight slipped indoors' },
      { id: 'D', text: 'The pages glowed faintly' },
    ],
    correctOptionId: 'A',
    explanation:
      'With zero light in a windowless room, Braille lets Sam genuinely read the embossed pages solely by touch.',
  },
  {
    riddle:
      'An antique dealer hears a coin bears the exact stamp "45 B.C."\nand immediately rejects it as a forgery before even seeing it.\nShe checked no metal, weight, or lettering style—how did she know?',
    category: 'Lateral Thinking',
    difficulty: 'medium',
    hint: 'Ask what a minter alive in that year could possibly have called it.',
    options: [
      { id: 'A', text: 'No coin from then says B.C.' },
      { id: 'B', text: 'No ancient coin carried dates' },
      { id: 'C', text: 'Silver was illegal back then' },
      { id: 'D', text: 'Roman mints used only words' },
    ],
    correctOptionId: 'A',
    explanation:
      'Nobody alive before the start of the Common Era could have known to label their currency "B.C." (Before Christ).',
  },
  {
    riddle:
      'Two full-sized sedans race toward a narrow one-lane bridge from opposite ends.\nNeither driver taps the brakes, slows down, or steers off the road.\nYet both cross safely without a scratch—how?',
    category: 'Lateral Thinking',
    difficulty: 'medium',
    hint: 'Re-read carefully for a word about timing that the riddle never actually wrote.',
    options: [
      { id: 'A', text: 'They crossed at different times' },
      { id: 'B', text: 'The bridge hides a passing bay' },
      { id: 'C', text: 'Both cars were remote toy models' },
      { id: 'D', text: 'One sedan vaulted right over it' },
    ],
    correctOptionId: 'A',
    explanation:
      'The riddle never claims both cars arrived simultaneously; crossing hours or minutes apart lets both pass unharmed.',
  },
  {
    riddle:
      'Maya rolls right up to a bright red hotel and immediately pays the owner.\nShe never left her chair, never parked a real car, and booked zero rooms.\nWhat just happened?',
    category: 'Lateral Thinking',
    difficulty: 'hard',
    hint: 'Think of a tabletop neighborhood where red hotels ruin a quiet evening.',
    options: [
      { id: 'A', text: 'She landed on a Monopoly hotel' },
      { id: 'B', text: 'She tapped a drive-through lane' },
      { id: 'C', text: 'She tipped an online valet app' },
      { id: 'D', text: 'She rented an hourly roof spot' },
    ],
    correctOptionId: 'A',
    explanation:
      'Playing Monopoly explains every clue at once: rolling to a red hotel, owing rent immediately, and never leaving her chair.',
  },
];
