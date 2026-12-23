'use client';

import { OptionSelect } from '@/components/ui/option-select';
import { TagInput } from '@/components/ui/tag-input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { PostTemplateSettingLabel } from './postTemplates/PostTemplateSettingLabel';
import { AUDIENCE_PRESET_CHIPS, LENGTH_OPTIONS, TONE_OF_VOICE_OPTIONS } from './textPostConstants';

type FieldProps = { value: string; onChange: (value: string) => void };

export function PostLengthField({ value, onChange }: FieldProps) {
  return (
    <div>
      <PostTemplateSettingLabel>Post Length</PostTemplateSettingLabel>
      <ToggleGroup
        variant="outline"
        spacing={0}
        aria-label="Post length"
        value={[value]}
        onValueChange={(next) => next[0] && onChange(next[0])}
      >
        {LENGTH_OPTIONS.map((opt) => (
          <ToggleGroupItem key={opt.value} value={opt.value} className="px-4">
            {opt.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

export function ToneField({ value, onChange }: FieldProps) {
  return (
    <div>
      <PostTemplateSettingLabel>Tone</PostTemplateSettingLabel>
      <OptionSelect
        aria-label="Tone"
        className="w-full max-w-xs"
        options={TONE_OF_VOICE_OPTIONS}
        value={value}
        onValueChange={onChange}
      />
    </div>
  );
}

export function AudienceField({
  tags,
  onChange,
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
}) {
  return (
    <div>
      <PostTemplateSettingLabel>Audience</PostTemplateSettingLabel>
      <TagInput
        aria-label="Custom audience"
        placeholder="Type a custom audience and press enter"
        presets={AUDIENCE_PRESET_CHIPS}
        tags={tags}
        onTagsChange={onChange}
      />
    </div>
  );
}
