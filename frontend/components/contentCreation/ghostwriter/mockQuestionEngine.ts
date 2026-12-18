import { GHOSTWRITER_POST_TYPES, MAX_GHOSTWRITER_QUESTIONS } from './ghostwriterConstants';
import type {
  GhostwriterAnswer,
  GhostwriterPostTypeId,
  GhostwriterQuestion,
  GhostwriterUnderstandingSummary,
} from './types';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Simulates network latency for question / summary fetches until the API exists. */
const MOCK_LATENCY_MS = 520;

const QUESTION_POOL: Record<GhostwriterPostTypeId, GhostwriterQuestion[]> = {
  personal_story: [
    {
      id: 'story_happened',
      prompt: 'What happened? Walk me through the situation in a few sentences.',
      inputType: 'text',
      placeholder: 'Describe the moment or event…',
    },
    {
      id: 'story_challenge',
      prompt: 'What challenge or tension did you face?',
      inputType: 'text_with_suggestions',
      allowCustomInput: true,
      suggestions: [
        'I was stuck and did not know the next step',
        'The team disagreed on direction',
        'I had to deliver under pressure',
        'External factors made it harder than expected',
      ],
      placeholder: 'Or describe your own challenge…',
    },
    {
      id: 'story_turning',
      prompt: 'What changed or shifted for you?',
      inputType: 'text',
      placeholder: 'What was the turning point?',
    },
    {
      id: 'story_lesson',
      prompt: 'What lesson did this experience teach you?',
      inputType: 'text_with_suggestions',
      allowCustomInput: true,
      suggestions: [
        'Speed matters more than perfection',
        'Communication prevents most problems',
        'Small bets reduce big risks',
        'Consistency beats intensity',
      ],
    },
    {
      id: 'story_audience',
      prompt: 'Who should this post resonate with most?',
      inputType: 'single_select',
      allowCustomInput: true,
      options: [
        { id: 'founders', label: 'Founders & operators', description: 'Building products or companies' },
        { id: 'developers', label: 'Developers & engineers', description: 'Technical builders' },
        { id: 'marketers', label: 'Marketers & creators', description: 'Growth and content' },
        { id: 'leaders', label: 'People leaders', description: 'Managers and executives' },
      ],
    },
    {
      id: 'story_tone',
      prompt: 'How should this post feel when someone reads it?',
      inputType: 'single_select',
      options: [
        { id: 'reflective', label: 'Reflective & honest', description: 'Thoughtful, grounded storytelling' },
        { id: 'professional', label: 'Professional & clear', description: 'Polished without being stiff' },
        { id: 'inspiring', label: 'Encouraging & uplifting', description: 'Motivating but not hype-heavy' },
        { id: 'direct', label: 'Direct & punchy', description: 'Short sentences, strong opinions' },
      ],
    },
    {
      id: 'story_cta',
      prompt: 'What do you want readers to do or think after reading?',
      inputType: 'multi_select',
      options: [
        { id: 'comment', label: 'Share their experience in comments' },
        { id: 'reflect', label: 'Reflect on a similar moment' },
        { id: 'apply', label: 'Apply one takeaway this week' },
        { id: 'connect', label: 'Connect or follow you' },
      ],
    },
  ],
  educational: [
    {
      id: 'edu_topic',
      prompt: 'What topic are you explaining?',
      inputType: 'text',
      placeholder: 'e.g. async communication, pricing strategy…',
    },
    {
      id: 'edu_misconception',
      prompt: 'What misconception do people often have about this?',
      inputType: 'text_with_suggestions',
      allowCustomInput: true,
      suggestions: [
        'People think more effort always means better results',
        'Everyone assumes the obvious answer is correct',
        'Most advice is oversimplified for LinkedIn',
        'The hard part is execution, not knowledge',
      ],
    },
    {
      id: 'edu_understand',
      prompt: 'What should people understand after reading your post?',
      inputType: 'text',
      placeholder: 'The core insight you want to land…',
    },
    {
      id: 'edu_example',
      prompt: 'Can you give a concrete example from your work or life?',
      inputType: 'text',
      placeholder: 'A specific situation that illustrates the point…',
    },
    {
      id: 'edu_takeaway',
      prompt: 'What is the single key takeaway?',
      inputType: 'text_with_suggestions',
      allowCustomInput: true,
      suggestions: [
        'Start smaller than you think',
        'Measure before you optimize',
        'Clarity beats cleverness',
        'Constraints improve creativity',
      ],
    },
    {
      id: 'edu_tone',
      prompt: 'How should this post sound?',
      inputType: 'single_select',
      options: [
        { id: 'teacher', label: 'Teacher mode', description: 'Clear, structured, helpful' },
        { id: 'peer', label: 'Peer-to-peer', description: 'Conversational expert' },
        { id: 'contrarian', label: 'Contrarian', description: 'Challenges common advice' },
      ],
    },
  ],
  thought_leadership: [
    {
      id: 'tl_belief',
      prompt: 'What belief or opinion are you putting forward?',
      inputType: 'text',
      placeholder: 'State your perspective plainly…',
    },
    {
      id: 'tl_why',
      prompt: 'Why do you believe this — what shaped your view?',
      inputType: 'text',
    },
    {
      id: 'tl_evidence',
      prompt: 'What evidence or experience supports your view?',
      inputType: 'text_with_suggestions',
      allowCustomInput: true,
      suggestions: [
        'Patterns I have seen across teams',
        'A project that failed or succeeded',
        'Data or metrics from real work',
        'Conversations with customers or peers',
      ],
    },
    {
      id: 'tl_counter',
      prompt: 'What would someone who disagrees say?',
      inputType: 'text',
      placeholder: 'The strongest counter-argument…',
    },
    {
      id: 'tl_tone',
      prompt: 'How bold should the tone be?',
      inputType: 'single_select',
      options: [
        { id: 'measured', label: 'Measured', description: 'Confident but open-minded' },
        { id: 'firm', label: 'Firm', description: 'Clear stance, respectful' },
        { id: 'provocative', label: 'Provocative', description: 'Strong hook, debate-friendly' },
      ],
    },
  ],
  career_lesson: [
    {
      id: 'career_situation',
      prompt: 'What situation or period does this lesson come from?',
      inputType: 'text',
    },
    {
      id: 'career_mistake',
      prompt: 'What did you get wrong at first?',
      inputType: 'text_with_suggestions',
      allowCustomInput: true,
      suggestions: [
        'I optimized for the wrong metric',
        'I avoided difficult conversations',
        'I said yes to too much',
        'I underestimated how long change takes',
      ],
    },
    {
      id: 'career_lesson',
      prompt: 'What would you tell your past self?',
      inputType: 'text',
    },
    {
      id: 'career_tone',
      prompt: 'How personal should this feel?',
      inputType: 'single_select',
      options: [
        { id: 'vulnerable', label: 'Open & vulnerable' },
        { id: 'balanced', label: 'Balanced professional' },
        { id: 'advisory', label: 'Advisory & mentor-like' },
      ],
    },
  ],
  startup_update: [
    {
      id: 'startup_what',
      prompt: 'What are you sharing — launch, milestone, learning, or pivot?',
      inputType: 'single_select',
      options: [
        { id: 'launch', label: 'Launch or release' },
        { id: 'milestone', label: 'Milestone or metric' },
        { id: 'learning', label: 'Lesson learned' },
        { id: 'pivot', label: 'Direction change' },
      ],
    },
    {
      id: 'startup_detail',
      prompt: 'What happened, and why does it matter?',
      inputType: 'text',
    },
    {
      id: 'startup_audience',
      prompt: 'Who is this update for?',
      inputType: 'multi_select',
      options: [
        { id: 'customers', label: 'Customers & users' },
        { id: 'investors', label: 'Investors & advisors' },
        { id: 'talent', label: 'Potential hires' },
        { id: 'peers', label: 'Founder peers' },
      ],
    },
    {
      id: 'startup_tone',
      prompt: 'What tone fits this update?',
      inputType: 'single_select',
      options: [
        { id: 'humble', label: 'Humble & transparent' },
        { id: 'excited', label: 'Excited but grounded' },
        { id: 'analytical', label: 'Analytical & factual' },
      ],
    },
  ],
  achievement: [
    {
      id: 'achieve_what',
      prompt: 'What did you achieve?',
      inputType: 'text',
    },
    {
      id: 'achieve_journey',
      prompt: 'What made it hard or meaningful along the way?',
      inputType: 'text',
    },
    {
      id: 'achieve_share',
      prompt: 'What do you want others to take from this?',
      inputType: 'text_with_suggestions',
      allowCustomInput: true,
      suggestions: [
        'Celebrate progress, not just outcomes',
        'Persistence compounds',
        'Ask for help earlier',
        'Define success on your own terms',
      ],
    },
    {
      id: 'achieve_tone',
      prompt: 'How should gratitude or humility show up?',
      inputType: 'single_select',
      options: [
        { id: 'team', label: 'Credit the team heavily' },
        { id: 'mixed', label: 'Proud but grounded' },
        { id: 'minimal', label: 'Minimal celebration, focus on lesson' },
      ],
    },
  ],
  learning: [
    {
      id: 'learn_what',
      prompt: 'What did you recently learn?',
      inputType: 'text',
    },
    {
      id: 'learn_trigger',
      prompt: 'What triggered this learning?',
      inputType: 'text_with_suggestions',
      allowCustomInput: true,
      suggestions: [
        'A project that did not go as planned',
        'Feedback from a manager or peer',
        'A book, course, or conversation',
        'Trying something new and failing',
      ],
    },
    {
      id: 'learn_apply',
      prompt: 'How are you applying it now?',
      inputType: 'text',
    },
    {
      id: 'learn_tone',
      prompt: 'Preferred tone for this post?',
      inputType: 'single_select',
      options: [
        { id: 'curious', label: 'Curious explorer' },
        { id: 'practical', label: 'Practical how-to' },
        { id: 'story', label: 'Short story format' },
      ],
    },
  ],
  opinion: [
    {
      id: 'opinion_topic',
      prompt: 'What topic are you taking a stance on?',
      inputType: 'text',
    },
    {
      id: 'opinion_stance',
      prompt: 'What is your position in one sentence?',
      inputType: 'text',
    },
    {
      id: 'opinion_why',
      prompt: 'Why does this matter right now?',
      inputType: 'text',
    },
    {
      id: 'opinion_tone',
      prompt: 'How should this opinion land?',
      inputType: 'single_select',
      options: [
        { id: 'diplomatic', label: 'Diplomatic' },
        { id: 'direct', label: 'Direct' },
        { id: 'bold', label: 'Bold & debate-ready' },
      ],
    },
  ],
};

function pickQuestions(
  postType: GhostwriterPostTypeId,
  questionIndex: number
): GhostwriterQuestion | null {
  const pool = QUESTION_POOL[postType] ?? QUESTION_POOL.personal_story;
  if (questionIndex >= MAX_GHOSTWRITER_QUESTIONS) return null;

  const base = pool[questionIndex % pool.length];
  if (!base) return null;

  return {
    ...base,
    id: `${base.id}_${questionIndex}`,
  };
}

export async function fetchNextGhostwriterQuestion(input: {
  postType: GhostwriterPostTypeId;
  coreIdea: string;
  answers: GhostwriterAnswer[];
  questionIndex: number;
}): Promise<GhostwriterQuestion | null> {
  await delay(MOCK_LATENCY_MS);

  const { postType, questionIndex, answers } = input;
  const pool = QUESTION_POOL[postType] ?? QUESTION_POOL.personal_story;

  if (questionIndex >= MAX_GHOSTWRITER_QUESTIONS) return null;
  if (questionIndex >= pool.length && questionIndex >= 4) return null;

  return pickQuestions(postType, questionIndex);
}

export async function fetchGhostwriterSummary(input: {
  postType: GhostwriterPostTypeId;
  coreIdea: string;
  answers: GhostwriterAnswer[];
}): Promise<GhostwriterUnderstandingSummary> {
  await delay(MOCK_LATENCY_MS + 200);

  const postLabel =
    GHOSTWRITER_POST_TYPES.find((p) => p.id === input.postType)?.title ?? 'Post';

  const answerSnippets = input.answers
    .slice(0, 4)
    .map((a) => {
      const v = Array.isArray(a.value) ? a.value.join(', ') : a.value;
      return v.trim();
    })
    .filter(Boolean);

  const bullets = [
    `Post type: ${postLabel}`,
    `Core topic: ${input.coreIdea.trim()}`,
    ...answerSnippets.map((s) =>
      s.length > 120 ? `${s.slice(0, 117)}…` : s
    ),
    'Ready to generate a LinkedIn draft from your answers.',
  ].filter(Boolean);

  const trimmedBullets = bullets.slice(0, 6);
  return {
    overallSummary: `A ${postLabel.toLowerCase()} post about ${input.coreIdea.trim().slice(0, 80)}.`,
    sections: trimmedBullets.map((detail, i) => ({
      title: i === 0 ? 'Overview' : `Point ${i}`,
      detail,
    })),
    bullets: trimmedBullets,
  };
}

export async function fetchGhostwriterDraft(input: {
  postType: GhostwriterPostTypeId;
  coreIdea: string;
  answers: GhostwriterAnswer[];
  summary: GhostwriterUnderstandingSummary;
}): Promise<string> {
  await delay(2400);

  const hook = input.coreIdea.trim().split(/[.!?]/)[0]?.trim() || 'Something shifted for me recently.';

  return `${hook}

${input.answers
  .slice(0, 3)
  .map((a) => {
    const v = Array.isArray(a.value) ? a.value.join(', ') : a.value;
    return v.trim();
  })
  .filter(Boolean)
  .join('\n\n')}

Here's what I took away:

→ Clarity beats perfection when you're building in public
→ Small, consistent steps compound faster than big bets
→ The best posts start with what you actually lived — not what sounds impressive

If this resonated, I'd love to hear your version in the comments.

#linkedin #writing #growth`;
}
