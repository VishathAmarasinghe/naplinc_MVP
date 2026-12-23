'use client';

import { AudienceField, PostLengthField, ToneField } from '../GenerationSettingFields';
import type { PostTemplateSharedSettings as Settings } from './types';

export type PostTemplateSharedSettingsProps = {
  value: Settings;
  onChange: (next: Settings) => void;
};

export function PostTemplateSharedSettingsPanel({
  value,
  onChange,
}: PostTemplateSharedSettingsProps) {
  return (
    <div className="flex flex-col gap-6">
      <PostLengthField value={value.length} onChange={(length) => onChange({ ...value, length })} />
      <ToneField value={value.tone} onChange={(tone) => onChange({ ...value, tone })} />
      <AudienceField
        tags={value.audienceTags}
        onChange={(audienceTags) => onChange({ ...value, audienceTags })}
      />
    </div>
  );
}
