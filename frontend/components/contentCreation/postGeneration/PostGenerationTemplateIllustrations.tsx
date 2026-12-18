'use client';

import * as React from 'react';
import type { PostGenerationTemplateMethodId } from '../postGenerationRoutes';

type IllustrationProps = {
  className?: string;
};

const svgBaseStyle: React.CSSProperties = {
  width: '100%',
  height: '100%',
  display: 'block',
};

const svgProps = {
  xmlns: 'http://www.w3.org/2000/svg',
  viewBox: '0 0 320 180',
  fill: 'none',
  role: 'img',
  'aria-hidden': true,
  preserveAspectRatio: 'xMidYMid slice',
} as const;

/** Book learnings — open book with highlighted takeaways */
export function BookLearningsIllustration({ className }: IllustrationProps) {
  return (
    <svg {...svgProps} className={className} style={svgBaseStyle}>
      <defs>
        <linearGradient id="book-bg" x1="0" y1="0" x2="320" y2="180" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FEF3C7" />
          <stop offset="1" stopColor="#FFEDD5" />
        </linearGradient>
        <linearGradient id="book-accent" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#F59E0B" />
          <stop offset="1" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill="url(#book-bg)" />
      <ellipse cx="160" cy="168" rx="100" ry="12" fill="#F59E0B" fillOpacity="0.12" />
      <g transform="translate(72, 28)">
        <rect x="8" y="20" width="76" height="96" rx="6" fill="#fff" stroke="#FCD34D" strokeWidth="1.5" />
        <rect x="20" y="36" width="48" height="4" rx="2" fill="#FDE68A" />
        <rect x="20" y="48" width="40" height="3" rx="1.5" fill="#E5E7EB" />
        <rect x="20" y="58" width="44" height="3" rx="1.5" fill="#E5E7EB" />
        <rect x="20" y="68" width="36" height="3" rx="1.5" fill="#FDE68A" />
        <rect x="20" y="78" width="42" height="3" rx="1.5" fill="#E5E7EB" />
        <rect x="20" y="88" width="38" height="3" rx="1.5" fill="#FDE68A" />
        <path d="M84 20 L84 116 Q92 108 100 116 L100 20 Q92 28 84 20Z" fill="#FFFBEB" stroke="#FCD34D" strokeWidth="1.5" />
        <rect x="108" y="12" width="120" height="108" rx="10" fill="#fff" stroke="#F59E0B" strokeWidth="1.5" fillOpacity="0.95" />
        <rect x="120" y="28" width="48" height="8" rx="4" fill="url(#book-accent)" fillOpacity="0.85" />
        <rect x="120" y="44" width="96" height="4" rx="2" fill="#E5E7EB" />
        <rect x="120" y="56" width="88" height="4" rx="2" fill="#E5E7EB" />
        <rect x="120" y="68" width="92" height="4" rx="2" fill="#FDE68A" />
        <rect x="120" y="80" width="80" height="4" rx="2" fill="#E5E7EB" />
        <rect x="120" y="92" width="86" height="4" rx="2" fill="#FDE68A" />
        <circle cx="200" cy="104" r="14" fill="#FEF3C7" stroke="#F59E0B" strokeWidth="1.5" />
        <path d="M195 104 L198 107 L205 100" stroke="#D97706" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </g>
      <rect x="248" y="24" width="44" height="44" rx="12" fill="#fff" stroke="#FCD34D" strokeWidth="1.5" />
      <path
        d="M262 38 H278 M270 30 V46"
        stroke="#F59E0B"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Recent learning — notebook + rising insight */
export function RecentLearningIllustration({ className }: IllustrationProps) {
  return (
    <svg {...svgProps} className={className} style={svgBaseStyle}>
      <defs>
        <linearGradient id="learn-bg" x1="0" y1="0" x2="320" y2="180" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D1FAE5" />
          <stop offset="1" stopColor="#ECFDF5" />
        </linearGradient>
        <linearGradient id="learn-line" x1="0" y1="180" x2="0" y2="0" gradientUnits="userSpaceOnUse">
          <stop stopColor="#10B981" />
          <stop offset="1" stopColor="#34D399" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill="url(#learn-bg)" />
      <ellipse cx="160" cy="168" rx="100" ry="12" fill="#10B981" fillOpacity="0.1" />
      <rect x="56" y="36" width="140" height="100" rx="12" fill="#fff" stroke="#6EE7B7" strokeWidth="1.5" />
      <rect x="72" y="52" width="72" height="10" rx="5" fill="#10B981" fillOpacity="0.2" />
      <rect x="72" y="72" width="108" height="4" rx="2" fill="#E5E7EB" />
      <rect x="72" y="84" width="96" height="4" rx="2" fill="#E5E7EB" />
      <rect x="72" y="96" width="100" height="4" rx="2" fill="#A7F3D0" />
      <rect x="72" y="108" width="88" height="4" rx="2" fill="#E5E7EB" />
      <path
        d="M210 120 L230 88 L252 96 L278 52"
        stroke="url(#learn-line)"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="278" cy="52" r="6" fill="#10B981" />
      <circle cx="230" cy="88" r="5" fill="#34D399" fillOpacity="0.6" />
      <rect x="218" y="64" width="72" height="56" rx="10" fill="#fff" stroke="#6EE7B7" strokeWidth="1.5" />
      <path
        d="M238 78 C242 74 250 74 254 78 C258 82 258 90 254 94 C250 98 242 98 238 94 C234 90 234 82 238 78Z"
        fill="#D1FAE5"
        stroke="#10B981"
        strokeWidth="1.5"
      />
      <path d="M250 86 L254 90 L262 80" stroke="#059669" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Tool love — app window + heart badge */
export function ToolLoveIllustration({ className }: IllustrationProps) {
  return (
    <svg {...svgProps} className={className} style={svgBaseStyle}>
      <defs>
        <linearGradient id="tool-bg" x1="0" y1="0" x2="320" y2="180" gradientUnits="userSpaceOnUse">
          <stop stopColor="#DBEAFE" />
          <stop offset="1" stopColor="#EEF2FF" />
        </linearGradient>
        <linearGradient id="tool-accent" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#3B82F6" />
          <stop offset="1" stopColor="#6366F1" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill="url(#tool-bg)" />
      <ellipse cx="160" cy="168" rx="100" ry="12" fill="#3B82F6" fillOpacity="0.1" />
      <rect x="68" y="32" width="184" height="112" rx="14" fill="#fff" stroke="#93C5FD" strokeWidth="1.5" />
      <rect x="68" y="32" width="184" height="28" rx="14" fill="url(#tool-accent)" fillOpacity="0.15" />
      <circle cx="88" cy="46" r="5" fill="#EF4444" fillOpacity="0.7" />
      <circle cx="104" cy="46" r="5" fill="#F59E0B" fillOpacity="0.7" />
      <circle cx="120" cy="46" r="5" fill="#22C55E" fillOpacity="0.7" />
      <rect x="88" y="76" width="56" height="56" rx="12" fill="#EFF6FF" stroke="#93C5FD" strokeWidth="1.5" />
      <rect x="100" y="88" width="32" height="8" rx="4" fill="#3B82F6" fillOpacity="0.35" />
      <rect x="100" y="104" width="24" height="4" rx="2" fill="#CBD5E1" />
      <rect x="100" y="114" width="28" height="4" rx="2" fill="#CBD5E1" />
      <rect x="156" y="76" width="80" height="12" rx="6" fill="#3B82F6" fillOpacity="0.2" />
      <rect x="156" y="96" width="72" height="4" rx="2" fill="#E2E8F0" />
      <rect x="156" y="108" width="64" height="4" rx="2" fill="#E2E8F0" />
      <rect x="156" y="120" width="68" height="4" rx="2" fill="#BFDBFE" />
      <g transform="translate(228, 24)">
        <circle cx="24" cy="24" r="24" fill="#fff" stroke="#93C5FD" strokeWidth="1.5" />
        <path
          d="M24 38 C24 38 10 28 10 20 C10 15 14 12 18 12 C21 12 23 14 24 16 C25 14 27 12 30 12 C34 12 38 15 38 20 C38 28 24 38 24 38Z"
          fill="#EF4444"
          fillOpacity="0.85"
        />
      </g>
    </svg>
  );
}

/** Recent struggle — journey uphill through challenge */
export function RecentStruggleIllustration({ className }: IllustrationProps) {
  return (
    <svg {...svgProps} className={className} style={svgBaseStyle}>
      <defs>
        <linearGradient id="struggle-bg" x1="0" y1="0" x2="320" y2="180" gradientUnits="userSpaceOnUse">
          <stop stopColor="#EDE9FE" />
          <stop offset="1" stopColor="#FCE7F3" />
        </linearGradient>
        <linearGradient id="struggle-path" x1="48" y1="140" x2="272" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#A78BFA" />
          <stop offset="1" stopColor="#EC4899" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill="url(#struggle-bg)" />
      <ellipse cx="160" cy="168" rx="100" ry="12" fill="#8B5CF6" fillOpacity="0.1" />
      <path
        d="M40 140 Q80 120 120 128 T200 72 T280 48"
        stroke="url(#struggle-path)"
        strokeWidth="4"
        strokeLinecap="round"
        strokeDasharray="0"
        fill="none"
      />
      <circle cx="40" cy="140" r="8" fill="#fff" stroke="#A78BFA" strokeWidth="2" />
      <circle cx="120" cy="128" r="7" fill="#fff" stroke="#C084FC" strokeWidth="2" />
      <circle cx="200" cy="72" r="7" fill="#fff" stroke="#F472B6" strokeWidth="2" />
      <circle cx="280" cy="48" r="10" fill="#8B5CF6" stroke="#fff" strokeWidth="2" />
      <path d="M276 44 L280 48 L284 44 M280 48 V52" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
      <rect x="72" y="52" width="120" height="72" rx="12" fill="#fff" fillOpacity="0.9" stroke="#DDD6FE" strokeWidth="1.5" />
      <rect x="88" y="68" width="56" height="8" rx="4" fill="#EDE9FE" />
      <rect x="88" y="84" width="88" height="4" rx="2" fill="#E5E7EB" />
      <rect x="88" y="96" width="72" height="4" rx="2" fill="#E5E7EB" />
      <rect x="88" y="108" width="80" height="4" rx="2" fill="#FBCFE8" />
    </svg>
  );
}

/** Tips on topic — checklist / numbered tips panel */
export function TipsTopicIllustration({ className }: IllustrationProps) {
  return (
    <svg {...svgProps} className={className} style={svgBaseStyle}>
      <defs>
        <linearGradient id="tips-bg" x1="0" y1="0" x2="320" y2="180" gradientUnits="userSpaceOnUse">
          <stop stopColor="#CFFAFE" />
          <stop offset="1" stopColor="#E0F2FE" />
        </linearGradient>
        <linearGradient id="tips-accent" x1="0" y1="0" x2="1" y2="0">
          <stop stopColor="#06B6D4" />
          <stop offset="1" stopColor="#0EA5E9" />
        </linearGradient>
      </defs>
      <rect width="320" height="180" fill="url(#tips-bg)" />
      <ellipse cx="160" cy="168" rx="100" ry="12" fill="#06B6D4" fillOpacity="0.12" />
      <rect x="64" y="28" width="192" height="116" rx="14" fill="#fff" stroke="#67E8F9" strokeWidth="1.5" />
      <rect x="64" y="28" width="192" height="32" rx="14" fill="url(#tips-accent)" fillOpacity="0.12" />
      <rect x="80" y="40" width="64" height="8" rx="4" fill="url(#tips-accent)" fillOpacity="0.5" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} transform={`translate(80, ${72 + i * 22})`}>
          <rect width="18" height="18" rx="5" fill="#ECFEFF" stroke="#22D3EE" strokeWidth="1.5" />
          <text x="9" y="13" textAnchor="middle" fill="#0891B2" fontSize="10" fontWeight="700" fontFamily="system-ui,sans-serif">
            {i + 1}
          </text>
          <rect x="28" y="5" width={120 - i * 8} height="4" rx="2" fill="#E2E8F0" />
          <rect x="28" y="13" width={96 - i * 6} height="3" rx="1.5" fill="#F1F5F9" />
        </g>
      ))}
      <rect x="232" y="20" width="48" height="48" rx="14" fill="#fff" stroke="#67E8F9" strokeWidth="1.5" />
      <path
        d="M248 36 L256 44 L272 28"
        stroke="#06B6D4"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const ILLUSTRATION_MAP: Record<
  PostGenerationTemplateMethodId,
  React.ComponentType<IllustrationProps>
> = {
  'book-learnings': BookLearningsIllustration,
  'recent-learning': RecentLearningIllustration,
  'tool-love': ToolLoveIllustration,
  'recent-struggle': RecentStruggleIllustration,
  'tips-topic': TipsTopicIllustration,
};

export function PostGenerationTemplateIllustration({
  templateId,
  className,
}: {
  templateId: PostGenerationTemplateMethodId;
  className?: string;
}) {
  const Component = ILLUSTRATION_MAP[templateId];
  return <Component className={className} />;
}
