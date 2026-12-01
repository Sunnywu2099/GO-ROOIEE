/**
 * ROOIEE editorial content layer.
 *
 * Pure data, no runtime dependencies, safe to import from both server and client
 * components. The functional pages keep calling real APIs; this module supplies
 * the editorial skin (briefs, steps, FAQ, trust copy) that makes those pages
 * complete when no external content service is connected.
 *
 * Zero external integrations by design: everything here ships with the build.
 */

export type Difficulty = 'EASY' | 'MEDIUM' | 'BOLD';

export interface QuestContent {
  mockId: number;
  category: string;
  difficulty: Difficulty;
  duration: string;
  tagline: string;
  brief: string[];
  steps: { title: string; body: string }[];
  gear: string[];
  tips: string[];
  exampleCaption: string;
  rewardNote: string;
  accent: string;
  emoji: string;
}

export const QUEST_CONTENT: QuestContent[] = [
  {
    mockId: 9001,
    category: 'FOOD',
    difficulty: 'EASY',
    duration: '20 min',
    tagline: 'One bite, one photo, one very good decision.',
    brief: [
      'Somewhere within a few blocks there is a burger that regulars talk about quietly, the way people talk about a good secret. Your job is to find it, order it, and tell us why it deserves the detour.',
      'This is not a review for a rating app. We want the moment: the first bite, the table, the light, the reason you chose this place over the one next door.',
    ],
    steps: [
      { title: 'Pick your spot', body: 'Walk into a place you have never tried. A queue at the door is a good sign, not a warning.' },
      { title: 'Take a live photo', body: 'Shoot at the table, in the moment. Gallery uploads and screenshots are rejected automatically.' },
      { title: 'Tell us the detail', body: 'Write at least 10 characters about the one thing that made it worth it — the char, the sauce, the bun, the company.' },
    ],
    gear: ['A phone with a working camera', 'An appetite', 'A napkin'],
    tips: ['Shoot before you take the first bite.', 'Natural window light beats the flash every time.'],
    exampleCaption: 'Charred edges, pickles that actually crunch, and a table by the window at 1pm on a Tuesday.',
    rewardNote: '80 XP lands in your ledger as soon as verification passes. Most quests clear automatically.',
    accent: '#FF8A72',
    emoji: '🍔',
  },
  {
    mockId: 9002,
    category: 'OUTDOORS',
    difficulty: 'MEDIUM',
    duration: '90 min',
    tagline: 'Earn the view. Then keep the sky.',
    brief: [
      'Twin Peaks gives you the whole city in one frame, but only if you time it right. Start climbing about forty minutes before sunset and let the light do the work.',
      'The quest is as much about the walk as the photograph. Notice the streets changing grade, the wind picking up, the moment the skyline starts to glow.',
    ],
    steps: [
      { title: 'Accept before you leave', body: 'The EXIF timestamp on your photo must be later than acceptance — that is how we know you actually went.' },
      { title: 'Reach the summit', body: 'Stay within 500m of the listed coordinates. GPS is checked server-side, not on your device.' },
      { title: 'Capture the glow', body: 'One wide live photo with the skyline in frame, plus a short note on what the climb felt like.' },
    ],
    gear: ['Comfortable shoes', 'A layer for the wind', 'A charged phone'],
    tips: ['Blue hour starts about 15 minutes after the sun drops.', 'Hold the horizon level — the city does the rest.'],
    exampleCaption: 'Made it up with ten minutes to spare. The whole skyline turned orange while I was still catching my breath.',
    rewardNote: '120 XP. Outdoor quests pay a little more because the effort is real.',
    accent: '#7777F7',
    emoji: '🌆',
  },
  {
    mockId: 9003,
    category: 'HIDDEN GEM',
    difficulty: 'EASY',
    duration: '25 min',
    tagline: 'Behind the unmarked door, the best espresso in the district.',
    brief: [
      'No sign, no menu board on the street, just a door that regulars seem to know about. Find it, order the smallest thing on the menu, and photograph the first sip.',
      'Half the fun is the looking. Walk the block twice if you have to — the city rewards people who slow down.',
    ],
    steps: [
      { title: 'Follow the alley', body: 'Start at the listed coordinates and look for the entrance that does not advertise itself.' },
      { title: 'Order something small', body: 'A single espresso is enough. This quest is about discovery, not spending.' },
      { title: 'Snap the first sip', body: 'Live photo at the counter or the window, with the cup and the room both visible.' },
    ],
    gear: ['Curiosity', 'A phone', 'Five minutes of patience'],
    tips: ['Ask the barista what they are proud of.', 'Shoot wide enough to show the space, not just the cup.'],
    exampleCaption: 'Found it because someone else was holding a tiny cup outside. Best 90 seconds of my afternoon.',
    rewardNote: '60 XP. Small quests are designed to fit into a lunch break.',
    accent: '#F4C96B',
    emoji: '☕',
  },
  {
    mockId: 9004,
    category: 'ON THE WATER',
    difficulty: 'BOLD',
    duration: '60 min',
    tagline: 'The same skyline, seen from a place most people never look from.',
    brief: [
      'Paddle out from Marina Green as the light goes gold. The city looks completely different from the water — quieter, wider, somehow less in a hurry.',
      'You will need both hands for most of it, so plan the photograph before you push off, then take it fast and put the phone away.',
    ],
    steps: [
      { title: 'Accept and get fitted', body: 'Accept the quest before launch; the timestamp check applies here too.' },
      { title: 'Paddle for 30 minutes', body: 'Get far enough out that the shoreline reads as a line, not a wall.' },
      { title: 'Take the wide shot', body: 'One live photo with the skyline and the water in frame. Keep the phone secured.' },
    ],
    gear: ['A dry bag or zip pocket', 'A phone leash', 'Something warm for afterwards'],
    tips: ['Golden hour on the bay is short — be on the water early.', 'A single wide frame beats ten rushed ones.'],
    exampleCaption: 'Half a mile out, no engine noise, and the whole waterfront turning pink at once.',
    rewardNote: '120 XP. Bold quests ask for a little more nerve and give a little more back.',
    accent: '#83D5F5',
    emoji: '🛶',
  },
  {
    mockId: 9005,
    category: 'ART & STREETS',
    difficulty: 'EASY',
    duration: '45 min',
    tagline: 'Three walls, one block, a hundred years of stories.',
    brief: [
      'The Mission paints its history on its walls. Walk a single block, find three different murals, and pick the one that stopped you longest.',
      'You do not need to know the artists. You just need to notice what is there and say something honest about it.',
    ],
    steps: [
      { title: 'Walk one block slowly', body: 'Stay within the listed area — this quest is deliberately small and walkable.' },
      { title: 'Photograph three murals', body: 'Three separate live photos, each showing enough of the wall to recognise it.' },
      { title: 'Choose your favourite', body: 'In your note, describe the story you think it is telling and why it stayed with you.' },
    ],
    gear: ['Walking shoes', 'A phone', 'A little patience for crossing streets'],
    tips: ['Look up — the best pieces are often above eye level.', 'Include a person or a doorway for scale.'],
    exampleCaption: 'The third one had a whole neighbourhood in a single figure. Stood there for ten minutes.',
    rewardNote: '90 XP. Art quests count as exploration even when they are two blocks from home.',
    accent: '#F28BBE',
    emoji: '🎨',
  },
  {
    mockId: 9006,
    category: 'FOOD',
    difficulty: 'EASY',
    duration: '30 min',
    tagline: 'A twenty-minute queue is part of the recipe.',
    brief: [
      'Find a ramen counter with a line out the door, order the tonkotsu, and wait. The broth is the point — cloudy, slow, and worth every minute.',
      'Rate it in your own words, not on a scale. We want to know what you noticed, not a number.',
    ],
    steps: [
      { title: 'Find the queue', body: 'A line outside is the signal. If there is no wait, pick another spot.' },
      { title: 'Order the tonkotsu', body: 'Take a live photo of the bowl before you stir anything into it.' },
      { title: 'Describe the broth', body: 'Write a short note: texture, richness, the first spoonful, what surprised you.' },
    ],
    gear: ['An appetite', 'A phone', 'Twenty spare minutes'],
    tips: ['Steam fogs the lens — wipe it and shoot from the side.', 'The first spoonful is the honest one.'],
    exampleCaption: 'Twenty-two minutes in line. Cloudy broth, exactly the right amount of richness, no regrets.',
    rewardNote: '70 XP. Every completed quest adds one more story to your collection.',
    accent: '#FF9D42',
    emoji: '🍜',
  },
  {
    mockId: 9007,
    category: 'PHOTOGRAPHY',
    difficulty: 'MEDIUM',
    duration: '50 min',
    tagline: 'Wait for the sky to turn the colour nobody expects.',
    brief: [
      'Everyone photographs the bridge at sunset. Almost nobody stays for blue hour, when the steel goes quiet and the sky turns a deep, even blue.',
      'This quest rewards patience more than gear. Bring whatever camera you have and give it fifteen extra minutes.',
    ],
    steps: [
      { title: 'Arrive before sunset', body: 'Accept the quest first, then find your frame while there is still light.' },
      { title: 'Wait it out', body: 'Stay put. The shot happens roughly 15–25 minutes after the sun disappears.' },
      { title: 'Take one wide frame', body: 'Live photo, bridge and sky together, plus a note on the wait.' },
    ],
    gear: ['A phone', 'A warm layer', 'Something to sit on'],
    tips: ['Brace your elbows — blue hour needs a steady hand.', 'Keep the horizon straight and let the colour do the work.'],
    exampleCaption: 'Stayed twenty minutes after everyone else left. The whole structure went quiet and blue.',
    rewardNote: '100 XP. Patience quests are among the most re-photographed in the playground.',
    accent: '#7777F7',
    emoji: '📸',
  },
  {
    mockId: 9008,
    category: 'CULTURE',
    difficulty: 'EASY',
    duration: '40 min',
    tagline: 'Flip long enough and something always finds you.',
    brief: [
      'Walk into a record shop with no plan. Go through the crates, pull out whatever cover makes you stop, and photograph it where you found it.',
      'The best finds are never the ones you searched for. That is the whole idea behind this quest.',
    ],
    steps: [
      { title: 'Find a record shop', body: 'Any shop near the listed coordinates with crates you are allowed to browse.' },
      { title: 'Flip for ten minutes', body: 'No shortcuts, no searching your phone for a title first.' },
      { title: 'Photograph the cover', body: 'One live photo of the sleeve in the rack, plus what made you pick it up.' },
    ],
    gear: ['A phone', 'Ten unhurried minutes', 'Clean hands'],
    tips: ['The odd section at the back is usually the good one.', 'Shoot square-on so the artwork stays readable.'],
    exampleCaption: 'A 1978 pressing with a hand-drawn cover. No idea what it sounds like. Taking it home anyway.',
    rewardNote: '110 XP. Discovery quests are seedable — you can post your own version from /publish.',
    accent: '#B8A3F5',
    emoji: '🎧',
  },
  {
    mockId: 9009,
    category: 'OUTDOORS',
    difficulty: 'MEDIUM',
    duration: '60 min',
    tagline: 'The city sounds different before it wakes up.',
    brief: [
      'Get to a high, open spot before sunrise and stay until the first light hits the rooftops. The dawn chorus is the soundtrack; the skyline is the reason.',
      'Early quests are quietly the best ones. Fewer people, softer light, and a whole day still ahead of you.',
    ],
    steps: [
      { title: 'Accept the night before', body: 'Acceptance must precede your photo timestamp — set it up before bed.' },
      { title: 'Be in place before first light', body: 'Stay within 500m of the listed coordinates.' },
      { title: 'Record the moment', body: 'One live photo of the waking skyline and a note on what you heard before the traffic started.' },
    ],
    gear: ['A warm layer', 'A phone with battery', 'A flask of something hot'],
    tips: ['Check sunrise time the night before.', 'Underexpose slightly — the colour arrives a minute later.'],
    exampleCaption: '6:12am. Birds, then one bus, then the whole eastern edge lit up at once.',
    rewardNote: '130 XP. Early-bird quests are the rarest ones to fill.',
    accent: '#C9F36B',
    emoji: '🌅',
  },
  {
    mockId: 9010,
    category: 'CULTURE',
    difficulty: 'EASY',
    duration: '35 min',
    tagline: 'A staircase that was built to be looked at twice.',
    brief: [
      'Some bookshops are really just very good excuses to wander. Find the staircase, look up, and photograph the shape of the place rather than the shelves.',
      'Then pick one book you would not normally read and tell us why you put it back — or why you did not.',
    ],
    steps: [
      { title: 'Find the staircase', body: 'Start at the listed coordinates and take the stairs rather than the lift.' },
      { title: 'Look up', body: 'One live photo of the architecture with a little of the shop in frame.' },
      { title: 'Pick an unlikely book', body: 'Note the title and why it is outside your usual shelf.' },
    ],
    gear: ['A phone', 'Comfortable shoes', 'No shopping list'],
    tips: ['Shoot from the bottom looking up for the full shape.', 'Ask staff which section nobody ever visits.'],
    exampleCaption: 'Picked up a book on lighthouses. Still not sure why. Definitely taking it home.',
    rewardNote: '75 XP. Curiosity counts even when it does not cost anything.',
    accent: '#F4C96B',
    emoji: '📚',
  },
  {
    mockId: 9011,
    category: 'FOOD',
    difficulty: 'MEDIUM',
    duration: '50 min',
    tagline: 'Three stops, one waterfront, no sit-down meals.',
    brief: [
      'Build a tiny tasting route along the waterfront: something warm, something cold, something you cannot pronounce. No reservations, no tables, no rush.',
      'The rule is three stops in fifty minutes. Anything more becomes a schedule, and schedules are what we are taking a break from.',
    ],
    steps: [
      { title: 'Plan three stops', body: 'All within the listed area; keep the walking part of the fun.' },
      { title: 'Photograph each one', body: 'Three live photos, one per stop, taken where you ate it.' },
      { title: 'Name the winner', body: 'A short note picking the best stop and the one you would skip next time.' },
    ],
    gear: ['A phone', 'A reusable napkin', 'An open afternoon'],
    tips: ['Go for the stall with the shortest menu.', 'Shoot the food with the waterfront behind it.'],
    exampleCaption: 'Warm dumplings, then oysters, then a peach thing I still cannot spell. The oysters won.',
    rewardNote: '95 XP. Route quests are the easiest ones to reinvent with friends.',
    accent: '#A8E6C2',
    emoji: '🥟',
  },
  {
    mockId: 9012,
    category: 'AFTER DARK',
    difficulty: 'BOLD',
    duration: '45 min',
    tagline: 'Follow the lanterns and see where the street leads.',
    brief: [
      'When the market lights come on, the block changes character completely. Find the lantern-lit stretch, walk its full length, and photograph the moment it feels most alive.',
      'Night quests are about atmosphere. Do not over-light the shot — let the lanterns do it.',
    ],
    steps: [
      { title: 'Arrive after the lights come on', body: 'Accept before you set off; the timestamp rule still applies after dark.' },
      { title: 'Walk the full stretch', body: 'Stay within 500m of the listed coordinates.' },
      { title: 'Take one ambient frame', body: 'Live photo without flash, plus a note on the sound of the street.' },
    ],
    gear: ['A phone with a decent low-light mode', 'A light layer', 'A friend, if you like'],
    tips: ['Turn the flash off — it flattens everything.', 'Rest the phone on a railing for a longer exposure.'],
    exampleCaption: 'Paper lanterns, a queue for skewers, and somebody playing a saxophone near the corner.',
    rewardNote: '125 XP. Night quests close earliest, so check the deadline before accepting.',
    accent: '#F28BBE',
    emoji: '🏮',
  },
];

/** Resolve editorial content for a task. Real API ids fall back to a stable skin by index. */
export function getQuestContent(taskId: number, fallbackIndex = 0): QuestContent {
  const exact = QUEST_CONTENT.find((item) => item.mockId === taskId);
  if (exact) return exact;
  const index = Math.abs(Math.trunc(fallbackIndex)) % QUEST_CONTENT.length;
  return QUEST_CONTENT[index];
}

/** Three other quests to show under a detail page, always different from the current one. */
export function getRelatedContent(index: number, count = 3): QuestContent[] {
  const start = Math.abs(Math.trunc(index)) % QUEST_CONTENT.length;
  return Array.from({ length: count }, (_, offset) =>
    QUEST_CONTENT[(start + offset + 1) % QUEST_CONTENT.length],
  );
}

/* ------------------------------ how it works ------------------------------ */

export const HOW_IT_WORKS = [
  {
    n: '01',
    word: 'DISCOVER',
    title: 'Find a quest that makes you look up.',
    body: 'Browse the square, filter by points or deadline, and pick something small enough to actually do today.',
    color: '#C9F36B',
    href: '/tasks',
  },
  {
    n: '02',
    word: 'ACCEPT',
    title: 'Say yes before you leave.',
    body: 'One tap locks your slot. Acceptance is timestamped, which is what makes the proof meaningful later.',
    color: '#7777F7',
    href: '/tasks',
  },
  {
    n: '03',
    word: 'PROVE',
    title: 'Show up, shoot live, write a line.',
    body: 'A live photo on site, GPS within 500m, and ten characters about the moment. Verification is automatic most of the time.',
    color: '#FF8A72',
    href: '/tasks',
  },
  {
    n: '04',
    word: 'COLLECT',
    title: 'Keep the XP. Open a Drop.',
    body: 'Points land in an append-only ledger. Spend them on Mystery Drops with odds shown before you open.',
    color: '#F4C96B',
    href: '/blindbox',
  },
];

/* --------------------------------- FAQ ---------------------------------- */

export interface FaqGroup {
  title: string;
  color: string;
  items: { q: string; a: string }[];
}

export const FAQ_GROUPS: FaqGroup[] = [
  {
    title: 'GETTING STARTED',
    color: '#C9F36B',
    items: [
      {
        q: 'Do I need an account to explore?',
        a: 'No. You can browse every quest, read the briefs and see the prize pool as a guest. You only need an account to accept a quest, submit proof, earn XP or open a Mystery Drop.',
      },
      {
        q: 'How much does ROOIEE cost?',
        a: 'Nothing. Joining and completing quests is free. Points are earned by doing things, not by paying, and every write is idempotent so a double-tap never costs you twice.',
      },
      {
        q: 'How long does a quest take?',
        a: 'Most are 20–45 minutes and fit into a lunch break or an evening walk. Each quest lists its expected duration and difficulty before you accept.',
      },
    ],
  },
  {
    title: 'QUESTS & PROOF',
    color: '#7777F7',
    items: [
      {
        q: 'Why does the photo have to be live?',
        a: 'Because the point is that you went. A live photo taken on site, with a timestamp after acceptance, is the simplest honest proof. Gallery uploads and screenshots are rejected automatically.',
      },
      {
        q: 'What is the 500m rule?',
        a: 'Your submission GPS is checked against the quest coordinates server-side and must be within 500 metres. It is a generous radius on purpose — close enough to count, wide enough to let you find the good angle.',
      },
      {
        q: 'What happens if my submission is rejected?',
        a: 'You get one resubmission on the same quest with a clear reason. Most submissions clear automatically; a small share go to a human reviewer, and either path credits the same XP exactly once.',
      },
    ],
  },
  {
    title: 'POINTS & DROPS',
    color: '#FF8A72',
    items: [
      {
        q: 'Where do my points live?',
        a: 'In an append-only ledger. Nothing is ever edited or deleted; corrections are new reversing entries. That is why the balance and the ledger always reconcile to a difference of zero.',
      },
      {
        q: 'Can I be charged twice for one Drop?',
        a: 'No. Each open carries an idempotency key, so a repeated request returns the original result instead of creating a second charge. You can open up to two Drops per month.',
      },
      {
        q: 'Are the odds shown before I open?',
        a: 'Yes, always. The prize pool and each rarity probability are displayed on the Rewards page before you spend a single point. No hidden tables, no changing odds.',
      },
    ],
  },
  {
    title: 'PRIVACY & SAFETY',
    color: '#83D5F5',
    items: [
      {
        q: 'What do you track?',
        a: 'Only what the product needs, and only after you consent. With consent off, no UTM or event report is sent at all. The server also drops any report marked consent_given=false without storing it.',
      },
      {
        q: 'Can I get my data out or delete it?',
        a: 'Yes. GDPR export and deletion are built into the account flows. Deletion reverses ledger effects with new entries rather than erasing history, so the audit trail stays intact.',
      },
      {
        q: 'Is it safe to go to these places?',
        a: 'Quests are designed for public, walkable, daytime-friendly locations. Never trespass, never enter private property, and check the deadline and local conditions before you set off. Use your judgement — the playground is real life.',
      },
    ],
  },
];

/* ------------------------------- trust --------------------------------- */

export const TRUST_PILLARS = [
  {
    n: '01',
    title: 'Proof, not performance',
    body: 'Live photos, on-site GPS and timestamps keep the playground honest without turning it into a surveillance product.',
    color: '#C9F36B',
  },
  {
    n: '02',
    title: 'A ledger you can audit',
    body: 'Every point has an origin. Append-only entries, idempotent writes and a reconcile check mean balances never drift.',
    color: '#7777F7',
  },
  {
    n: '03',
    title: 'Consent is a hard gate',
    body: 'No analytics request leaves your browser until you say yes. Declining changes nothing about what you can do.',
    color: '#FF8A72',
  },
  {
    n: '04',
    title: 'Odds in plain sight',
    body: 'Mystery Drops publish their full prize pool and probabilities before you spend. Surprise is fun; hidden rules are not.',
    color: '#F4C96B',
  },
];

/* -------------------------------- about -------------------------------- */

export const ABOUT_INTRO = [
  'ROOIEE started with a small observation: the most memorable parts of a week are almost never the ones we planned. A detour, an unexpected conversation, a street we had no reason to walk down — those are the moments that stick.',
  'So we built a playground for them. Not another feed to scroll, but a collection of small, real-world invitations that nudge you one block further than you meant to go.',
  'Discover more. Do more. Live more. That is the whole product, and it fits in a sentence because it is meant to fit in an afternoon.',
];

export const ABOUT_TIMELINE = [
  { phase: 'DISCOVER', body: 'A quest catches your eye. It is specific, local and small enough to say yes to.', color: '#C9F36B' },
  { phase: 'PLAY', body: 'You go. A live photo and a line of text are all the proof we ask for.', color: '#7777F7' },
  { phase: 'CONNECT', body: 'The story becomes something you can share with the people who were there.', color: '#FF8A72' },
  { phase: 'COLLECT', body: 'XP, badges and Drops turn a small afternoon into something you keep.', color: '#F4C96B' },
];

/* --------------------------- reward reference --------------------------- */

/** Kept in sync with GET /blindbox/catalog (70 / 25 / 5). Shown before every open. */
export const REWARD_TIERS = [
  { label: 'COMMON', odds: '70%', color: 'var(--rx-mint)' },
  { label: 'RARE', odds: '25%', color: 'var(--rx-sky)' },
  { label: 'EPIC', odds: '5%', color: 'var(--rx-lavender)' },
];

export const REWARD_NOTE =
  'Two Drops per month, one idempotent charge each, and the full prize pool visible before you commit a single point.';
