import {
  ChartLineIcon,
  GalleryHorizontalEndIcon,
  SparklesIcon,
  UsersIcon,
  type LucideIcon,
} from 'lucide-react';
import { NaplincLogo } from './NaplincLogo';

const FEATURES: { icon: LucideIcon; title: string; description: string }[] = [
  {
    icon: SparklesIcon,
    title: 'AI post generation',
    description: 'Scroll-stopping posts and ideas that match your voice.',
  },
  {
    icon: GalleryHorizontalEndIcon,
    title: '100+ carousel templates',
    description: 'Turn ideas into carousels with control over every slide.',
  },
  {
    icon: UsersIcon,
    title: 'Inspired by top creators',
    description: 'Content ideas based on what is working in your niche.',
  },
  {
    icon: ChartLineIcon,
    title: 'Analytics that drive growth',
    description: 'Track engagement, spot trends and improve every post.',
  },
];

/** Violet marketing column shown beside the auth forms from tablet width up. */
export function BrandPanel() {
  return (
    <div className="relative hidden flex-col justify-between gap-10 overflow-hidden bg-linear-135 from-[#6044d2] to-[#1d1547] p-8 text-white md:flex">
      <div className="relative z-10 flex flex-col gap-4">
        <div className="flex items-center gap-2">
          <span className="flex size-9 items-center justify-center rounded-lg bg-white">
            <NaplincLogo size={22} />
          </span>
          <span className="text-lg font-semibold tracking-tight">Naplinc</span>
        </div>
        <p className="text-2xl leading-tight font-semibold tracking-tight text-balance">
          Your LinkedIn content, supercharged by AI
        </p>
      </div>
      <ul className="relative z-10 flex flex-col gap-5">
        {FEATURES.map(({ icon: Icon, title, description }) => (
          <li key={title} className="flex gap-3">
            <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
              <Icon className="size-4" aria-hidden="true" />
            </span>
            <div className="flex flex-col gap-0.5">
              <span className="text-sm font-medium">{title}</span>
              <span className="text-xs leading-relaxed text-white/75">{description}</span>
            </div>
          </li>
        ))}
      </ul>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-20 -bottom-20 size-72 rounded-full bg-[#8066eb] opacity-25"
      />
    </div>
  );
}
