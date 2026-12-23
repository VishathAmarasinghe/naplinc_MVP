'use client';

interface EmptyStateProps {
  title: string;
  description: string;
}

export function EmptyState({ title, description }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center px-4 sm:px-8 py-8 sm:py-10 text-center">
      <img
        className="w-[min(100%,280px)] max-h-45 sm:max-h-50 object-contain block mb-6"
        src="/emptyImage.png"
        alt=""
      />
      <h6 className="text-lg tracking-tight font-semibold mb-2 text-foreground max-w-105">
        {title}
      </h6>
      <p className="text-sm text-muted-foreground max-w-110 leading-relaxed">{description}</p>
    </div>
  );
}
