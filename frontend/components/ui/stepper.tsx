import * as React from "react"
import { CheckIcon } from "lucide-react"
import { cn } from "@/lib/utils"

/** Read-only progress for a short multi-step form. `activeStep` is zero-based. */
function Stepper({
  steps,
  activeStep,
  className,
  ...props
}: React.ComponentProps<"ol"> & {
  steps: readonly string[]
  activeStep: number
}) {
  return (
    <ol
      data-slot="stepper"
      className={cn("flex items-center gap-2", className)}
      {...props}
    >
      {steps.map((step, index) => {
        const complete = index < activeStep
        const active = index === activeStep

        return (
          <li
            key={step}
            aria-current={active ? "step" : undefined}
            className="flex items-center gap-2 not-last:flex-1 not-last:after:h-px not-last:after:min-w-3 not-last:after:flex-1 not-last:after:bg-border"
          >
            <span
              className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium text-muted-foreground",
                (active || complete) &&
                  "border-primary bg-primary text-primary-foreground"
              )}
            >
              {complete ? <CheckIcon className="size-3.5" /> : index + 1}
            </span>
            <span
              className={cn(
                "text-sm text-muted-foreground max-sm:sr-only",
                active && "font-medium text-foreground"
              )}
            >
              {step}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

export { Stepper }
