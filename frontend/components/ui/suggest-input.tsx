"use client"

import * as React from "react"
import { Autocomplete } from "@base-ui/react/autocomplete"
import { Input } from "@/components/ui/input"

/** Text input with a list of suggestions; any other text is accepted too. */
function SuggestInput({
  suggestions,
  value,
  onValueChange,
  ...inputProps
}: {
  suggestions: readonly string[]
  value: string
  onValueChange: (value: string) => void
} & Omit<
  React.ComponentProps<typeof Input>,
  "value" | "defaultValue" | "onChange"
>) {
  // Show every suggestion until the user types, then narrow the list.
  const [typed, setTyped] = React.useState(false)

  return (
    <Autocomplete.Root
      items={suggestions}
      value={value}
      onValueChange={(next, details) => {
        setTyped(details.reason === "input-change")
        onValueChange(next)
      }}
      onOpenChange={(open) => {
        if (!open) setTyped(false)
      }}
      filter={typed ? undefined : null}
      openOnInputClick
    >
      <Autocomplete.Input render={<Input {...inputProps} />} />
      <Autocomplete.Portal>
        <Autocomplete.Positioner sideOffset={4} className="isolate z-50">
          <Autocomplete.Popup className="max-h-72 w-(--anchor-width) overflow-y-auto rounded-lg bg-popover p-1 text-popover-foreground shadow-md ring-1 ring-foreground/10 data-empty:hidden">
            <Autocomplete.List>
              {(item: string) => (
                <Autocomplete.Item
                  key={item}
                  value={item}
                  className="cursor-default rounded-md px-1.5 py-1 text-sm outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
                >
                  {item}
                </Autocomplete.Item>
              )}
            </Autocomplete.List>
          </Autocomplete.Popup>
        </Autocomplete.Positioner>
      </Autocomplete.Portal>
    </Autocomplete.Root>
  )
}

export { SuggestInput }
