'use client';

import {
  AudienceField,
  PostLengthField,
  ToneField,
} from '@/components/contentCreation/GenerationSettingFields';
import { PostTemplateSettingLabel } from '@/components/contentCreation/postTemplates/PostTemplateSettingLabel';
import { SuggestInput } from '@/components/ui/suggest-input';
import type { DocumentGenerateSettings } from './documentsTypes';
import { TRANSFORMATION_INTENT_OPTIONS } from './documentsConstants';

const INTENT_LABELS = TRANSFORMATION_INTENT_OPTIONS.map((o) => o.label);

export type DocumentsGenerateSettingsFieldsProps = {
  intent: string;
  settings: DocumentGenerateSettings;
  onIntentChange: (value: string) => void;
  onSettingsChange: (settings: DocumentGenerateSettings) => void;
};

export function DocumentsGenerateSettingsFields({
  intent,
  settings,
  onIntentChange,
  onSettingsChange,
}: DocumentsGenerateSettingsFieldsProps) {
  const patchSettings = (partial: Partial<DocumentGenerateSettings>) => {
    onSettingsChange({ ...settings, ...partial });
  };

  return (
    <div className="rounded-xl border bg-card p-5 text-card-foreground sm:p-6">
      <h2 className="mb-5 text-base font-medium">Generation Settings</h2>
      <div className="flex flex-col gap-6">
        <div>
          <PostTemplateSettingLabel>Transformation intent</PostTemplateSettingLabel>
          <SuggestInput
            aria-label="Transformation intent"
            className="max-w-120"
            placeholder="Select a style or type your own"
            suggestions={INTENT_LABELS}
            value={intent}
            onValueChange={onIntentChange}
          />
        </div>
        <PostLengthField value={settings.length} onChange={(length) => patchSettings({ length })} />
        <ToneField value={settings.tone} onChange={(tone) => patchSettings({ tone })} />
        <AudienceField
          tags={settings.audienceTags}
          onChange={(audienceTags) => patchSettings({ audienceTags })}
        />
      </div>
    </div>
  );
}
