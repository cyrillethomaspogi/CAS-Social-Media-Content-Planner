import {
  CalendarActivity,
  ContentMaterial,
  TaskItem,
  TeamMember,
} from '../types';

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheetTitles: string[];
}

export interface SyncPayload {
  activities: CalendarActivity[];
  tasks: TaskItem[];
  contents: ContentMaterial[];
  members: TeamMember[];
}

const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

async function parseResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const message =
      errBody?.error?.message || `Google Sheets API error (${res.status})`;
    throw new Error(message);
  }
  return res.json() as Promise<T>;
}

export async function createCasSpreadsheet(
  accessToken: string,
  title: string
): Promise<SpreadsheetMetadata> {
  const res = await fetch(SHEETS_BASE, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      properties: { title },
      sheets: [
        { properties: { title: 'Content Calendar' } },
        { properties: { title: 'Task Assignments' } },
        { properties: { title: 'Content Materials' } },
        { properties: { title: 'Published Archive' } },
      ],
    }),
  });

  const data = await parseResponse<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
    sheets: Array<{ properties: { title: string } }>;
  }>(res);

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties.title,
    spreadsheetUrl: data.spreadsheetUrl,
    sheetTitles: data.sheets.map((s) => s.properties.title),
  };
}

export async function getSpreadsheetMetadata(
  accessToken: string,
  spreadsheetId: string
): Promise<SpreadsheetMetadata> {
  const res = await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(
      spreadsheetId
    )}?fields=spreadsheetId,spreadsheetUrl,properties.title,sheets.properties.title`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  const data = await parseResponse<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    properties: { title: string };
    sheets: Array<{ properties: { title: string } }>;
  }>(res);

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties.title,
    spreadsheetUrl: data.spreadsheetUrl,
    sheetTitles: data.sheets.map((s) => s.properties.title),
  };
}

export async function readSheetPreview(
  accessToken: string,
  spreadsheetId: string,
  sheetTitle: string
): Promise<string[][]> {
  const safeRange = `'${sheetTitle.replace(/'/g, "''")}'!A1:H25`;
  const res = await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(safeRange)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  const data = await parseResponse<{ values?: string[][] }>(res);
  return data.values || [];
}

async function ensureRequiredTabs(
  accessToken: string,
  spreadsheetId: string,
  requiredTabs: string[]
): Promise<string[]> {
  const meta = await getSpreadsheetMetadata(accessToken, spreadsheetId);
  const missing = requiredTabs.filter((tab) => !meta.sheetTitles.includes(tab));

  if (missing.length > 0) {
    const res = await fetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: missing.map((title) => ({
            addSheet: { properties: { title } },
          })),
        }),
      }
    );
    await parseResponse(res);
  }

  return requiredTabs;
}

export async function syncWorkspaceToSheets(
  accessToken: string,
  spreadsheetId: string,
  payload: SyncPayload
): Promise<{ updatedCells: number; syncedAt: string; title: string }> {
  const requiredTabs = [
    'Content Calendar',
    'Task Assignments',
    'Content Materials',
    'Published Archive',
  ];

  await ensureRequiredTabs(accessToken, spreadsheetId, requiredTabs);
  const meta = await getSpreadsheetMetadata(accessToken, spreadsheetId);

  const memberName = (id: string) =>
    payload.members.find((m) => m.id === id)?.name || id;

  const calendarRows: string[][] = [
    ['ID', 'Date', 'Time', 'Activity Title', 'Type', 'Category', 'Assignees', 'Location / Link', 'Completed'],
    ...payload.activities.map((a) => [
      a.id,
      a.date,
      `${a.startTime} - ${a.endTime}`,
      a.title,
      a.type,
      a.category,
      a.assigneeIds.map(memberName).join(', '),
      a.locationOrLink,
      a.completed ? 'Yes' : 'No',
    ]),
  ];

  const taskRows: string[][] = [
    ['ID', 'Task Title', 'Category', 'Assignee', 'Due Date', 'Priority', 'Status'],
    ...payload.tasks.map((t) => [
      t.id,
      t.title,
      t.category,
      memberName(t.assigneeId),
      t.dueDate,
      t.priority,
      t.status,
    ]),
  ];

  const contentRows: string[][] = [
    ['ID', 'Content Title', 'Category', 'Format', 'Owner', 'Target Publish Date', 'Stage', 'Manual FB Link'],
    ...payload.contents.map((c) => [
      c.id,
      c.title,
      c.category,
      c.format,
      memberName(c.ownerId),
      `${c.targetPublishDate} ${c.targetPublishTime}`,
      c.stage,
      c.manualPostUrl || 'Pending manual publish',
    ]),
  ];

  const archiveRows: string[][] = [
    ['ID', 'Published Title', 'Category', 'Format', 'Published At', 'Facebook URL', 'Reach', 'Reactions', 'Comments', 'Shares'],
    ...payload.contents
      .filter((c) => c.stage === 'Published (Manual)')
      .map((c) => [
        c.id,
        c.title,
        c.category,
        c.format,
        c.publishedAt || c.targetPublishDate,
        c.manualPostUrl || '',
        String(c.metrics?.reach ?? 0),
        String(c.metrics?.reactions ?? 0),
        String(c.metrics?.comments ?? 0),
        String(c.metrics?.shares ?? 0),
      ]),
  ];

  // Clear previous contents first so stale rows are removed cleanly
  const clearRes = await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchClear`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        ranges: requiredTabs.map((t) => `'${t}'!A1:Z500`),
      }),
    }
  );
  await parseResponse(clearRes);

  const updateRes = await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: "'Content Calendar'!A1", values: calendarRows },
          { range: "'Task Assignments'!A1", values: taskRows },
          { range: "'Content Materials'!A1", values: contentRows },
          { range: "'Published Archive'!A1", values: archiveRows },
        ],
      }),
    }
  );

  const result = await parseResponse<{ totalUpdatedCells?: number }>(updateRes);

  return {
    updatedCells: result.totalUpdatedCells ?? 0,
    syncedAt: new Date().toISOString(),
    title: meta.title,
  };
}

export function extractSpreadsheetIdFromInput(input: string): string {
  const trimmed = input.trim();
  const match = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : trimmed;
}
