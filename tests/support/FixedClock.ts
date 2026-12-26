import type { Clock } from "@/application/ports/services";

export class FixedClock implements Clock {
  constructor(private current: Date = new Date("2026-03-15T15:00:00Z")) {}

  now(): Date {
    return new Date(this.current);
  }

  set(iso: string): void {
    this.current = new Date(iso);
  }

  advanceMinutes(minutes: number): void {
    this.current = new Date(this.current.getTime() + minutes * 60_000);
  }
}
