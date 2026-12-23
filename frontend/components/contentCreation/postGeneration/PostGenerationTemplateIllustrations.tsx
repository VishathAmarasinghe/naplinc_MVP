import * as React from 'react';
import type { PostGenerationTemplateMethodId } from '../postGenerationRoutes';
import { cn } from '@/lib/utils';

/**
 * Every scene is drawn from one accent colour. The tints are mixed with the card
 * colour, so the artwork follows light and dark mode without separate versions.
 */
const PAPER = 'var(--art-paper)';
/** For marks drawn on top of the accent colour, light in both themes. */
const ON_ACCENT = 'var(--art-on-accent)';
const LINE = 'var(--art-line)';
const SOFT = 'var(--art-soft)';
const MID = 'var(--art-mid)';
const ACCENT = 'var(--art-accent)';

const PALETTE = {
  '--art-paper': 'color-mix(in oklab, var(--card) 94%, var(--art-accent))',
  '--art-on-accent': 'color-mix(in oklab, white 95%, var(--art-accent))',
  '--art-line': 'color-mix(in oklab, var(--card) 80%, var(--art-accent))',
  '--art-soft': 'color-mix(in oklab, var(--card) 66%, var(--art-accent))',
  '--art-mid': 'color-mix(in oklab, var(--card) 38%, var(--art-accent))',
} as React.CSSProperties;

const SHADOW = 'drop-shadow-[0_5px_8px_color-mix(in_oklab,var(--art-accent)_24%,transparent)]';

function Sparkle({
  x,
  y,
  size,
  fill = ACCENT,
}: {
  x: number;
  y: number;
  size: number;
  fill?: string;
}) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${size})`}
      d="M0 -1C.12 -.3 .3 -.12 1 0C.3 .12 .12 .3 0 1C-.12 .3 -.3 .12 -1 0C-.3 -.12 -.12 -.3 0 -1Z"
      fill={fill}
    />
  );
}

/** Open book with one highlighted passage. */
function BookScene() {
  return (
    <>
      <g className={SHADOW}>
        <path
          d="M38 50C68 42 100 45 120 58C140 45 172 42 202 50V122C172 114 140 116 120 128C100 116 68 114 38 122Z"
          fill={ACCENT}
        />
        <path d="M120 52C102 38 72 36 46 42V112C72 106 102 108 120 121Z" fill={PAPER} />
        <path d="M120 52C138 38 168 36 194 42V112C168 106 138 108 120 121Z" fill={PAPER} />
        <path
          d="M120 52C113 46 105 43 96 41V109C105 111 113 115 120 121Z"
          fill={LINE}
          opacity=".6"
        />
      </g>
      <g strokeLinecap="round" strokeWidth="4">
        <path
          d="M58 56C70 54 82 54 93 57M58 84C70 82 82 82 93 85M58 97C66 96 74 95.5 82 96.5"
          stroke={LINE}
        />
        <path d="M58 70C70 68 82 68 93 71" stroke={ACCENT} strokeWidth="7" opacity=".55" />
        <path
          d="M136 61C141 59 147 57 153 56M136 75C148 70 165 68 182 70M136 89C148 84 165 82 182 84M136 102C145 98 156 96.5 167 96.5"
          stroke={LINE}
        />
      </g>
      <path d="M164 34H180V64L172 57L164 64Z" fill={ACCENT} />
      <Sparkle x={120} y={24} size={12} />
      <Sparkle x={140} y={36} size={5} fill={MID} />
      <Sparkle x={99} y={30} size={4} fill={MID} />
    </>
  );
}

/** A light bulb switching on in front of study notes. */
function LearningScene() {
  return (
    <>
      <g className={SHADOW}>
        <g transform="rotate(-9 66 82)">
          <rect x="38" y="48" width="60" height="70" rx="9" fill={PAPER} />
          <path
            d="M50 64H76M50 77H86M50 90H72"
            stroke={LINE}
            strokeWidth="4.5"
            strokeLinecap="round"
          />
        </g>
        <g transform="rotate(9 174 82)">
          <rect x="142" y="48" width="60" height="70" rx="9" fill={PAPER} />
          <path
            d="M156 103V91M168 103V82M180 103V72"
            stroke={SOFT}
            strokeWidth="7"
            strokeLinecap="round"
          />
          <path
            d="M155 74L168 66L182 60"
            stroke={ACCENT}
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>
      </g>
      <circle cx="120" cy="60" r="44" fill={ACCENT} opacity=".12" />
      <g className={SHADOW}>
        <path
          d="M120 26A34 34 0 0 1 141 86.7C136.5 90.5 135 94 135 99H105C105 94 103.5 90.5 99 86.7A34 34 0 0 1 120 26Z"
          fill={ACCENT}
        />
        <path
          d="M100 58A20 20 0 0 1 116 39"
          stroke={ON_ACCENT}
          strokeWidth="4"
          strokeLinecap="round"
          opacity=".7"
        />
        <path
          d="M114 98V77L107 68M126 98V77L133 68M114 77H126"
          stroke={ON_ACCENT}
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="105" y="102" width="30" height="7" rx="3.5" fill={MID} />
        <rect x="109" y="112" width="22" height="7" rx="3.5" fill={MID} />
      </g>
      <path
        d="M120 8V15M83 23L88 28M157 23L152 28"
        stroke={ACCENT}
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </>
  );
}

/** A favourite app tile with a heart, wired to the rest of the toolkit. */
function ToolScene() {
  return (
    <>
      <path
        d="M66 50H84C92 50 92 70 100 70M66 104H84C92 104 92 84 100 84M174 50H156C148 50 148 70 140 70M174 104H156C148 104 148 84 140 84"
        stroke={MID}
        strokeWidth="2.5"
        strokeDasharray="1 6"
        strokeLinecap="round"
      />
      <g className={SHADOW}>
        <rect x="32" y="33" width="36" height="36" rx="11" fill={PAPER} />
        <rect x="32" y="87" width="36" height="36" rx="11" fill={PAPER} />
        <rect x="172" y="33" width="36" height="36" rx="11" fill={PAPER} />
        <rect x="172" y="87" width="36" height="36" rx="11" fill={PAPER} />
        <rect x="84" y="41" width="72" height="72" rx="21" fill={ACCENT} />
      </g>
      <g stroke={MID} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
        <path d="M43 58L44 52L54 42L59 47L49 57Z" />
        <path d="M42 112V105M50 112V98M58 112V102" />
        <path d="M181 44H199V56H191L186 60V56H181Z" />
        <path d="M181 99H199M181 105H199M181 111H192" />
      </g>
      <path
        transform="translate(94 51) scale(2.17)"
        d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94Z"
        fill={ON_ACCENT}
      />
      <g className={SHADOW}>
        <circle cx="154" cy="42" r="16" fill={PAPER} />
        <path
          d="M154 51C147 46 144.5 42.5 144.5 39.2A5.2 5.2 0 0 1 154 36.5A5.2 5.2 0 0 1 163.5 39.2C163.5 42.5 161 46 154 51Z"
          fill={ACCENT}
        />
      </g>
    </>
  );
}

/** A winding climb to a flag on the summit. */
function StruggleScene() {
  return (
    <>
      <circle cx="182" cy="38" r="15" fill={SOFT} />
      <path d="M16 124L64 66L92 98L112 124Z" fill={SOFT} />
      <path d="M144 124L184 74L226 124Z" fill={SOFT} />
      <g className={SHADOW}>
        <path d="M52 124L117 40Q121 35 125 40L190 124Z" fill={ACCENT} />
        <path
          d="M121 37Q123 37.5 125 40L143 63L134 70L126 62L118 71L109 62L100 62L117 40Q119 37.5 121 37Z"
          fill={ON_ACCENT}
        />
      </g>
      <path
        d="M98 124C98 112 142 115 142 103C142 92 106 95 107 84C108 77 121 79 123 72"
        stroke={ON_ACCENT}
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="1 8"
      />
      <path d="M121 38V11" stroke={ACCENT} strokeWidth="3.5" strokeLinecap="round" />
      <path d="M122 11C131 6 137 16 148 11V26C137 31 131 21 122 26Z" fill={ACCENT} />
      <g className={SHADOW}>
        <path
          d="M44 48A9 9 0 0 1 54 37A13 13 0 0 1 78 39A7.5 7.5 0 0 1 80 54H50A7 7 0 0 1 44 48Z"
          fill={ON_ACCENT}
        />
      </g>
      <path d="M12 124H228" stroke={MID} strokeWidth="3" strokeLinecap="round" />
    </>
  );
}

/** A numbered tip list being ticked off. */
function TipsScene() {
  return (
    <>
      <g className={SHADOW}>
        <rect
          x="62"
          y="20"
          width="124"
          height="104"
          rx="13"
          fill={SOFT}
          transform="rotate(6 124 72)"
        />
        <rect x="56" y="18" width="124" height="106" rx="13" fill={PAPER} />
      </g>
      {[42, 71, 100].map((y, index) => {
        const done = index < 2;
        return (
          <g key={y} strokeLinecap="round" strokeLinejoin="round">
            <circle cx="77" cy={y} r="9.5" fill={done ? ACCENT : LINE} />
            {done ? (
              <path
                d={`M72.5 ${y}L76 ${y + 3.5}L82 ${y - 3.5}`}
                stroke={ON_ACCENT}
                strokeWidth="3"
              />
            ) : null}
            <path
              d={`M97 ${y - 5}H${done ? 150 : 140}`}
              stroke={done ? MID : SOFT}
              strokeWidth="5"
            />
            <path d={`M97 ${y + 6}H${done ? 164 : 156}`} stroke={LINE} strokeWidth="4" />
          </g>
        );
      })}
      <g className={SHADOW}>
        <path
          d="M172 14H204A11 11 0 0 1 215 25V43A11 11 0 0 1 204 54H190L179 63V54H172A11 11 0 0 1 161 43V25A11 11 0 0 1 172 14Z"
          fill={ACCENT}
        />
        <Sparkle x={188} y={34} size={13} fill={ON_ACCENT} />
      </g>
    </>
  );
}

const SCENES: Record<PostGenerationTemplateMethodId, { accent: string; Scene: React.FC }> = {
  'book-learnings': { accent: '#f59e0b', Scene: BookScene },
  'recent-learning': { accent: '#10b981', Scene: LearningScene },
  'tool-love': { accent: '#6366f1', Scene: ToolScene },
  'recent-struggle': { accent: '#f43f5e', Scene: StruggleScene },
  'tips-topic': { accent: '#0ea5e9', Scene: TipsScene },
};

export function PostGenerationTemplateIllustration({
  templateId,
  className,
}: {
  templateId: PostGenerationTemplateMethodId;
  className?: string;
}) {
  const { accent, Scene } = SCENES[templateId];
  return (
    <div
      aria-hidden
      className={cn(
        'flex items-center justify-center bg-[radial-gradient(circle_at_50%_35%,color-mix(in_oklab,var(--art-accent)_10%,var(--card)),color-mix(in_oklab,var(--art-accent)_24%,var(--card)))]',
        className,
      )}
      style={{ ...PALETTE, '--art-accent': accent } as React.CSSProperties}
    >
      <svg
        viewBox="0 0 240 140"
        fill="none"
        className="h-full w-full py-2 transition-transform duration-300 motion-safe:group-hover/template:scale-105"
      >
        <Scene />
      </svg>
    </div>
  );
}
