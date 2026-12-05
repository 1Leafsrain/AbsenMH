// Writing out a repeating agenda entry as dated occurrences.
type Dated = { startDate: string; endDate?: string };

const DAY = 86_400_000;
const text = (value: Date) => value.toISOString().slice(0, 10);

/** The same day of a later month; a day that month lacks (31 February) falls on its last day. */
function addMonths(date: string, months: number) {
  const [year, month, dayOfMonth] = date.split('-').map(Number);
  const last = new Date(Date.UTC(year, month - 1 + months + 1, 0)).getUTCDate();
  return text(new Date(Date.UTC(year, month - 1 + months, Math.min(dayOfMonth, last))));
}

export function occurrences<Event extends Dated>(event: Event, repeat: 'WEEKLY' | 'MONTHLY', count: number): Event[] {
  const length = event.endDate ? Date.parse(event.endDate) - Date.parse(event.startDate) : 0;
  return Array.from({ length: count }, (_, index) => {
    const startDate =
      repeat === 'WEEKLY' ? text(new Date(Date.parse(event.startDate) + index * 7 * DAY)) : addMonths(event.startDate, index);
    return { ...event, startDate, endDate: event.endDate ? text(new Date(Date.parse(startDate) + length)) : undefined };
  });
}
