export class CalendarMonth {
  private constructor(readonly key: string) {}

  static of(date: Date, timeZone: string): CalendarMonth {
    const parts = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit" }).formatToParts(date);
    const read = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
    return new CalendarMonth(`${read("year")}-${read("month")}`);
  }

  static fromKey(key: string): CalendarMonth {
    return new CalendarMonth(key);
  }

  equals(other: CalendarMonth): boolean {
    return this.key === other.key;
  }
}
