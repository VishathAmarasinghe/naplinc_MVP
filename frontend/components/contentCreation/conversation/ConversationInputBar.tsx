'use client';

import * as React from 'react';
import { Box, alpha, useTheme } from '@mui/material';
import { useNaplincAiTokenScope } from './useNaplincAiTokenScope';
import {
  PromptInput,
  PromptInputBody,
  PromptInputFooter,
  PromptInputSubmit,
  PromptInputTextarea,
  type PromptInputMessage,
} from '@/components/ai/prompt-input';

export type ConversationInputBarProps = {
  disabled?: boolean;
  compact?: boolean;
  onSend: (text: string) => void;
};

export function ConversationInputBar({ disabled, compact, onSend }: ConversationInputBarProps) {
  const theme = useTheme();
  const tokenScope = useNaplincAiTokenScope();

  const handleSubmit = React.useCallback(
    (message: PromptInputMessage) => {
      const text = message.text?.trim();
      if (!text || disabled) return;
      onSend(text);
    },
    [disabled, onSend]
  );

  return (
    <Box
      sx={{
        px: compact ? 1.5 : { xs: 2, sm: 3 },
        py: compact ? 1.25 : 2,
        borderTop: `1px solid ${theme.palette.divider}`,
        bgcolor: alpha(theme.palette.background.paper, 0.95),
        backdropFilter: 'blur(8px)',
      }}
    >
      <Box className={compact ? `w-full ${tokenScope}` : `mx-auto w-full max-w-3xl ${tokenScope}`}>
        <PromptInput onSubmit={handleSubmit}>
          <PromptInputBody>
            <PromptInputTextarea
              placeholder="Share a thought, story, or opinion…"
              disabled={disabled}
              className="min-h-[52px] max-h-[160px] resize-none"
            />
          </PromptInputBody>
          <PromptInputFooter>
            <Box sx={{ flex: 1 }} />
            <PromptInputSubmit disabled={disabled} />
          </PromptInputFooter>
        </PromptInput>
      </Box>
    </Box>
  );
}
