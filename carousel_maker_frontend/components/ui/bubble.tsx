import * as React from "react"
import { cn } from "@/lib/utils"

/**
 * shadcn Bubble (used by AI Elements Message and Chat): the coloured shape around one message. `align` follows the
 * message's side; `muted` is the quiet variant for the user's own turn or a note between agents.
 */
function Bubble({
  className,
  align = "start",
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & { align?: "start" | "end"; variant?: "default" | "muted" | "primary" }) {
  return (
    <div
      data-slot="bubble"
      data-align={align}
      data-variant={variant}
      className={cn(
        "w-fit max-w-[85%] rounded-2xl px-3 py-2 text-sm data-[align=end]:self-end data-[align=end]:rounded-br-md data-[align=start]:rounded-bl-md",
        "data-[variant=default]:border data-[variant=default]:bg-background",
        "data-[variant=muted]:bg-muted data-[variant=muted]:text-foreground",
        "data-[variant=primary]:bg-primary data-[variant=primary]:text-primary-foreground",
        className
      )}
      {...props}
    />
  )
}

function BubbleContent({ className, ...props }: React.ComponentProps<"div">) {
  return <div data-slot="bubble-content" className={cn("whitespace-pre-wrap wrap-break-word", className)} {...props} />
}

export { Bubble, BubbleContent }
