import { useState, type FormEvent } from 'react';
import { HelpCircle } from 'lucide-react';
import { Confirmation, ConfirmationAction, ConfirmationActions, ConfirmationDescription, ConfirmationRequest, ConfirmationTitle } from '@/components/ai-elements/confirmation';
import { Input } from '@/components/ui/input';
import type { QuestionData } from '../api.ts';

/** The run's one question, asked in the conversation: answer it or skip (the run goes on without it). */
export function QuestionCard({ data, onAnswer, busy }: { data: QuestionData; onAnswer: (answer: string | null) => void; busy: boolean }) {
  const [answer, setAnswer] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (answer.trim()) onAnswer(answer.trim());
  };
  return (
    <Confirmation aria-label="Question">
      <ConfirmationTitle icon={<HelpCircle />}>{data.question}</ConfirmationTitle>
      {data.reason && <ConfirmationDescription>{data.reason}</ConfirmationDescription>}
      <ConfirmationRequest>
        <form onSubmit={submit} className="flex gap-2">
          <Input aria-label="Your answer" value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={2000} disabled={busy} className="bg-background" />
          <ConfirmationActions className="flex-nowrap">
            <ConfirmationAction type="submit" size="default" disabled={busy || !answer.trim()}>Send</ConfirmationAction>
            <ConfirmationAction size="default" variant="ghost" disabled={busy} onClick={() => onAnswer(null)}>Skip</ConfirmationAction>
          </ConfirmationActions>
        </form>
      </ConfirmationRequest>
    </Confirmation>
  );
}
