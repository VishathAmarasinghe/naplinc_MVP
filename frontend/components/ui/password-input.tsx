"use client";

import { Eye, EyeOff } from "lucide-react";
import * as React from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type PasswordInputProps = Omit<React.ComponentProps<"input">, "type">;

/**
 * A password field with an eye button that shows or hides what was typed.
 * It always starts hidden, goes back to hidden when the field loses the page (so a shown password is never left on screen),
 * and the button is a real, named, keyboard-reachable control (not part of the typed value, never submitted).
 */
function PasswordInput({ className, disabled, id, ...props }: PasswordInputProps) {
  const [shown, setShown] = React.useState(false);

  React.useEffect(() => {
    if (!shown) return;
    const hide = () => { if (document.visibilityState === "hidden") setShown(false); };
    document.addEventListener("visibilitychange", hide);
    return () => document.removeEventListener("visibilitychange", hide);
  }, [shown]);

  return (
    <div className="relative">
      <Input {...props} id={id} type={shown ? "text" : "password"} disabled={disabled} className={cn("pr-9", className)} />
      <button
        type="button"
        data-slot="password-toggle"
        aria-label={shown ? "Hide password" : "Show password"}
        aria-pressed={shown}
        disabled={disabled}
        onClick={() => setShown((v) => !v)}
        className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-lg text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:opacity-50"
      >
        {shown ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
      </button>
    </div>
  );
}

export { PasswordInput };
