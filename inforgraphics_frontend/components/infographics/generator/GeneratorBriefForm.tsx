"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useProjectStore } from "@/stores/projectStore";

export function GeneratorBriefForm() {
  const generatePlan = useProjectStore((s) => s.generatePlan);
  const loading = useProjectStore((s) => s.loading);
  const activeProject = useProjectStore((s) => s.activeProject);

  const [topic, setTopic] = useState(activeProject?.brief ?? "");
  const [audience, setAudience] = useState("LinkedIn professionals");
  const [tone, setTone] = useState("professional and clear");
  const [bullets, setBullets] = useState("");

  if (!activeProject) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    await generatePlan({
      topic: topic.trim(),
      audience: audience.trim(),
      tone: tone.trim(),
      bullets: bullets
        .split("\n")
        .map((b) => b.trim())
        .filter(Boolean),
    });
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3">
      <div>
        <label className="text-xs font-medium text-muted-foreground">Topic</label>
        <Input
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g. AI layout engine for infographics"
          className="mt-1"
        />
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground">Audience</label>
        <Input
          value={audience}
          onChange={(e) => setAudience(e.target.value)}
          className="mt-1"
        />
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground">Tone</label>
        <Input value={tone} onChange={(e) => setTone(e.target.value)} className="mt-1" />
      </div>
      <div>
        <label className="text-xs font-medium text-muted-foreground">
          Key points (one per line)
        </label>
        <Textarea
          value={bullets}
          onChange={(e) => setBullets(e.target.value)}
          rows={3}
          className="mt-1 resize-none"
          placeholder="Insight one&#10;Insight two"
        />
      </div>
      <Button type="submit" disabled={loading || !topic.trim()} className="w-full">
        {loading ? "Generating…" : "Generate content plan"}
      </Button>
    </form>
  );
}
