'use client';

import * as React from 'react';
import { CheckIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Spinner } from '@/components/ui/spinner';
import { STATUS_NAME_MAX } from '@/services/statusesService';

const COLORS = [
  { value: '#64748b', name: 'Grey' },
  { value: '#dc2626', name: 'Red' },
  { value: '#d97706', name: 'Amber' },
  { value: '#ca8a04', name: 'Yellow' },
  { value: '#16a34a', name: 'Green' },
  { value: '#0891b2', name: 'Cyan' },
  { value: '#2563eb', name: 'Blue' },
  { value: '#4f46e5', name: 'Indigo' },
  { value: '#9333ea', name: 'Purple' },
  { value: '#db2777', name: 'Pink' },
];

/** The name and the colour of a status, new or present. Mounted anew each time. */
export function StatusDialog({
  title,
  description,
  initial,
  busy,
  problem,
  onClose,
  onSave,
}: {
  title: string;
  description?: string;
  initial?: { name: string; color: string };
  busy: boolean;
  /** Why the server refused it. */
  problem: string | null;
  onClose: () => void;
  onSave: (input: { name: string; color: string }) => void;
}) {
  const [name, setName] = React.useState(initial?.name ?? '');
  const [color, setColor] = React.useState((initial?.color ?? COLORS[6].value).toLowerCase());
  const [other] = React.useState(color);
  const colors = COLORS.some(({ value }) => value === other) ? COLORS : [...COLORS, { value: other, name: 'Own colour' }];
  const id = React.useId();
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (name.trim() && !busy) onSave({ name: name.trim(), color });
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id}>Name</Label>
            <Input
              id={id}
              autoFocus
              required
              maxLength={STATUS_NAME_MAX}
              value={name}
              disabled={busy}
              aria-invalid={Boolean(problem)}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <fieldset disabled={busy}>
            <legend className="mb-1.5 text-sm font-medium">Colour</legend>
            <div className="flex flex-wrap gap-2">
              {colors.map((option) => (
                <label
                  key={option.value}
                  title={option.name}
                  className="relative flex size-8 cursor-pointer items-center justify-center rounded-full text-white has-focus-visible:ring-[3px] has-focus-visible:ring-ring/50"
                  style={{ backgroundColor: option.value }}
                >
                  <input
                    type="radio"
                    name={`${id}-color`}
                    aria-label={option.name}
                    className="sr-only"
                    checked={color === option.value}
                    onChange={() => setColor(option.value)}
                  />
                  {color === option.value ? <CheckIcon className="size-4" aria-hidden /> : null}
                </label>
              ))}
            </div>
          </fieldset>
          {problem ? (
            <p role="alert" className="text-sm text-destructive">
              {problem}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={busy || !name.trim()}>
              {busy ? <Spinner data-icon="inline-start" /> : null}
              Save
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
