"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/** Copies the public customer application link (share it with any individual traveller). */
export function ApplyLinkButton({ className, variant = "outline", size }: { className?: string; variant?: "outline" | "default" | "ghost"; size?: "sm" | "default" | "xs" }) {
  // The address is worked out when the button is pressed, so the page renders the same on the server and in the browser.
  const copy = () => navigator.clipboard.writeText(`${window.location.origin}/apply`).then(() => toast.success("Application link copied: share it with travellers and travel agents")).catch(() => toast.error("Copy failed"));
  return (
    <Button type="button" variant={variant} size={size} className={className} onClick={copy}>
      <Copy /> Copy application link
    </Button>
  );
}
