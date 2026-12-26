'use client';

import { CalendarPlus } from '@/components/icons';

export default function AddToCalendar({ title, startIso, durationMinutes, location }: { title: string; startIso: string; durationMinutes: number; location: string }) {
  function download() {
    const start = new Date(startIso);
    const end = new Date(start.getTime() + durationMinutes * 60_000);
    const stamp = (value: Date) => value.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const escape = (value: string) => value.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');
    const content = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Digizelle//Mentora//FR', 'BEGIN:VEVENT', `UID:mentora-${start.getTime()}@digizelle.fr`, `DTSTAMP:${stamp(new Date())}`, `DTSTART:${stamp(start)}`, `DTEND:${stamp(end)}`, `SUMMARY:${escape(title)}`, `LOCATION:${escape(location)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    const url = URL.createObjectURL(new Blob([content], { type: 'text/calendar;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'reservation-mentora.ics';
    link.click();
    URL.revokeObjectURL(url);
  }
  return <button type="button" className="dz-btn dz-btn-ghost dz-btn-sm" onClick={download}><CalendarPlus size={15} /> Ajouter au calendrier</button>;
}
