"use client";

type CodeBlockProps = {
  code: string;
  language?: string;
};

export function CodeBlock({ code }: CodeBlockProps) {
  return (
    <pre className="overflow-x-auto p-3 font-mono text-xs whitespace-pre-wrap">
      {code}
    </pre>
  );
}
