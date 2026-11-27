import type { AcademicTask, CalendarEventItem } from '../types';

export async function fetchUpcomingCalendarEvents(
  accessToken: string,
  daysAhead = 14
): Promise<CalendarEventItem[]> {
  const now = new Date();
  const future = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);
  const params = new URLSearchParams({
    timeMin: now.toISOString(),
    timeMax: future.toISOString(),
    singleEvents: 'true',
    orderBy: 'startTime',
    maxResults: '30',
  });

  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`,
    {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error?.message || `Calendar API error (${res.status})`);
  }

  const data = (await res.json()) as {
    items?: Array<{
      id: string;
      summary?: string;
      location?: string;
      htmlLink?: string;
      start?: { dateTime?: string; date?: string };
      end?: { dateTime?: string; date?: string };
    }>;
  };

  return (data.items ?? []).map((item) => ({
    id: item.id,
    summary: item.summary || 'Untitled Event',
    start: item.start?.dateTime || item.start?.date || '',
    end: item.end?.dateTime || item.end?.date || '',
    location: item.location,
    htmlLink: item.htmlLink,
  }));
}

export async function pushTaskToGoogleCalendar(
  accessToken: string,
  task: AcademicTask
): Promise<string> {
  const eventPayload = {
    summary: `[${task.courseCode}] ${task.title}`,
    description: `ScholarFlow ${task.goalHorizon} goal · Grade Weightage: ${task.weightagePercent}%`,
    start: { date: task.dueDate },
    end: { date: task.dueDate },
  };

  const res = await fetch(
    'https://www.googleapis.com/calendar/v3/calendars/primary/events',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(eventPayload),
    }
  );

  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    throw new Error(errBody?.error?.message || `Failed to create calendar event (${res.status})`);
  }

  const created = (await res.json()) as { id: string };
  return created.id;
}

export function downloadTasksAsICS(tasks: AcademicTask[]): void {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ScholarFlow//Student Academic Planner//EN',
  ];

  tasks.forEach((task) => {
    const cleanDate = task.dueDate.replace(/-/g, '');
    lines.push('BEGIN:VEVENT');
    lines.push(`UID:${task.id}@scholarflow.app`);
    lines.push(`DTSTART;VALUE=DATE:${cleanDate}`);
    lines.push(`SUMMARY:[${task.courseCode}] ${task.title}`);
    lines.push(
      `DESCRIPTION:Horizon: ${task.goalHorizon} | Grade Weight: ${task.weightagePercent}% | Status: ${task.status}`
    );
    lines.push('END:VEVENT');
  });

  lines.push('END:VCALENDAR');
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'scholarflow-schedule.ics';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
