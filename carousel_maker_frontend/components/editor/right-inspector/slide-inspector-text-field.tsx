'use client';

import { Switch } from '@/components/ui/switch';
import { SlideRichTextField } from '@/components/editor/text-editing/slide-rich-text-field';
import {
  getSlideFieldHtml,
  getSlideTextFieldLabel,
  isSlideTextFieldEnabled,
  type SlideTextField,
} from '@/lib/editor/slide-text';
import type { SlideCategory } from '@/lib/editor/types';
import { useSlideFontSizes } from '@/hooks/use-slide-font-sizes';
import {
  getTaglineFieldTypography,
  TAGLINE_INSPECTOR_RENDER_WIDTH,
} from '@/lib/editor/slide-typography';
import type { SlideContent } from '@/lib/editor/types';
import { cn } from '@/lib/utils';
import { useEditorStore } from '@/store/editor-store';
import { useSlideFontStore } from '@/store/slide-font-store';

interface SlideInspectorTextFieldProps {
  slideId: string;
  field: SlideTextField;
  content: SlideContent;
  slideCategory?: SlideCategory;
  className?: string;
  fieldClassName?: string;
}

export function SlideInspectorTextField({
  slideId,
  field,
  content,
  slideCategory,
  className,
  fieldClassName,
}: SlideInspectorTextFieldProps) {
  const fieldLabel = getSlideTextFieldLabel(field, slideCategory);
  const setSlideTextFieldEnabled = useEditorStore((s) => s.setSlideTextFieldEnabled);
  const bodyFontFamily = useSlideFontStore((s) => s.bodyFontFamily);
  const bodyFontWeight = useSlideFontStore((s) => s.bodyFontWeight);
  const { taglinePt } = useSlideFontSizes();
  const enabled = isSlideTextFieldEnabled(content, field);
  const html = getSlideFieldHtml(content, field);

  const taglineTypography =
    field === 'tagline'
      ? getTaglineFieldTypography({
          taglinePt,
          bodyFontFamily,
          bodyFontWeight,
          renderWidth: TAGLINE_INSPECTOR_RENDER_WIDTH,
        })
      : null;

  const switchId = `${slideId}-${field}-enabled`;

  return (
    <div className={cn('space-y-1.5', className)}>
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={switchId}
          className={cn(
            'text-xs font-medium',
            enabled ? 'text-foreground' : 'text-muted-foreground'
          )}
        >
          {fieldLabel}
        </label>
        <Switch
          id={switchId}
          size="sm"
          checked={enabled}
          onCheckedChange={(checked) => setSlideTextFieldEnabled(slideId, field, checked)}
          aria-label={`Enable ${fieldLabel}`}
        />
      </div>
      <SlideRichTextField
        slideId={slideId}
        field={field}
        html={html}
        editable={enabled}
        enabled={enabled}
        variant="inspector"
        className={cn(taglineTypography?.className, fieldClassName)}
        style={taglineTypography?.style}
      />
    </div>
  );
}
