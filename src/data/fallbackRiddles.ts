import type { RawRiddle } from '../types.ts';

/**
 * 60 curated, original, strictly unambiguous riddles (15 days x 4 categories)
 * powering instantaneous (0ms) zero-wait gameplay across Wordplay, Logic,
 * Everyday Objects, and Lateral Thinking.
 */
export const FALLBACK_RIDDLES: RawRiddle[] = [
  // =========================================================================
  // WORDPLAY (15)
  // =========================================================================
  {
    riddle:
      'Read me forward, rivers obey me without a single oar.\nRead me backward, I howl at the moon between the pines.\nFour simple letters decide whether I drift or hunt.',
    category: 'Wordplay',
    difficulty: 'easy',
    hint: 'Test reversing the four-letter spelling of each option in your head.',
    options: [
      { id: 'A', text: 'The word "flow"' },
      { id: 'B', text: 'The word "wave"' },
      { id: 'C', text: 'The word "rain"' },
      { id: 'D', text: 'The word "note"' },
    ],
    correctOptionId: 'A',
    explanation:
      'Read forward, "flow" describes moving water; spelled backward, it becomes "wolf," which howls beneath the pines.',
  },
  {
    riddle:
      'Slide me out for folded shirts.\nSpell me from the back and I turn into\nwhat a good deed is owed.',
    category: 'Wordplay',
    difficulty: 'medium',
    hint: 'Read the furniture word right to left, one letter at a time.',
    options: [
      { id: 'A', text: 'The word "drawer"' },
      { id: 'B', text: 'The word "closet"' },
      { id: 'C', text: 'The word "hanger"' },
      { id: 'D', text: 'The word "basket"' },
    ],
    correctOptionId: 'A',
    explanation:
      'Reversed letter by letter, "drawer" spells "reward," which is what a good deed is owed; none of the other words reverse into English words.',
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
  {
    riddle:
      'In four letters, I twinkle high above a midnight field.\nRead those same letters backward and I scurry behind the wall.',
    category: 'Wordplay',
    difficulty: 'easy',
    hint: 'Reverse each four-letter option to see which becomes a small rodent.',
    options: [
      { id: 'A', text: 'The word "star"' },
      { id: 'B', text: 'The word "moon"' },
      { id: 'C', text: 'The word "glow"' },
      { id: 'D', text: 'The word "dusk"' },
    ],
    correctOptionId: 'A',
    explanation:
      '"Star" shines overhead, and spelled backward it becomes "rats," which scurry behind walls.',
  },
  {
    riddle:
      'In four letters, I sit on the stove bubbling with soup.\nSpell me right to left and I command every car to halt.',
    category: 'Wordplay',
    difficulty: 'easy',
    hint: 'Flip each four-letter word backward to spot a red traffic sign.',
    options: [
      { id: 'A', text: 'The word "pots"' },
      { id: 'B', text: 'The word "fork"' },
      { id: 'C', text: 'The word "bowl"' },
      { id: 'D', text: 'The word "dish"' },
    ],
    correctOptionId: 'A',
    explanation:
      'Spelled right to left, "pots" reads "stop," turning cookware into a halt command.',
  },
  {
    riddle:
      'Five letters long, I brighten a friendly photograph.\nDrop just my opening letter and I measure a runner’s road.',
    category: 'Wordplay',
    difficulty: 'easy',
    hint: 'Take away the first letter from each choice to find a unit of distance.',
    options: [
      { id: 'A', text: 'The word "smile"' },
      { id: 'B', text: 'The word "laugh"' },
      { id: 'C', text: 'The word "blink"' },
      { id: 'D', text: 'The word "frown"' },
    ],
    correctOptionId: 'A',
    explanation:
      'Removing the S from "smile" leaves "mile," a standard unit of distance along a road.',
  },
  {
    riddle:
      'Five letters long, I turn a blank sheet into a finished draft.\nDrop my opening letter and I become a solemn ceremonial act.',
    category: 'Wordplay',
    difficulty: 'medium',
    hint: 'Check which four-letter word remains when the first consonant disappears.',
    options: [
      { id: 'A', text: 'The word "write"' },
      { id: 'B', text: 'The word "paint"' },
      { id: 'C', text: 'The word "print"' },
      { id: 'D', text: 'The word "chalk"' },
    ],
    correctOptionId: 'A',
    explanation:
      'Removing W from "write" leaves "rite," a formal ceremony or solemn observance.',
  },
  {
    riddle:
      'Read me forward, I mean a single piece of a bigger whole.\nRead me backward, I wait with bait to spring shut on a mouse.',
    category: 'Wordplay',
    difficulty: 'medium',
    hint: 'Reverse all four letters of each option and look for something sprung.',
    options: [
      { id: 'A', text: 'The word "part"' },
      { id: 'B', text: 'The word "unit"' },
      { id: 'C', text: 'The word "half"' },
      { id: 'D', text: 'The word "side"' },
    ],
    correctOptionId: 'A',
    explanation:
      '"Part" names one piece of a whole; reversed letter by letter, it spells "trap."',
  },
  {
    riddle:
      'In five letters, I leap brightly from a campfire log.\nDrop my opening letter and I become a grassy city square.',
    category: 'Wordplay',
    difficulty: 'medium',
    hint: 'Remove the very first letter to locate a place with benches and trees.',
    options: [
      { id: 'A', text: 'The word "spark"' },
      { id: 'B', text: 'The word "flame"' },
      { id: 'C', text: 'The word "torch"' },
      { id: 'D', text: 'The word "ember"' },
    ],
    correctOptionId: 'A',
    explanation:
      'Dropping S from "spark" leaves "park," a grassy outdoor square.',
  },
  {
    riddle:
      'Five letters warm from the oven, I slice cleanly for lunch.\nDrop my opening letter and I name what you do with a quiet story.',
    category: 'Wordplay',
    difficulty: 'medium',
    hint: 'Check which four-letter remnant describes moving your eyes across lines of text.',
    options: [
      { id: 'A', text: 'The word "bread"' },
      { id: 'B', text: 'The word "toast"' },
      { id: 'C', text: 'The word "crust"' },
      { id: 'D', text: 'The word "flour"' },
    ],
    correctOptionId: 'A',
    explanation:
      'Removing B from "bread" leaves "read," matching what you do with a story.',
  },
  {
    riddle:
      'In five letters, I mark the perilous edge of a tall cliff.\nDrop my first letter and skaters glide across my frozen sheet.\nDrop the next letter too, and I fill a fountain pen.',
    category: 'Wordplay',
    difficulty: 'hard',
    hint: 'Every option ends in the same three letters—check which four-letter middle word involves ice.',
    options: [
      { id: 'A', text: 'The word "brink"' },
      { id: 'B', text: 'The word "blink"' },
      { id: 'C', text: 'The word "drink"' },
      { id: 'D', text: 'The word "slink"' },
    ],
    correctOptionId: 'A',
    explanation:
      '"Brink" means an edge; dropping B leaves "rink" for ice skating, and dropping R leaves "ink" for a fountain pen.',
  },
  {
    riddle:
      'Five letters long, I startle you with a sudden shout.\nDrop my first letter and I mean looking after someone gently.\nDrop one more letter and I become a common verb for existing.',
    category: 'Wordplay',
    difficulty: 'hard',
    hint: 'Peel off the opening letter twice and test the four-letter middle word for kindness.',
    options: [
      { id: 'A', text: 'The word "scare"' },
      { id: 'B', text: 'The word "share"' },
      { id: 'C', text: 'The word "snare"' },
      { id: 'D', text: 'The word "spare"' },
    ],
    correctOptionId: 'A',
    explanation:
      '"Scare" means to startle; dropping S leaves "care," and dropping C leaves the verb "are."',
  },
  {
    riddle:
      'In five letters, I hold coiled thread beside a sewing kit.\nSpell me completely backward and I become circles that return to themselves.',
    category: 'Wordplay',
    difficulty: 'hard',
    hint: 'Reverse the five letters of each option from last to first.',
    options: [
      { id: 'A', text: 'The word "spool"' },
      { id: 'B', text: 'The word "wheel"' },
      { id: 'C', text: 'The word "cable"' },
      { id: 'D', text: 'The word "chain"' },
    ],
    correctOptionId: 'A',
    explanation:
      'Spelled backward, "spool" reads "loops," turning a thread cylinder into repeating circles.',
  },

  // =========================================================================
  // LOGIC (15)
  // =========================================================================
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
  {
    riddle:
      'Four crates hold 10, 20, 30, and 40 kg — one weight each.\nCrates A and B together balance C and D; B outweighs A; D outweighs C.\nD is not the heaviest. Which crate holds 30 kg?',
    category: 'Logic',
    difficulty: 'hard',
    hint: 'The balance forces each pair to total half of 100.',
    options: [
      { id: 'A', text: 'Crate A' },
      { id: 'B', text: 'Crate B' },
      { id: 'C', text: 'Crate C' },
      { id: 'D', text: 'Crate D' },
    ],
    correctOptionId: 'D',
    explanation:
      'A+B=C+D=50 pairs {10,40} with {20,30}. Since B>A, D>C, and D is not 40, we must have A=10, B=40, C=20, and D=30.',
  },
  {
    riddle:
      'Four colored mugs—red, blue, green, and yellow—line up left to right.\nYellow stands far left, red sits right beside yellow,\nand blue sits immediately left of green. Which mug stands far right?',
    category: 'Logic',
    difficulty: 'easy',
    hint: 'Fill positions 1 and 2 first, then slot the blue–green pair into 3 and 4.',
    options: [
      { id: 'A', text: 'The green one' },
      { id: 'B', text: 'The blue one' },
      { id: 'C', text: 'The red one' },
      { id: 'D', text: 'The yellow one' },
    ],
    correctOptionId: 'A',
    explanation:
      'Yellow takes slot 1, red takes slot 2, and blue immediately left of green forces Yellow–Red–Blue–Green, putting green far right.',
  },
  {
    riddle:
      'Leo is taller than Nora, Nora is taller than Tariq, and Tariq is taller than Ben.\nNo two friends share the same height.\nWho stands third from the tallest?',
    category: 'Logic',
    difficulty: 'easy',
    hint: 'Order all four names from tallest down to shortest before counting.',
    options: [
      { id: 'A', text: 'Tariq stands third' },
      { id: 'B', text: 'Nora stands third' },
      { id: 'C', text: 'Leo stands third' },
      { id: 'D', text: 'Ben stands third' },
    ],
    correctOptionId: 'A',
    explanation:
      'The strict height order is Leo, Nora, Tariq, Ben—making Tariq third from tallest.',
  },
  {
    riddle:
      'A shop sells notebooks for $4 each, or a bundle of three for $10.\nWhat is the lowest total price to buy exactly seven notebooks?',
    category: 'Logic',
    difficulty: 'medium',
    hint: 'Grab as many three-packs as fit without going over seven, then buy singles.',
    options: [
      { id: 'A', text: 'Twenty-four dollars' },
      { id: 'B', text: 'Twenty-two dollars' },
      { id: 'C', text: 'Twenty-six dollars' },
      { id: 'D', text: 'Twenty-eight dollars' },
    ],
    correctOptionId: 'A',
    explanation:
      'Two bundles of three cost $20 (6 notebooks) plus one single at $4 equals $24, beating every other combination for exactly seven.',
  },
  {
    riddle:
      'Four hikers pitch tents at north, east, south, and west around a campfire.\nMei takes north, and Jonas takes the side directly opposite Mei.\nIf Ravi refuses east, which side must Sara take?',
    category: 'Logic',
    difficulty: 'medium',
    hint: 'Cross out north and south first, then see which side stays open for Sara.',
    options: [
      { id: 'A', text: 'The east side' },
      { id: 'B', text: 'The west side' },
      { id: 'C', text: 'The north side' },
      { id: 'D', text: 'The south side' },
    ],
    correctOptionId: 'A',
    explanation:
      'Mei and Jonas occupy north and south; with Ravi refusing east, Ravi must take west, leaving east uniquely for Sara.',
  },
  {
    riddle:
      'A patch of lily pads doubles in size every single morning.\nIt takes exactly 24 mornings to cover the entire pond surface.\nOn which morning was the pond exactly half covered?',
    category: 'Logic',
    difficulty: 'medium',
    hint: 'Work backward just one step from the final full morning.',
    options: [
      { id: 'A', text: 'Morning 23' },
      { id: 'B', text: 'Morning 12' },
      { id: 'C', text: 'Morning 16' },
      { id: 'D', text: 'Morning 22' },
    ],
    correctOptionId: 'A',
    explanation:
      'Because the area doubles daily, reaching full coverage on Morning 24 means it was exactly half covered on Morning 23.',
  },
  {
    riddle:
      'Two ferries leave opposite docks at 8:00 a.m. across a 60-mile channel.\nOne sails steadily at 12 mph and the other at 18 mph.\nWithout stopping, at what time will they pass each other?',
    category: 'Logic',
    difficulty: 'medium',
    hint: 'Add both speeds together to find how quickly the gap closes each hour.',
    options: [
      { id: 'A', text: '10:00 a.m.' },
      { id: 'B', text: '9:30 a.m.' },
      { id: 'C', text: '10:30 a.m.' },
      { id: 'D', text: '11:00 a.m.' },
    ],
    correctOptionId: 'A',
    explanation:
      'Together the ferries close 12 + 18 = 30 miles per hour, covering 60 miles in 2 hours to meet at 10:00 a.m.',
  },
  {
    riddle:
      'A dark drawer holds 6 navy socks and 6 gray socks tossed loose together.\nWith your eyes shut, what is the fewest socks you must pull\nto guarantee at least one matching pair?',
    category: 'Logic',
    difficulty: 'medium',
    hint: 'Picture pulling the worst possible mismatch on your very first two grabs.',
    options: [
      { id: 'A', text: 'Three socks' },
      { id: 'B', text: 'Two socks' },
      { id: 'C', text: 'Four socks' },
      { id: 'D', text: 'Seven socks' },
    ],
    correctOptionId: 'A',
    explanation:
      'Since there are only two colors, even if the first two socks differ, the third must match one of them.',
  },
  {
    riddle:
      'Three switches outside a closed dark room wire to three incandescent bulbs inside.\nFlip switches freely before opening the door just once.\nBesides brightness, what second clue identifies all three bulbs?',
    category: 'Logic',
    difficulty: 'hard',
    hint: 'Leave one switch on for a few minutes, turn it off, then flip a second one on.',
    options: [
      { id: 'A', text: 'Bulb warmth' },
      { id: 'B', text: 'Socket hum' },
      { id: 'C', text: 'Glass tint' },
      { id: 'D', text: 'Wire slack' },
    ],
    correctOptionId: 'A',
    explanation:
      'Entering once distinguishes the lit bulb, the unlit but warm bulb (turned on earlier then off), and the cool unlit bulb.',
  },
  {
    riddle:
      'A snail starts at the base of a 10-foot wall on Day 1 morning.\nEach day it climbs 3 feet upward, then slips back 2 feet each night.\nOn which day does it first touch the 10-foot top?',
    category: 'Logic',
    difficulty: 'hard',
    hint: 'Check where the snail starts on Day 8 morning—it does not slip back after reaching the top.',
    options: [
      { id: 'A', text: 'Day 8' },
      { id: 'B', text: 'Day 7' },
      { id: 'C', text: 'Day 9' },
      { id: 'D', text: 'Day 10' },
    ],
    correctOptionId: 'A',
    explanation:
      'Net gain is 1 foot per full cycle, putting the snail at 7 feet after Night 7; on Day 8 it climbs 3 feet to hit 10 feet.',
  },
  {
    riddle:
      'If 5 identical printers produce 5 posters in 5 minutes working side by side,\nhow many minutes do 20 identical printers need\nto produce 20 posters at the same steady pace?',
    category: 'Logic',
    difficulty: 'hard',
    hint: 'Figure out how long just one printer takes to finish one single poster.',
    options: [
      { id: 'A', text: 'Five minutes' },
      { id: 'B', text: 'One minute' },
      { id: 'C', text: 'Ten minutes' },
      { id: 'D', text: 'Twenty minutes' },
    ],
    correctOptionId: 'A',
    explanation:
      'Each printer produces 1 poster in 5 minutes; running 20 printers in parallel still takes 5 minutes for 20 posters.',
  },

  // =========================================================================
  // EVERYDAY OBJECTS (15)
  // =========================================================================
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
  {
    riddle:
      'Packed nylon bristles march across slick white enamel twice a day.\nA minty ribbon rides their tips while pale foam rises along every ridge.',
    category: 'Everyday Objects',
    difficulty: 'easy',
    hint: 'It rests upright inside a ceramic cup beside the bathroom sink.',
    options: [
      { id: 'A', text: 'A toothbrush' },
      { id: 'B', text: 'A nail brush' },
      { id: 'C', text: 'A lint roller' },
      { id: 'D', text: 'A whisk broom' },
    ],
    correctOptionId: 'A',
    explanation:
      'Only a toothbrush pairs toothpaste ("minty ribbon") with enamel cleaning twice daily.',
  },
  {
    riddle:
      'Drop pale bread squares down my narrow slots and press my lever low.\nGlowing orange wires warm both faces until a spring flings breakfast up.',
    category: 'Everyday Objects',
    difficulty: 'easy',
    hint: 'Check the crumb tray tucked underneath on a kitchen counter.',
    options: [
      { id: 'A', text: 'A slot toaster' },
      { id: 'B', text: 'A panini press' },
      { id: 'C', text: 'A waffle iron' },
      { id: 'D', text: 'A soup kettle' },
    ],
    correctOptionId: 'A',
    explanation:
      'A slot toaster holds vertical bread slices between heating wires and pops them upward on a spring when finished.',
  },
  {
    riddle:
      'Two honed steel edges cross neatly over one tight central screw.\nSqueeze my twin finger rings together and ribbons part in a crisp snip.',
    category: 'Everyday Objects',
    difficulty: 'easy',
    hint: 'Keep them closed inside a desk drawer when wrapping parcels.',
    options: [
      { id: 'A', text: 'A pair of scissors' },
      { id: 'B', text: 'A craft knife' },
      { id: 'C', text: 'A wire stripper' },
      { id: 'D', text: 'A cheese slicer' },
    ],
    correctOptionId: 'A',
    explanation:
      'Scissors pivot two opposing blades around one screw and close via twin finger rings to shear ribbon cleanly.',
  },
  {
    riddle:
      'My curved steel loop snaps cleanly into a heavy brass block.\nInside, hidden pins wait until one uniquely notched key lifts them level.',
    category: 'Everyday Objects',
    difficulty: 'medium',
    hint: 'Common on gym lockers and weathered backyard sheds.',
    options: [
      { id: 'A', text: 'A keyed padlock' },
      { id: 'B', text: 'A sliding bolt' },
      { id: 'C', text: 'A chain link' },
      { id: 'D', text: 'A suitcase strap' },
    ],
    correctOptionId: 'A',
    explanation:
      'A keyed padlock secures a U-shaped steel shackle into a pin-tumbler body unlocked only by its matching notched key.',
  },
  {
    riddle:
      'Resting briefly beneath a tongue or hovering beside a warm forehead,\nI turn quiet chills and restless sighs into one reassuring decimal number.',
    category: 'Everyday Objects',
    difficulty: 'medium',
    hint: 'Usually stored inside the medicine cabinet with cough syrup.',
    options: [
      { id: 'A', text: 'A fever thermometer' },
      { id: 'B', text: 'A kitchen timer' },
      { id: 'C', text: 'A blood pressure cuff' },
      { id: 'D', text: 'A pocket pedometer' },
    ],
    correctOptionId: 'A',
    explanation:
      'A fever thermometer reads oral or forehead temperature directly into a precise decimal reading.',
  },
  {
    riddle:
      'Two clear glass bulbs meet at a waist scarcely wider than a pin.\nInvert me once and dry grains drop silently without a gear or battery.',
    category: 'Everyday Objects',
    difficulty: 'medium',
    hint: 'Older board games use a tiny plastic cousin of this to limit each turn.',
    options: [
      { id: 'A', text: 'An hourglass' },
      { id: 'B', text: 'A spice shaker' },
      { id: 'C', text: 'A wine decanter' },
      { id: 'D', text: 'A snow globe' },
    ],
    correctOptionId: 'A',
    explanation:
      'An hourglass meters time purely by gravity pulling dry sand through a pinched glass neck between two bulbs.',
  },
  {
    riddle:
      'Lower my dark bar near spilled nails and they leap upward without glue.\nBring an identical pole toward a twin and both push silently apart.',
    category: 'Everyday Objects',
    difficulty: 'medium',
    hint: 'A flat flexible version keeps takeout menus pinned to the fridge door.',
    options: [
      { id: 'A', text: 'A bar magnet' },
      { id: 'B', text: 'A putty eraser' },
      { id: 'C', text: 'A fishing weight' },
      { id: 'D', text: 'A chalk stick' },
    ],
    correctOptionId: 'A',
    explanation:
      'A magnet attracts ferrous nails at a distance and repels a matching pole without physical contact.',
  },
  {
    riddle:
      'My coiled steel spiral twists steadily into a stubborn wooden stopper.\nAs the helix descends, twin side arms rise like wings ready to lever it free.',
    category: 'Everyday Objects',
    difficulty: 'medium',
    hint: 'Stored in the kitchen drawer next to dinner napkins before opening wine.',
    options: [
      { id: 'A', text: 'A winged corkscrew' },
      { id: 'B', text: 'A flat cap opener' },
      { id: 'C', text: 'A garlic press' },
      { id: 'D', text: 'A steel nutcracker' },
    ],
    correctOptionId: 'A',
    explanation:
      'A winged corkscrew drives a spiral worm into cork while lifting dual levers that push down to extract the stopper.',
  },
  {
    riddle:
      'My weighted needle ticks side to side inside a wooden pyramid.\nSlide the tiny brass collar higher to slow every steady measured click.',
    category: 'Everyday Objects',
    difficulty: 'hard',
    hint: 'Often parked right beside sheet music on an upright piano lid.',
    options: [
      { id: 'A', text: 'A metronome' },
      { id: 'B', text: 'A tuning fork' },
      { id: 'C', text: 'A plumb bob' },
      { id: 'D', text: 'A barometer' },
    ],
    correctOptionId: 'A',
    explanation:
      'Raising the counterweight on a mechanical metronome slows its pendulum swing and lowers the beats per minute.',
  },
  {
    riddle:
      'Climbers snap my oval aluminum loop to ropes with a single thumb press.\nLet go of the spring-loaded gate and it clicks shut against accidental slips.',
    category: 'Everyday Objects',
    difficulty: 'hard',
    hint: 'Smaller versions clip house keys onto belt loops and canvas backpacks.',
    options: [
      { id: 'A', text: 'A carabiner' },
      { id: 'B', text: 'A turnbuckle' },
      { id: 'C', text: 'A hose clamp' },
      { id: 'D', text: 'A lug wrench' },
    ],
    correctOptionId: 'A',
    explanation:
      'A carabiner pairs an oval load-bearing loop with a spring-loaded gate designed for rapid clipping onto ropes or loops.',
  },
  {
    riddle:
      'A glowing green vial traps one wandering air pocket between twin ink lines.\nTilt the wooden frame until that pocket centers itself before driving the screw.',
    category: 'Everyday Objects',
    difficulty: 'hard',
    hint: 'Essential whenever hanging a crooked living-room bookshelf.',
    options: [
      { id: 'A', text: 'A bubble level' },
      { id: 'B', text: 'A chalk reel' },
      { id: 'C', text: 'A steel square' },
      { id: 'D', text: 'A stud sensor' },
    ],
    correctOptionId: 'A',
    explanation:
      'A spirit or bubble level centers an air bubble between two etched vial marks only when the surface sits truly flat.',
  },

  // =========================================================================
  // LATERAL THINKING (15)
  // =========================================================================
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
  {
    riddle:
      'With his second ball, Tom sent all ten pins crashing down at once.\nHis teammates cheered the strike, yet the scorekeeper calmly marked a spare.\nNo pin had fallen earlier, and no rule was broken—why?',
    category: 'Lateral Thinking',
    difficulty: 'medium',
    hint: 'The same ten pins can fall on either delivery of a bowling frame.',
    options: [
      { id: 'A', text: 'His first ball missed all pins' },
      { id: 'B', text: 'The scorekeeper made an error' },
      { id: 'C', text: 'Tom stepped across the foul line' },
      { id: 'D', text: 'Bonus frames forbid any strikes' },
    ],
    correctOptionId: 'A',
    explanation:
      'Clearing all ten pins on the second ball after a gutter first ball counts officially as a spare, not a strike.',
  },
  {
    riddle:
      'Two parents and two children hike into camp with just three sleeping bags.\nEveryone sleeps warmly in their own separate bag, with nobody left outside.\nNo bag was split or doubled—how?',
    category: 'Lateral Thinking',
    difficulty: 'easy',
    hint: 'Count how many unique individuals can wear both titles at once.',
    options: [
      { id: 'A', text: 'Only three generations went' },
      { id: 'B', text: 'One traveler slept in a car' },
      { id: 'C', text: 'They rotated sleeping shifts' },
      { id: 'D', text: 'A ranger loaned a spare tent' },
    ],
    correctOptionId: 'A',
    explanation:
      'A grandparent, parent, and child are only three people total, yet comprise two parents and two children.',
  },
  {
    riddle:
      'A plumber travels the wrong way down a narrow one-way street past two officers.\nBoth watch clearly and neither blows a whistle or writes a citation—why?',
    category: 'Lateral Thinking',
    difficulty: 'easy',
    hint: 'Notice the riddle never mentions a van, truck, or bicycle.',
    options: [
      { id: 'A', text: 'He was walking on foot' },
      { id: 'B', text: 'He flashed an emergency pass' },
      { id: 'C', text: 'The street was repaved later' },
      { id: 'D', text: 'It was a downtown marathon' },
    ],
    correctOptionId: 'A',
    explanation:
      'One-way signs restrict vehicles, not pedestrians strolling up the sidewalk.',
  },
  {
    riddle:
      'Nora checks her birthday card and realizes she is already 24 years old,\nyet she has only experienced six actual calendar birthdays in her life.\nShe never left Earth or ignored the calendar—how?',
    category: 'Lateral Thinking',
    difficulty: 'easy',
    hint: 'Check the shortest month on the calendar every four years.',
    options: [
      { id: 'A', text: 'She was born on leap day' },
      { id: 'B', text: 'She skipped every odd year' },
      { id: 'C', text: 'She switched national zones' },
      { id: 'D', text: 'Her birth certificate faded' },
    ],
    correctOptionId: 'A',
    explanation:
      'Being born on February 29 means her exact calendar birthday appears once every four years—six times by age 24.',
  },
  {
    riddle:
      'A window washer slips straight off a forty-foot wooden ladder onto concrete.\nHe brushes off his knees completely unhurt, using no rope, pad, or catch net.\nHow did he walk away untouched?',
    category: 'Lateral Thinking',
    difficulty: 'medium',
    hint: 'The ladder is forty feet tall, yet the riddle never specifies how high he stood.',
    options: [
      { id: 'A', text: 'He fell from the bottom rung' },
      { id: 'B', text: 'He grabbed a painted drainpipe' },
      { id: 'C', text: 'The slab was covered in foam' },
      { id: 'D', text: 'A passing awning caught him' },
    ],
    correctOptionId: 'A',
    explanation:
      'Standing on the lowest rung of a forty-foot ladder drops him less than a single foot onto the concrete.',
  },
  {
    riddle:
      'A hardware clerk prices an item neatly: one costs $1, twelve costs $2,\nand one hundred costs $3—with zero bulk discounts or tax tricks.\nWhat is the customer buying?',
    category: 'Lateral Thinking',
    difficulty: 'medium',
    hint: 'Count the individual painted pieces needed to display each number.',
    options: [
      { id: 'A', text: 'Metal house numbers' },
      { id: 'B', text: 'Bundles of copper wire' },
      { id: 'C', text: 'Packs of drywall anchors' },
      { id: 'D', text: 'Quart cans of wood stain' },
    ],
    correctOptionId: 'A',
    explanation:
      'Individual address digits cost $1 per character: "1" is one digit ($1), "12" is two ($2), and "100" is three ($3).',
  },
  {
    riddle:
      'A surgeon pauses beside the operating table and says, "I cannot operate—\nthis boy is my son." Outside in the waiting room sits the boy’s father.\nNo adoption or second marriage applies—who is the surgeon?',
    category: 'Lateral Thinking',
    difficulty: 'medium',
    hint: 'Question the unspoken assumption about the surgeon’s identity.',
    options: [
      { id: 'A', text: 'The surgeon is his mother' },
      { id: 'B', text: 'The chart swapped two files' },
      { id: 'C', text: 'The scene was a rehearsal' },
      { id: 'D', text: 'The boy was his twin brother' },
    ],
    correctOptionId: 'A',
    explanation:
      'With the father waiting outside, the surgeon saying "my son" is simply the boy’s mother.',
  },
  {
    riddle:
      'Two travelers share tea and were born to the same parents\nat the exact same hour, day, month, and year.\nNo clerical error happened, yet they are not twins—how?',
    category: 'Lateral Thinking',
    difficulty: 'medium',
    hint: 'Think of a birth group larger than a pair.',
    options: [
      { id: 'A', text: 'They are part of triplets' },
      { id: 'B', text: 'They crossed the date line' },
      { id: 'C', text: 'One traveler lied at customs' },
      { id: 'D', text: 'Different clocks ran slow' },
    ],
    correctOptionId: 'A',
    explanation:
      'Two siblings born together as part of a set of triplets (or larger multiple birth) are not twins.',
  },
  {
    riddle:
      'A photographer proudly boasts she just shot her favorite actor,\nhung him up to dry in a dark room, and framed him for a gallery wall.\nNobody called the police—why?',
    category: 'Lateral Thinking',
    difficulty: 'hard',
    hint: 'Think of classic film darkroom slang and double meanings.',
    options: [
      { id: 'A', text: 'She developed a film portrait' },
      { id: 'B', text: 'It was a live stage rehearsal' },
      { id: 'C', text: 'The subject was a wax figure' },
      { id: 'D', text: 'It was a charity paint event' },
    ],
    correctOptionId: 'A',
    explanation:
      '"Shot," "hung to dry," and "framed" describe taking, rinsing, and mounting a darkroom photograph.',
  },
  {
    riddle:
      'Trailing by two full rooks, a novice captures her opponent’s bishop.\nSeconds later, the opponent smiles, tips over his own king, and concedes.\nZero timers ran out and no wager existed—why?',
    category: 'Lateral Thinking',
    difficulty: 'hard',
    hint: 'Material advantage means nothing once the king has no legal escape.',
    options: [
      { id: 'A', text: 'She delivered checkmate' },
      { id: 'B', text: 'The park lights clicked off' },
      { id: 'C', text: 'A pawn fell off the table' },
      { id: 'D', text: 'The match allowed one draw' },
    ],
    correctOptionId: 'A',
    explanation:
      'Even down two rooks, capturing a bishop can leave the opposing king in inescapable checkmate, ending the game immediately.',
  },
  {
    riddle:
      'On a bright clear afternoon, a pilot taxis her passenger jet smoothly\nacross a wide concrete bridge suspended directly over commuter cars.\nNo emergency occurred, and the tower approved it—where is she?',
    category: 'Lateral Thinking',
    difficulty: 'hard',
    hint: 'Several major international airports stack runways above perimeter roadways.',
    options: [
      { id: 'A', text: 'An airport taxiway overpass' },
      { id: 'B', text: 'A coastal wooden pier ramp' },
      { id: 'C', text: 'A desert highway detour' },
      { id: 'D', text: 'An abandoned train viaduct' },
    ],
    correctOptionId: 'A',
    explanation:
      'Major airports route active taxiway overpasses directly above public roads so jets can reach distant terminals safely.',
  },
];
