export type SessionKind = "pre" | "regular" | "after" | "closed";

export type SessionSnapshot = {
  kind: SessionKind;
  label: string;
  nyClock: string;
  nyDate: string;
  weekday: string;
  minutesToNext: number;
  nextLabel: string;
};

function nyParts(now: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    weekday: get("weekday"),
    month: get("month"),
    day: get("day"),
    hour: Number(get("hour")),
    minute: Number(get("minute")),
  };
}

export function describeUsSession(now = new Date()): SessionSnapshot {
  const p = nyParts(now);
  const mins = p.hour * 60 + p.minute;
  const weekend = p.weekday === "Sat" || p.weekday === "Sun";
  const nyClock = `${String(p.hour).padStart(2, "0")}:${String(p.minute).padStart(2, "0")} ET`;
  const nyDate = `${p.weekday} ${p.month} ${p.day}`;

  if (weekend) {
    const toMonday = p.weekday === "Sat" ? (24 * 60 - mins) + 24 * 60 + (4 * 60) : (24 * 60 - mins) + (4 * 60);
    return {
      kind: "closed",
      label: "Weekend — cash session closed",
      nyClock,
      nyDate,
      weekday: p.weekday,
      minutesToNext: toMonday,
      nextLabel: "Pre-market Mon 04:00",
    };
  }

  const pre = 4 * 60;
  const open = 9 * 60 + 30;
  const close = 16 * 60;
  const afterEnd = 20 * 60;

  if (mins < pre) {
    return {
      kind: "closed",
      label: "Overnight — waiting on pre-market",
      nyClock,
      nyDate,
      weekday: p.weekday,
      minutesToNext: pre - mins,
      nextLabel: "Pre-market 04:00",
    };
  }
  if (mins < open) {
    return {
      kind: "pre",
      label: "Pre-market",
      nyClock,
      nyDate,
      weekday: p.weekday,
      minutesToNext: open - mins,
      nextLabel: "Cash open 09:30",
    };
  }
  if (mins < close) {
    return {
      kind: "regular",
      label: "Cash session open",
      nyClock,
      nyDate,
      weekday: p.weekday,
      minutesToNext: close - mins,
      nextLabel: "Cash close 16:00",
    };
  }
  if (mins < afterEnd) {
    return {
      kind: "after",
      label: "After hours",
      nyClock,
      nyDate,
      weekday: p.weekday,
      minutesToNext: afterEnd - mins,
      nextLabel: "Session ends 20:00",
    };
  }
  return {
    kind: "closed",
    label: "Closed for the night",
    nyClock,
    nyDate,
    weekday: p.weekday,
    minutesToNext: 24 * 60 - mins + pre,
    nextLabel: "Pre-market 04:00",
  };
}

export function formatCountdown(minutes: number) {
  const h = Math.floor(Math.max(0, minutes) / 60);
  const m = Math.max(0, minutes) % 60;
  if (h <= 0) return `${m}m`;
  return `${h}h ${m}m`;
}
