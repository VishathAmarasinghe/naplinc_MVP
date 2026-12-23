"use client"

import * as React from "react"
import { XIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"

/** Free-text tags: Enter or blur adds one, click a tag to remove it, presets add in one click. */
function TagInput({
  tags,
  onTagsChange,
  presets = [],
  ...inputProps
}: {
  tags: string[]
  onTagsChange: (tags: string[]) => void
  presets?: readonly string[]
} & Omit<
  React.ComponentProps<typeof Input>,
  "value" | "defaultValue" | "onChange" | "onKeyDown" | "onBlur"
>) {
  const [draft, setDraft] = React.useState("")

  const addDraft = () => {
    const trimmed = draft.trim()
    if (!trimmed) return
    if (!tags.includes(trimmed)) onTagsChange([...tags, trimmed])
    setDraft("")
  }

  const availablePresets = presets.filter((preset) => !tags.includes(preset))

  return (
    <div className="flex flex-col gap-3">
      <Input
        {...inputProps}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault()
            addDraft()
          }
        }}
        onBlur={addDraft}
      />
      {tags.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <Badge
              key={tag}
              render={
                <button
                  type="button"
                  aria-label={`Remove ${tag}`}
                  onClick={() => onTagsChange(tags.filter((t) => t !== tag))}
                />
              }
            >
              {tag}
              <XIcon data-icon="inline-end" />
            </Badge>
          ))}
        </div>
      ) : null}
      {availablePresets.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {availablePresets.map((preset) => (
            <Badge
              key={preset}
              variant="outline"
              className="hover:border-primary"
              render={
                <button
                  type="button"
                  onClick={() => onTagsChange([...tags, preset])}
                />
              }
            >
              {preset}
            </Badge>
          ))}
        </div>
      ) : null}
    </div>
  )
}

export { TagInput }
