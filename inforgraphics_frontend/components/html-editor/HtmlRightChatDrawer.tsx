"use client";

import { MessageSquare, PanelRightClose, PanelRightOpen } from "lucide-react";
import ChatbotDemo from "@/components/ai/chatbot";
import { Button } from "@/components/ui/button";
import { useHtmlCanvasSessionStore } from "@/stores/htmlCanvasSessionStore";
import { cn } from "@/lib/utils";

const DRAWER_WIDTH = 320;

export function HtmlRightChatDrawer() {
  const chatOpen = useHtmlCanvasSessionStore((s) => s.chatOpen);
  const setChatOpen = useHtmlCanvasSessionStore((s) => s.setChatOpen);
  const canvasPreset = useHtmlCanvasSessionStore((s) => s.preset);

  return (
    <aside
      className={cn(
        "flex h-full shrink-0 flex-col border-l border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 ease-out",
        chatOpen ? "w-[320px]" : "w-12"
      )}
      style={{ width: chatOpen ? DRAWER_WIDTH : 48 }}
    >
      <div className="flex h-12 shrink-0 items-center justify-between border-b border-sidebar-border bg-sidebar px-2">
        {chatOpen && (
          <div className="flex items-center gap-2 px-2">
            <MessageSquare className="h-4 w-4 text-sidebar-primary" />
            <span className="text-sm font-medium text-sidebar-foreground">
              Assistant
            </span>
          </div>
        )}
        <Button
          type="button"
          size="icon"
          variant="ghost"
          className="ml-auto h-8 w-8 text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          onClick={() => setChatOpen(!chatOpen)}
          aria-label={chatOpen ? "Collapse chat" : "Expand chat"}
        >
          {chatOpen ? (
            <PanelRightClose className="h-4 w-4" />
          ) : (
            <PanelRightOpen className="h-4 w-4" />
          )}
        </Button>
      </div>
      {chatOpen && (
        <div className="naplinc-chatbot-surface flex min-h-0 flex-1 flex-col overflow-hidden border-t border-sidebar-border">
          <p className="border-b border-sidebar-border bg-muted/40 px-3 py-2 text-[11px] leading-relaxed text-muted-foreground">
            Describe your infographic and the assistant will compose it on the canvas.
          </p>
          <div className="min-h-0 flex-1">
            <ChatbotDemo canvasPreset={canvasPreset} />
          </div>
        </div>
      )}
    </aside>
  );
}
