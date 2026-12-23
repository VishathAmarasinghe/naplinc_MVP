"use client"

import * as React from "react"
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

export type SelectOption<T extends string = string> = {
  value: T
  label: React.ReactNode
}

/** Select for a flat list of options: pass `options`, get the chosen value back. */
function OptionSelect<T extends string>({
  options,
  value,
  onValueChange,
  placeholder,
  disabled,
  size,
  ...triggerProps
}: {
  options: readonly SelectOption<T>[]
  value: T | "" | null
  onValueChange: (value: T) => void
  placeholder?: string
  disabled?: boolean
} & Pick<
  React.ComponentProps<typeof SelectTrigger>,
  "id" | "size" | "className" | "aria-label" | "aria-labelledby"
>) {
  return (
    <Select
      items={options}
      value={value || null}
      onValueChange={(next) => next !== null && onValueChange(next as T)}
      disabled={disabled}
    >
      <SelectTrigger size={size} {...triggerProps}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

export { OptionSelect }
