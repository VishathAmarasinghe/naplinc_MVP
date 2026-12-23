"use client";

import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
  Italic,
  Strikethrough,
  Underline,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

type IconToggle = {
  id: string;
  label: string;
  icon: React.ReactNode;
  active: boolean;
  onClick: () => void;
};

type IconToggleGroupProps = {
  items: IconToggle[];
};

export function IconToggleGroup({ items }: IconToggleGroupProps) {
  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex flex-wrap gap-0.5 rounded-md border border-border bg-muted/20 p-0.5">
        {items.map((item) => (
          <Tooltip key={item.id}>
            <TooltipTrigger asChild>
              <Button
                type="button"
                size="icon"
                variant={item.active ? "secondary" : "ghost"}
                className={cn("h-8 w-8", item.active && "bg-primary/10 text-primary")}
                onClick={item.onClick}
                aria-label={item.label}
                aria-pressed={item.active}
              >
                {item.icon}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="text-xs">
              {item.label}
            </TooltipContent>
          </Tooltip>
        ))}
      </div>
    </TooltipProvider>
  );
}

export const AlignIcons = {
  left: AlignLeft,
  center: AlignCenter,
  right: AlignRight,
  justify: AlignJustify,
};

export const StyleIcons = {
  bold: Bold,
  italic: Italic,
  underline: Underline,
  strikethrough: Strikethrough,
};
