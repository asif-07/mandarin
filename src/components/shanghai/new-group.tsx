"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { createShanghaiGroup } from "@/lib/actions/shanghai";

/** One line to start a group: dates, flight, hotel. Opens the workspace straight away. */
export function NewGroup({ today }: { today: string }) {
  const router = useRouter();
  const [label, setLabel] = useState("");
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [flight, setFlight] = useState("");
  const [hotel, setHotel] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!start || !end) return void toast.error("Choose the entry and exit dates");
    setPending(true);
    const res = await createShanghaiGroup({ label, travel_date: start, travel_end_date: end, arrival_flight_no: flight, hotel_name: hotel });
    if (!res.ok) {
      setPending(false);
      return void toast.error(res.error);
    }
    router.push(`/shanghai-visa/${res.data.id}`);
  }

  return (
    <form onSubmit={submit} className="sv-card grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_0.8fr_1.2fr_auto] lg:items-end">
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
      <button type="submit" className="sv-btn sv-btn--primary" disabled={pending}>
        {pending ? <Loader2 className="sv-spin" /> : <ArrowRight />} Start group
      </button>
    </form>
  );
}
