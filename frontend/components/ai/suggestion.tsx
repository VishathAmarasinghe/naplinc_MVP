"use client"

import type { ComponentProps } from "react"
import { Button } from "@/components/ui/button"
import { ScrollArea, ScrollBar } from "@/components/ui/scroll-area"
import { cn } from "@/lib/utils"

export type SuggestionsProps = ComponentProps<typeof ScrollArea>

export const Suggestions = ({ className, children, ...props }: SuggestionsProps) => (
  <ScrollArea className="w-full overflow-x-auto whitespace-nowrap" {...props}>
    <div className={cn("flex w-max flex-nowrap items-center gap-2", className)}>{children}</div>
    <ScrollBar className="hidden" orientation="horizontal" />
  </ScrollArea>
)

export type SuggestionProps = Omit<ComponentProps<typeof Button>, "onClick"> & {
  suggestion: string
  onClick?: (suggestion: string) => void
}

const suggestionButtonClassName =
  "h-auto min-h-8 cursor-pointer rounded-full border border-border bg-background px-4 py-2 text-left text-sm font-medium text-foreground shadow-none transition-colors hover:!border-primary hover:!bg-accent hover:!text-accent-foreground active:!bg-accent active:!text-accent-foreground focus-visible:!border-primary focus-visible:ring-2 focus-visible:ring-primary/25 focus-visible:ring-offset-0"

export const Suggestion = ({
  suggestion,
  onClick,
  className,
  variant = "ghost",
  size = "sm",
  children,
  ...props
}: SuggestionProps) => {
  const handleClick = () => {
    onClick?.(suggestion)
  }

  return (
    <Button
      className={cn(suggestionButtonClassName, className)}
      onClick={handleClick}
      size={size}
      type="button"
      variant={variant}
      {...props}
    >
      {children || suggestion}
    </Button>
  )
}

/** Demo component for preview */
export default function SuggestionDemo() {
  const suggestions = [
    "What are the latest trends in AI?",
    "How does machine learning work?",
    "Explain quantum computing",
    "Best practices for React development",
  ]

  return (
    <div className="p-6">
      <Suggestions>
        {suggestions.map(suggestion => (
          <Suggestion
            key={suggestion}
            onClick={s => console.log("Selected:", s)}
            suggestion={suggestion}
          />
        ))}
      </Suggestions>
    </div>
  )
}
