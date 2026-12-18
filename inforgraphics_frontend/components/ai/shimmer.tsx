"use client";

import { type ElementType, memo } from "react";
import { cn } from "~/lib/utils";

export interface TextShimmerProps {
  children: string;
  as?: ElementType;
  className?: string;
  duration?: number;
}

const ShimmerComponent = ({
  children,
  as: Component = "p",
  className,
  duration = 2,
}: TextShimmerProps) => {
  return (
    <Component
      className={cn(
        "inline-block animate-pulse bg-gradient-to-r from-muted-foreground/40 via-foreground/60 to-muted-foreground/40 bg-[length:200%_100%] bg-clip-text text-transparent",
        className
      )}
      style={{
        animationDuration: `${duration}s`,
      }}
    >
      {children}
    </Component>
  );
};

export const Shimmer = memo(ShimmerComponent);
