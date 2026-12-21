import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_FREE_MODEL,
  DEFAULT_VERIFIER_MODEL,
  FALLBACK_GENERATOR_MODELS,
  FALLBACK_VERIFIER_MODEL,
  SECONDARY_VERIFIER_MODEL,
  checkRiddleQuality,
  generateRiddleFromOpenRouter,
  handleRiddleHealthRequest,
  handleRiddlePostRequest,
  normalizeOpenRouterKey,
  resolveFreeModel,
} from '../api/riddle.ts';
import { FALLBACK_RIDDLES } from '../src/data/fallbackRiddles.ts';
import { computePollStats, generateSimulatedBaseVotes } from '../src/lib/pollMath.ts';
import { buildMergedCuratedDeck, pickFallbackRiddle } from '../src/lib/riddleClient.ts';
import {
  isDuplicateStem,
  parseAndValidateRiddlePayload,
  shuffleRiddleOptions,
  validateRiddleObject,
} from '../src/lib/riddleSchema.ts';

const PASS_CRITIC_JSON = {
  factAndLogicCheck: 'All clues, mechanics, and physical details hold accurately.',
  distractorCheck: 'Each wrong option fails at least one clue.',
  categoryCheck: 'Matches category with no answer leak.',
  pass: true,
  confidence: 5,
  issues: [],
};

function isCriticRequest(init?: RequestInit): boolean {
  const body = init?.body ? String(init.body) : '';
  return body.includes('puzzle fact-checker and logic critic');
}

function mockJsonReply(contentObj: unknown, model = 'nvidia/nemotron-3.5-lightning:free'): Response {
  return new Response(
    JSON.stringify({
      model,
      choices: [{ message: { content: JSON.stringify(contentObj) } }],
    }),
    { status: 200 }
  );
}

const VALID_SAMPLE_JSON = {
  riddle: 'I turn once on a tiny brass hinge beside your winter sleeve.\nPress my spring clasp shut to hold two stubborn hems together.\nOpen my toothless jaw and the loose cloth slides free.',
  category: 'Everyday Objects',
  difficulty: 'medium',
  hint: 'Look for a quiet fastener tucked along a lapel or collar.',
  options: [
    { id: 'A', text: 'A collar clip' },
    { id: 'B', text: 'A silk button' },
    { id: 'C', text: 'A cuff toggle' },
    { id: 'D', text: 'A belt slider' },
  ],
  correctOptionId: 'A',
  explanation: 'A hinged spring collar clip holds hems firmly with a toothless jaw, whereas buttons, toggles, and sliders lack a spring hinge.',
};

test('all 60 curated fallback riddles pass strict schema, quality, and category balance checks', () => {
  assert.equal(FALLBACK_RIDDLES.length, 60);
  const categoryCounts = new Map<string, number>();
  const difficulties = new Set<string>();
  const seenStems: string[] = [];

  for (const item of FALLBACK_RIDDLES) {
    const res = validateRiddleObject(item);
    assert.equal(res.ok, true, `Fallback riddle failed validation: ${!res.ok ? res.reason : ''}`);
    if (res.ok) {
      assert.equal(isDuplicateStem(res.riddle.riddle, seenStems), false, 'Duplicate fallback stem detected');
      const quality = checkRiddleQuality(res.riddle, { strictBalance: true });
      assert.equal(
        quality.ok,
        true,
        `Fallback riddle failed quality check (${res.riddle.category}: "${res.riddle.riddle.slice(0, 40)}"): ${!quality.ok ? quality.reason : ''}`
      );
      seenStems.push(res.riddle.riddle);
      categoryCounts.set(res.riddle.category, (categoryCounts.get(res.riddle.category) ?? 0) + 1);
      difficulties.add(res.riddle.difficulty);
    }
  }

  assert.deepEqual([...categoryCounts.keys()].sort(), [
    'Everyday Objects',
    'Lateral Thinking',
    'Logic',
    'Wordplay',
  ]);
  for (const [cat, count] of categoryCounts.entries()) {
    assert.equal(count, 15, `Expected 15 curated riddles in ${cat}, got ${count}`);
  }
  assert.deepEqual([...difficulties].sort(), ['easy', 'hard', 'medium']);
});

test('buildMergedCuratedDeck deduplicates overlapping daily stems and same-category Everyday Objects answers', () => {
  const dailySample = [
    FALLBACK_RIDDLES[1], // drawer duplicate
    {
      riddle: 'Two rows of metal teeth lock together when a pull tab climbs upward.',
      category: 'Everyday Objects',
      difficulty: 'easy' as const,
      hint: 'Check the front of a winter coat.',
      options: [
        { id: 'A' as const, text: 'Velcro' },
        { id: 'B' as const, text: 'Zipper' },
        { id: 'C' as const, text: 'Buckle' },
        { id: 'D' as const, text: 'Shoelace' },
      ],
      correctOptionId: 'B' as const,
      explanation: 'A zipper locks opposing teeth with a moving pull tab.',
    },
    {
      riddle: 'A fresh brass key turns twice inside a garden gate bolt.',
      category: 'Everyday Objects',
      difficulty: 'easy' as const,
      hint: 'Used when locking a backyard fence.',
      options: [
        { id: 'A' as const, text: 'A gate latch' },
        { id: 'B' as const, text: 'A rain gauge' },
        { id: 'C' as const, text: 'A wind chime' },
        { id: 'D' as const, text: 'A hose reel' },
      ],
      correctOptionId: 'A' as const,
      explanation: 'A keyed gate latch secures a garden gate with a brass cylinder.',
    },
  ];

  const merged = buildMergedCuratedDeck(dailySample, FALLBACK_RIDDLES);
  // 60 curated - 1 duplicate drawer stem - 1 duplicate Zipper Everyday Objects = 58 + 3 daily = 61
  assert.equal(merged.length, 61);
  assert.equal(merged[0]?.source, 'daily');
  assert.equal(merged.filter((m) => m.source === 'daily').length, 3);
});

test('parseAndValidateRiddlePayload strips markdown code fences and surrounding prose', () => {
  const fenced = `Sure! Here is your riddle:\n\`\`\`json\n${JSON.stringify(VALID_SAMPLE_JSON)}\n\`\`\`\nEnjoy!`;
  const res = parseAndValidateRiddlePayload(fenced);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.riddle.category, 'Everyday Objects');
    assert.equal(res.riddle.difficulty, 'medium');
    assert.equal(res.riddle.options.length, 4);
    assert.equal(res.riddle.correctOptionId, 'A');
  }
});

test('parseAndValidateRiddlePayload rejects duplicate options and bad difficulty', () => {
  const dupOpts = {
    ...VALID_SAMPLE_JSON,
    options: [
      { id: 'A', text: 'Same answer' },
      { id: 'B', text: 'same answer' },
      { id: 'C', text: 'Third' },
      { id: 'D', text: 'Fourth' },
    ],
  };
  assert.equal(parseAndValidateRiddlePayload(JSON.stringify(dupOpts)).ok, false);

  const badDiff = { ...VALID_SAMPLE_JSON, difficulty: 'impossible' };
  assert.equal(parseAndValidateRiddlePayload(JSON.stringify(badDiff)).ok, false);
});

test('shuffleRiddleOptions randomizes order while preserving correct answer text and A-D IDs', () => {
  const base = validateRiddleObject(VALID_SAMPLE_JSON);
  assert.equal(base.ok, true);
  if (!base.ok) return;

  const correctText = base.riddle.options.find((o) => o.id === base.riddle.correctOptionId)?.text;
  const shuffled = shuffleRiddleOptions(base.riddle, () => 0.12);
  assert.deepEqual(
    shuffled.options.map((o) => o.id),
    ['A', 'B', 'C', 'D']
  );
  const newCorrectText = shuffled.options.find((o) => o.id === shuffled.correctOptionId)?.text;
  assert.equal(newCorrectText, correctText);
  assert.notEqual(shuffled.correctOptionId, 'A');
});

test('computePollStats always sums to 100% and increments selected vote', () => {
  const baseVotes = generateSimulatedBaseVotes('r-12345678', 'medium', 2);
  const options = [{ id: 'A' as const }, { id: 'B' as const }, { id: 'C' as const }, { id: 'D' as const }];
  const stats = computePollStats(baseVotes, options, 'B');
  const sumPct = stats.percentages.reduce((a, b) => a + b, 0);
  assert.equal(sumPct, 100);
  assert.equal(stats.total, baseVotes.reduce((a, b) => a + b, 0) + 1);
  assert.equal(stats.counts[1], baseVotes[1] + 1);
});

test('normalizeOpenRouterKey and resolveFreeModel enforce strictly free routing', () => {
  assert.equal(
    normalizeOpenRouterKey('  OPENROUTER_API_KEY="sk-or-test-123"\n '),
    'sk-or-test-123'
  );
  assert.equal(DEFAULT_FREE_MODEL, 'z-ai/glm-5.3:free');
  assert.equal(DEFAULT_VERIFIER_MODEL, 'z-ai/glm-5.3:free');
  assert.equal(FALLBACK_VERIFIER_MODEL, 'prime-intellect/intellect-4:free');
  assert.equal(SECONDARY_VERIFIER_MODEL, 'google/gemma-4-31b-it:free');
  assert.equal(FALLBACK_GENERATOR_MODELS.includes('google/gemma-4-26b-a4b-it:free'), true);
  assert.equal(FALLBACK_GENERATOR_MODELS.includes('google/gemma-4-31b-it:free'), true);
  assert.equal(FALLBACK_GENERATOR_MODELS.includes('recursive/flint-v1.1:free'), false);
  assert.equal(FALLBACK_GENERATOR_MODELS.includes('nvidia/nemotron-3.5-lightning:free'), false);
  assert.equal(resolveFreeModel(undefined), 'z-ai/glm-5.3:free');
  assert.equal(resolveFreeModel('openrouter/free'), 'openrouter/free');
  assert.equal(resolveFreeModel('nvidia/nemotron-3-ultra-550b-a55b:free'), 'nvidia/nemotron-3-ultra-550b-a55b:free');
  assert.equal(resolveFreeModel('openai/gpt-4o'), DEFAULT_FREE_MODEL);
  assert.equal(resolveFreeModel('anthropic/claude-3.5-sonnet'), DEFAULT_FREE_MODEL);
});

test('health endpoint never leaks OPENROUTER_API_KEY', async () => {
  const secret = 'sk-or-super-secret-value-999';
  const res = handleRiddleHealthRequest({ OPENROUTER_API_KEY: secret });
  const text = await res.text();
  assert.equal(text.includes(secret), false);
  const json = JSON.parse(text) as {
    configured: boolean;
    model: string;
    generatorFallbacks: string[];
    verifierModel: string;
    verifierFallbacks: string[];
    criticEnabled: boolean;
    freeOnly: boolean;
  };
  assert.equal(json.configured, true);
  assert.equal(json.model, 'z-ai/glm-5.3:free');
  assert.equal(json.verifierModel, 'z-ai/glm-5.3:free');
  assert.equal(json.verifierFallbacks.includes('prime-intellect/intellect-4:free'), true);
  assert.equal(json.verifierFallbacks.includes('nvidia/nemotron-3.5-lightning:free'), true);
  assert.equal(json.generatorFallbacks.includes('openrouter/free'), true);
  assert.equal(json.criticEnabled, true);
  assert.equal(json.freeOnly, true);
});

test('server returns MISSING_KEY cleanly when OPENROUTER_API_KEY is absent', async () => {
  const res = await handleRiddlePostRequest(
    new Request('http://localhost/api/riddle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ category: 'Logic', difficulty: 'easy', recentStems: [] }),
    }),
    { env: {} }
  );
  assert.equal(res.status, 503);
  const json = (await res.json()) as { ok: boolean; code: string };
  assert.equal(json.ok, false);
  assert.equal(json.code, 'MISSING_KEY');
});

test('server rotates to healthy free generator fallback on HTTP 429', async () => {
  const modelsTried: string[] = [];

  const result = await generateRiddleFromOpenRouter(
    { category: 'Any', difficulty: 'medium', recentStems: [] },
    {
      env: { OPENROUTER_API_KEY: 'sk-or-fake-key' },
      sleepFn: async () => {},
      rngFn: () => 0.4,
      fetchFn: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as { model: string };
        if (isCriticRequest(init)) {
          assert.equal(body.model, 'z-ai/glm-5.3:free');
          return mockJsonReply(PASS_CRITIC_JSON, 'z-ai/glm-5.3:free');
        }
        modelsTried.push(body.model);
        if (modelsTried.length === 1) {
          return new Response(JSON.stringify({ error: { message: 'Rate limit' } }), {
            status: 429,
          });
        }
        return mockJsonReply(VALID_SAMPLE_JSON, body.model);
      },
    }
  );

  assert.deepEqual(modelsTried, ['z-ai/glm-5.3:free', 'google/gemma-4-26b-a4b-it:free']);
  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
  if (result.body.ok) {
    assert.equal(result.body.model, 'google/gemma-4-26b-a4b-it:free');
  }
});

test('server returns RATE_LIMITED after exhausting all free generators', async () => {
  let calls = 0;
  const result = await generateRiddleFromOpenRouter(
    { category: 'Wordplay', difficulty: 'hard', recentStems: [] },
    {
      env: { OPENROUTER_API_KEY: 'sk-or-fake-key' },
      sleepFn: async () => {},
      rngFn: () => 0.1,
      fetchFn: async () => {
        calls += 1;
        return new Response(JSON.stringify({ error: { message: 'Provider overloaded' } }), {
          status: 429,
        });
      },
    }
  );

  // 3 models with 0 retries + final model with 2 retries = 6 calls
  assert.equal(calls, 6);
  assert.equal(result.status, 429);
  assert.equal(result.body.ok, false);
  if (!result.body.ok) {
    assert.equal(result.body.code, 'RATE_LIMITED');
  }
});

test('server retries once on malformed JSON then succeeds with valid response', async () => {
  let calls = 0;
  const result = await generateRiddleFromOpenRouter(
    { category: 'Logic', difficulty: 'easy', recentStems: [] },
    {
      env: { OPENROUTER_API_KEY: 'sk-or-fake-key' },
      sleepFn: async () => {},
      rngFn: () => 0.7,
      fetchFn: async (_url, init) => {
        if (isCriticRequest(init)) {
          return mockJsonReply(PASS_CRITIC_JSON);
        }
        calls += 1;
        const content =
          calls === 1 ? 'Not JSON at all, sorry!' : JSON.stringify(VALID_SAMPLE_JSON);
        return new Response(
          JSON.stringify({
            model: 'openrouter/free',
            choices: [{ message: { content } }],
          }),
          { status: 200 }
        );
      },
    }
  );

  assert.equal(calls, 2);
  assert.equal(result.status, 200);
  assert.equal(result.body.ok, true);
});

test('server fails fast on HTTP 401 without leaking secret key', async () => {
  const secret = 'sk-or-do-not-leak-me';
  let calls = 0;
  const result = await generateRiddleFromOpenRouter(
    { category: 'Any', difficulty: 'any', recentStems: [] },
    {
      env: { OPENROUTER_API_KEY: secret },
      sleepFn: async () => {},
      fetchFn: async () => {
        calls += 1;
        return new Response(JSON.stringify({ error: { message: 'Unauthorized' } }), {
          status: 401,
        });
      },
    }
  );

  assert.equal(calls, 1);
  assert.equal(result.status, 401);
  assert.equal(JSON.stringify(result.body).includes(secret), false);
});

test('pickFallbackRiddle honors category/difficulty filters and avoids recent stems', () => {
  const first = pickFallbackRiddle({ category: 'Wordplay', difficulty: 'medium' }, [], () => 0);
  assert.equal(first.category, 'Wordplay');
  assert.equal(first.difficulty, 'medium');
  const second = pickFallbackRiddle(
    { category: 'Wordplay', difficulty: 'medium' },
    [first.riddle],
    () => 0
  );
  assert.notEqual(second.stemKey, first.stemKey);
  assert.equal(second.source, 'fallback');
});

test('server accepts wrapped/object-map 4-option payloads and still rejects 3-option arrays', async () => {
  const wrappedResult = await generateRiddleFromOpenRouter(
    { category: 'Logic', difficulty: 'medium', recentStems: [] },
    {
      env: { OPENROUTER_API_KEY: 'sk-or-fake-key' },
      sleepFn: async () => {},
      rngFn: () => 0.3,
      fetchFn: async (_url, init) => {
        if (isCriticRequest(init)) {
          return mockJsonReply(PASS_CRITIC_JSON);
        }
        return mockJsonReply({
          riddles: [
            {
              ...VALID_SAMPLE_JSON,
              options: {
                A: 'A collar clip',
                B: 'A silk button',
                C: 'A cuff toggle',
                D: 'A belt slider',
              },
            },
          ],
        });
      },
    }
  );
  assert.equal(wrappedResult.status, 200);
  assert.equal(wrappedResult.body.ok, true);

  const threeOptsResult = await generateRiddleFromOpenRouter(
    { category: 'Logic', difficulty: 'medium', recentStems: [] },
    {
      env: { OPENROUTER_API_KEY: 'sk-or-fake-key' },
      sleepFn: async () => {},
      rngFn: () => 0.3,
      fetchFn: async () =>
        new Response(
          JSON.stringify({
            model: 'nvidia/nemotron-3.5-lightning:free',
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    ...VALID_SAMPLE_JSON,
                    options: VALID_SAMPLE_JSON.options.slice(0, 3),
                  }),
                },
              },
            ],
          }),
          { status: 200 }
        ),
    }
  );
  assert.equal(threeOptsResult.status, 502);
  assert.equal(threeOptsResult.body.ok, false);
});

test('checkRiddleQuality rejects clichés, banned classic answers, overlapping distractors, and answer leaks', () => {
  // Textbook cliché stem + overlapping map/atlas/globe distractors
  const globeCliche = checkRiddleQuality({
    riddle: 'I have cities, but no houses. I have mountains, but no trees. What am I?',
    category: 'Lateral Thinking',
    difficulty: 'medium',
    hint: 'It represents the world.',
    options: [
      { id: 'A', text: 'An atlas' },
      { id: 'B', text: 'A globe' },
      { id: 'C', text: 'A map' },
      { id: 'D', text: 'A chart' },
    ],
    correctOptionId: 'B',
    explanation: 'A globe shows cities and mountains without real houses or trees.',
  });
  assert.equal(globeCliche.ok, false);
  if (!globeCliche.ok) assert.equal(globeCliche.hard, true);

  // Overlapping book/novel/biography/comic book distractors even without cliché stem
  const overlapCheck = checkRiddleQuality({
    riddle: 'Shelves bend under my sewn signatures in a hushed room.\nReaders bookmark chapter twelve before turning off the lamp.',
    category: 'Everyday Objects',
    difficulty: 'easy',
    hint: 'Borrowed from a quiet desk or shelf.',
    options: [
      { id: 'A', text: 'A comic book' },
      { id: 'B', text: 'A biography' },
      { id: 'C', text: 'A thriller' },
      { id: 'D', text: 'A pamphlet' },
    ],
    correctOptionId: 'C',
    explanation: 'Readers bookmark chapter twelve of a thriller before turning off the lamp.',
  });
  assert.equal(overlapCheck.ok, false);
  if (!overlapCheck.ok) assert.equal(overlapCheck.hard, true);

  // Direct single-word answer leak in riddle or hint
  const singleWordLeak = checkRiddleQuality({
    riddle: 'I click loudly twice beside the zipper when winter winds rush past.',
    category: 'Everyday Objects',
    difficulty: 'easy',
    hint: 'It sits neatly beside a brass zipper.',
    options: [
      { id: 'A', text: 'A zipper' },
      { id: 'B', text: 'A magnet' },
      { id: 'C', text: 'A buckle' },
      { id: 'D', text: 'A thimble' },
    ],
    correctOptionId: 'A',
    explanation: 'A zipper joins fabric edges quickly with interlocking teeth.',
  });
  assert.equal(singleWordLeak.ok, false);
  if (!singleWordLeak.ok) assert.equal(singleWordLeak.hard, true);

  // Length skew triggers soft rejection
  const skewed = checkRiddleQuality(
    {
      riddle: 'In five letters, reversing me changes drifting water into a forest hunter.',
      category: 'Wordplay',
      difficulty: 'medium',
      hint: 'Spell each candidate backward.',
      options: [
        { id: 'A', text: 'A long verbose giveaway dictionary entry phrase' },
        { id: 'B', text: 'Tide' },
        { id: 'C', text: 'Step' },
        { id: 'D', text: 'Note' },
      ],
      correctOptionId: 'A',
      explanation: 'Example verifying length skew triggers soft retry.',
    },
    { strictBalance: true }
  );
  assert.equal(skewed.ok, false);
  if (!skewed.ok) assert.equal(skewed.hard, false);
});

test('server retries once when first model reply is a textbook cliché and returns clean second attempt', async () => {
  let calls = 0;
  const res = await generateRiddleFromOpenRouter(
    { category: 'Everyday Objects', difficulty: 'medium', recentStems: [] },
    {
      env: { OPENROUTER_API_KEY: 'sk-or-fake-key' },
      sleepFn: async () => {},
      rngFn: () => 0.4,
      fetchFn: async (_url, init) => {
        if (isCriticRequest(init)) {
          return mockJsonReply(PASS_CRITIC_JSON);
        }
        calls += 1;
        const payload =
          calls === 1
            ? {
                riddle: 'I have a spine but no bones and rest on a wooden shelf.',
                category: 'Everyday Objects',
                difficulty: 'easy',
                hint: 'You turn my pages.',
                options: [
                  { id: 'A', text: 'A novel' },
                  { id: 'B', text: 'A biography' },
                  { id: 'C', text: 'A dictionary' },
                  { id: 'D', text: 'A comic book' },
                ],
                correctOptionId: 'A',
                explanation: 'A novel has a spine without bones and pages you turn.',
              }
            : VALID_SAMPLE_JSON;
        return mockJsonReply(payload);
      },
    }
  );

  assert.equal(calls, 2);
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  if (res.body.ok) {
    assert.equal(res.body.attempts, 2);
    assert.equal(res.body.verified, true);
  }
});

test('2nd-pass critic rejects flawed riddle, retries, and passes verified replacement', async () => {
  let genCalls = 0;
  let criticCalls = 0;
  const res = await generateRiddleFromOpenRouter(
    { category: 'Wordplay', difficulty: 'medium', recentStems: [] },
    {
      env: {
        OPENROUTER_API_KEY: 'sk-or-fake-key',
        OPENROUTER_VERIFIER_MODEL: 'openai/gpt-4o', // paid override must be ignored
      },
      sleepFn: async () => {},
      rngFn: () => 0.5,
      fetchFn: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as { model: string };
        if (isCriticRequest(init)) {
          assert.equal(body.model, 'z-ai/glm-5.3:free');
          criticCalls += 1;
          if (criticCalls === 1) {
            return mockJsonReply({
              factAndLogicCheck: 'STRAW has 5 letters, not 8.',
              distractorCheck: 'WOLF reverses to FLOW, which is also a valid English word.',
              categoryCheck: 'Wordplay reversal is broken.',
              pass: false,
              confidence: 5,
              issues: ['Wrong letter count (5 vs 8)', 'Distractor WOLF also reverses into FLOW'],
            }, 'z-ai/glm-5.3:free');
          }
          return mockJsonReply(
            { ...PASS_CRITIC_JSON, confidence: 4, issues: ['Minor: strong distractor'] },
            'z-ai/glm-5.3:free'
          );
        }
        assert.equal(body.model, 'z-ai/glm-5.3:free');
        genCalls += 1;
        return mockJsonReply(VALID_SAMPLE_JSON, 'z-ai/glm-5.3:free');
      },
    }
  );

  assert.equal(genCalls, 2);
  assert.equal(criticCalls, 2);
  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  if (res.body.ok) {
    assert.equal(res.body.verified, true);
    assert.equal(res.body.attempts, 2);
  }
});

test('2nd-pass critic fails closed (502) when both attempts are rejected', async () => {
  const res = await generateRiddleFromOpenRouter(
    { category: 'Logic', difficulty: 'hard', recentStems: [] },
    {
      env: { OPENROUTER_API_KEY: 'sk-or-fake-key' },
      sleepFn: async () => {},
      rngFn: () => 0.5,
      fetchFn: async (_url, init) => {
        if (isCriticRequest(init)) {
          return mockJsonReply({
            factAndLogicCheck: 'Middle digits were not actually reversed.',
            distractorCheck: 'Ambiguous.',
            categoryCheck: 'Logic fails.',
            pass: false,
            confidence: 2,
            issues: ['Constraint mismatch'],
          });
        }
        return mockJsonReply(VALID_SAMPLE_JSON);
      },
    }
  );

  assert.equal(res.status, 502);
  assert.equal(res.body.ok, false);
});

test('verifier falls back cleanly from glm-5.3:free to intellect-4:free on HTTP 429', async () => {
  const verifierModelsTried: string[] = [];
  const res = await generateRiddleFromOpenRouter(
    { category: 'Everyday Objects', difficulty: 'medium', recentStems: [] },
    {
      env: { OPENROUTER_API_KEY: 'sk-or-fake-key' },
      sleepFn: async () => {},
      rngFn: () => 0.4,
      fetchFn: async (_url, init) => {
        const body = JSON.parse(String(init?.body)) as { model: string };
        if (isCriticRequest(init)) {
          verifierModelsTried.push(body.model);
          if (body.model === 'z-ai/glm-5.3:free') {
            return new Response(JSON.stringify({ error: { message: 'Busy' } }), { status: 429 });
          }
          return mockJsonReply(PASS_CRITIC_JSON, body.model);
        }
        return mockJsonReply(VALID_SAMPLE_JSON, body.model);
      },
    }
  );

  assert.equal(res.status, 200);
  assert.equal(res.body.ok, true);
  if (res.body.ok) {
    assert.equal(res.body.verifierModel, 'prime-intellect/intellect-4:free');
  }
  assert.equal(verifierModelsTried.includes('z-ai/glm-5.3:free'), true);
  assert.equal(verifierModelsTried.includes('prime-intellect/intellect-4:free'), true);
});
