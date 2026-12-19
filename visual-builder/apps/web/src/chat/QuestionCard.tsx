import { useState, type FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { QuestionData } from '../api.ts';

/** The run's one question: answer it or skip (the brief goes on without it). */
export function QuestionCard({ data, onAnswer, busy }: { data: QuestionData; onAnswer: (answer: string | null) => void; busy: boolean }) {
  const [answer, setAnswer] = useState('');
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (answer.trim()) onAnswer(answer.trim());
  };
  return (
    <section aria-label="Question" className="flex flex-col gap-2 rounded-lg border bg-card p-3">
      <p className="font-medium">{data.question}</p>
      {data.reason && <p className="text-xs text-muted-foreground">{data.reason}</p>}
      <form onSubmit={submit} className="flex gap-2">
        <Input aria-label="Your answer" value={answer} onChange={(e) => setAnswer(e.target.value)} maxLength={2000} disabled={busy} />
        <Button type="submit" disabled={busy || !answer.trim()}>Send</Button>
        <Button type="button" variant="ghost" disabled={busy} onClick={() => onAnswer(null)}>Skip</Button>
      </form>
    </section>
  );
}
