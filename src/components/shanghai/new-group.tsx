"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Check, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createShanghaiGroup } from "@/lib/actions/shanghai";

type Stage = "idle" | "creating" | "opening";

/** One line to start a group: dates, flight, hotel. Opens the workspace straight away. */
export function NewGroup({ today }: { today: string }) {
  const router = useRouter();
  const [label, setLabel] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [flight, setFlight] = useState("");
  const [hotel, setHotel] = useState("");
  const [stage, setStage] = useState<Stage>("idle");
  const busy = stage !== "idle";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!start || !end) return void toast.error("Choose the entry and exit dates");
    setStage("creating");
    try {
      const res = await createShanghaiGroup({ label, travel_date: start, travel_end_date: end, arrival_flight_no: flight, hotel_name: hotel });
      if (!res.ok) {
        setStage("idle");
        return void toast.error(res.error);
      }
      const url = `/shanghai-visa/${res.data.id}`;
      setStage("opening");
      router.push(url);
      // Safety net: if the in-app navigation has not landed in a few seconds, load the group page directly.
      window.setTimeout(() => {
        if (window.location.pathname === "/shanghai-visa") window.location.assign(url);
      }, 4000);
    } catch {
      setStage("idle");
      toast.error("Could not reach the server. Reload this page before trying again: the group may already be in the list.");
    }
  }

  return (
    <form onSubmit={submit} className="sv-card p-4" aria-busy={busy}>
      <fieldset disabled={busy} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_0.8fr_1.2fr_auto] lg:items-end">
        <label className="sv-field">
          <span className="sv-label">Group name (optional)</span>
          <input className="sv-input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Shereef family" />
        </label>
        <label className="sv-field">
          <span className="sv-label">Entry date</span>
          <input
            className="sv-input"
            type="date"
            min={today}
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              if (!end || end < e.target.value) setEnd(e.target.value);
            }}
            required
          />
        </label>
        <label className="sv-field">
          <span className="sv-label">Exit date</span>
          <input className="sv-input" type="date" min={start || today} value={end} onChange={(e) => setEnd(e.target.value)} required />
        </label>
        <label className="sv-field">
          <span className="sv-label">Flight</span>
          <input className="sv-input" value={flight} onChange={(e) => setFlight(e.target.value)} placeholder="MU 592" />
        </label>
        <label className="sv-field">
          <span className="sv-label">Hotel</span>
          <input className="sv-input" value={hotel} onChange={(e) => setHotel(e.target.value)} placeholder="Hotel name" />
        </label>
        <button type="submit" className="sv-btn sv-btn--primary">
          {busy ? <Loader2 className="sv-spin" /> : <ArrowRight />} {stage === "creating" ? "Creating…" : stage === "opening" ? "Opening…" : "Start group"}
        </button>
      </fieldset>
      {busy && (
        <div className="sv-progress mt-3" role="status" aria-live="polite">
          <span className="sv-progress-bar" aria-hidden />
          <p className="flex items-center gap-2 text-sm font-semibold">
            {stage === "opening" ? <Check className="size-4 text-[var(--sv-ok)]" /> : <Loader2 className="sv-spin size-4" />}
            {stage === "opening" ? `Group created. Opening ${label.trim() || "it"}…` : "Creating the group…"}
          </p>
        </div>
      )}
    </form>
  );
}
