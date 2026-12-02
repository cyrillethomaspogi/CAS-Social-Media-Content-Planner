import { clearWorkspaceAccessToken } from './googleAuth';

export class WorkspaceApiError extends Error {
  status: number;
  isAuthExpired: boolean;

  constructor(message: string, status: number, isAuthExpired = false) {
    super(message);
    this.name = 'WorkspaceApiError';
    this.status = status;
    this.isAuthExpired = isAuthExpired;
  }
}

export interface GoogleDocResult {
  documentId: string;
  title: string;
  documentUrl: string;
}

export interface DriveAssetReference {
  fileId: string;
  name: string;
  url: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  thumbnailLink?: string;
  uploadedAt: string;
}

export interface DriveFolderMeta {
  id: string;
  name: string;
  webViewLink?: string;
}

export interface DriveItemSummary {
  id: string;
  name: string;
  mimeType: string;
  webViewLink: string;
  thumbnailLink?: string;
  modifiedTime?: string;
  size?: string;
  owners?: { displayName?: string; emailAddress?: string }[];
  isFolder: boolean;
}

const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const MAX_DRIVE_IMAGE_BYTES = 15 * 1024 * 1024;

export function extractDriveFolderId(input: string): string {
  const trimmed = input.trim();
  if (!trimmed) return '';
  const folderMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (folderMatch && folderMatch[1]) {
    return folderMatch[1];
  }
  const idParamMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (idParamMatch && idParamMatch[1]) {
    return idParamMatch[1];
  }
  if (/^[a-zA-Z0-9_-]+$/.test(trimmed)) {
    return trimmed;
  }
  return '';
}

async function handleGoogleResponse<T>(res: Response, fallbackMsg: string): Promise<T> {
  if (res.ok) {
    return (await res.json()) as T;
  }

  let apiMessage = fallbackMsg;
  let errorReason = '';
  try {
    const body = (await res.json()) as {
      error?: {
        message?: string;
        status?: string;
        errors?: { reason?: string; message?: string }[];
      };
    };
    if (body?.error?.message) {
      apiMessage = body.error.message;
    }
    if (body?.error?.errors?.[0]?.reason) {
      errorReason = body.error.errors[0].reason;
    }
  } catch {
    // Non-JSON error body
  }

  const isAuthExpired =
    res.status === 401 ||
    errorReason === 'authError' ||
    errorReason === 'insufficientPermissions' ||
    apiMessage.toLowerCase().includes('invalid credentials') ||
    apiMessage.toLowerCase().includes('insufficient authentication scopes');

  if (isAuthExpired) {
    clearWorkspaceAccessToken();
  }

  throw new WorkspaceApiError(apiMessage, res.status, isAuthExpired);
}

export async function createGoogleDocWithContent(
  accessToken: string,
  params: {
    title: string;
    writtenContent: string;
    folderId?: string;
  }
): Promise<GoogleDocResult> {
  const cleanTitle = params.title.trim() || 'Untitled CAS Content';

  // 1. Create the Google Doc via Docs API
  const createRes = await fetch('https://docs.googleapis.com/v1/documents', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ title: cleanTitle }),
  });

  const created = await handleGoogleResponse<{
    documentId: string;
    title: string;
  }>(createRes, 'Failed to create Google Doc.');

  const documentId = created.documentId;

  // 2. Insert initial written content into the new Google Doc
  if (params.writtenContent.trim()) {
    const updateRes = await fetch(
      `https://docs.googleapis.com/v1/documents/${encodeURIComponent(
        documentId
      )}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          requests: [
            {
              insertText: {
                location: { index: 1 },
                text: params.writtenContent,
              },
            },
          ],
        }),
      }
    );

    await handleGoogleResponse(
      updateRes,
      'Google Doc was created, but inserting your written content failed.'
    );
  }

  // 3. Move the document into the designated Google Drive folder if configured
  const folderId = params.folderId?.trim() || '';
  if (folderId) {
    const metaRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        documentId
      )}?fields=parents&supportsAllDrives=true`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    const meta = await handleGoogleResponse<{ parents?: string[] }>(
      metaRes,
      'Created Google Doc, but could not verify its Drive folder placement.'
    );
    const prevParents = (meta.parents || []).join(',');
    const query = new URLSearchParams({
      addParents: folderId,
      supportsAllDrives: 'true',
      fields: 'id,parents',
    });
    if (prevParents) {
      query.set('removeParents', prevParents);
    }

    const moveRes = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        documentId
      )}?${query.toString()}`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    await handleGoogleResponse(
      moveRes,
      'Google Doc created, but could not place it in the designated Google Drive folder. Check folder permissions.'
    );
  }

  return {
    documentId,
    title: created.title || cleanTitle,
    documentUrl: `https://docs.google.com/document/d/${documentId}/edit`,
  };
}

interface DocsParagraphElement {
  textRun?: { content?: string };
}

interface DocsStructuralElement {
  endIndex?: number;
  paragraph?: {
    elements?: DocsParagraphElement[];
  };
}

interface DocsDocumentPayload {
  documentId: string;
  title: string;
  body?: {
    content?: DocsStructuralElement[];
  };
}

export async function readGoogleDocText(
  accessToken: string,
  documentId: string
): Promise<{ title: string; text: string; endIndex: number }> {
  const res = await fetch(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(documentId)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const doc = await handleGoogleResponse<DocsDocumentPayload>(
    res,
    'Unable to read the Google Doc.'
  );

  const elements = doc.body?.content || [];
  let text = '';
  let maxEndIndex = 1;

  for (const el of elements) {
    if (typeof el.endIndex === 'number' && el.endIndex > maxEndIndex) {
      maxEndIndex = el.endIndex;
    }
    const paraElements = el.paragraph?.elements || [];
    for (const pe of paraElements) {
      if (pe.textRun?.content) {
        text += pe.textRun.content;
      }
    }
  }

  // Strip trailing mandatory newline added by Google Docs
  if (text.endsWith('\n')) {
    text = text.slice(0, -1);
  }

  return {
    title: doc.title || 'Untitled Document',
    text,
    endIndex: maxEndIndex,
  };
}

export async function updateGoogleDocText(
  accessToken: string,
  documentId: string,
  nextText: string
): Promise<void> {
  const current = await readGoogleDocText(accessToken, documentId);
  const requests: Record<string, unknown>[] = [];

  if (current.endIndex > 2) {
    requests.push({
      deleteContentRange: {
        range: {
          startIndex: 1,
          endIndex: current.endIndex - 1,
        },
      },
    });
  }

  if (nextText.length > 0) {
    requests.push({
      insertText: {
        location: { index: 1 },
        text: nextText,
      },
    });
  }

  if (requests.length === 0) return;

  const res = await fetch(
    `https://docs.googleapis.com/v1/documents/${encodeURIComponent(
      documentId
    )}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests }),
    }
  );

  await handleGoogleResponse(res, 'Unable to save updates to the Google Doc.');
}

export async function uploadImageToDrive(
  accessToken: string,
  file: File,
  folderId?: string
): Promise<DriveAssetReference> {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(file.type)) {
    throw new Error('Only JPG, JPEG, PNG, and WEBP image files are supported.');
  }
  if (file.size > MAX_DRIVE_IMAGE_BYTES) {
    throw new Error('Image size must be 15 MB or smaller.');
  }

  const metadata: Record<string, unknown> = {
    name: file.name,
    mimeType: file.type,
  };
  if (folderId && folderId.trim()) {
    metadata.parents = [folderId.trim()];
  }

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  form.append('file', file);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,webViewLink,thumbnailLink&supportsAllDrives=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: form,
    }
  );

  const uploaded = await handleGoogleResponse<{
    id: string;
    name: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
    webViewLink?: string;
    thumbnailLink?: string;
  }>(res, 'Failed to upload image to Google Drive.');

  return {
    fileId: uploaded.id,
    name: uploaded.name || file.name,
    url:
      uploaded.webViewLink ||
      `https://drive.google.com/file/d/${uploaded.id}/view`,
    mimeType: uploaded.mimeType,
    thumbnailLink: uploaded.thumbnailLink || '',
    uploadedAt: new Date().toISOString(),
  };
}

export async function fetchDriveImageBlobUrl(
  accessToken: string,
  fileId: string
): Promise<string> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      fileId
    )}?alt=media&supportsAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!res.ok) {
    await handleGoogleResponse(res, 'Could not load image preview from Drive.');
  }

  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function getDriveFolderMetadata(
  accessToken: string,
  folderId: string
): Promise<DriveFolderMeta> {
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      folderId
    )}?fields=id,name,mimeType,webViewLink&supportsAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  const meta = await handleGoogleResponse<{
    id: string;
    name: string;
    mimeType: string;
    webViewLink?: string;
  }>(res, 'Unable to access the specified Google Drive folder.');

  if (meta.mimeType !== 'application/vnd.google-apps.folder') {
    throw new Error('The specified Google Drive ID is not a folder.');
  }

  return {
    id: meta.id,
    name: meta.name,
    webViewLink: meta.webViewLink,
  };
}

interface RawDriveFile {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  thumbnailLink?: string;
  modifiedTime?: string;
  size?: string;
  owners?: { displayName?: string; emailAddress?: string }[];
}

export async function listAuthorizedSharedDriveItems(
  accessToken: string,
  options: {
    folderId?: string;
    searchQuery?: string;
  } = {}
): Promise<DriveItemSummary[]> {
  const clauses: string[] = ['trashed = false'];

  if (options.folderId?.trim()) {
    const safeFolderId = options.folderId.trim().replace(/'/g, "\\'");
    clauses.push(`'${safeFolderId}' in parents`);
  } else {
    clauses.push('sharedWithMe = true');
  }

  if (options.searchQuery?.trim()) {
    const safeTerm = options.searchQuery.trim().replace(/'/g, "\\'");
    clauses.push(`name contains '${safeTerm}'`);
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    pageSize: '60',
    orderBy: 'folder,modifiedTime desc',
    fields:
      'files(id,name,mimeType,webViewLink,thumbnailLink,modifiedTime,size,owners)',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
  });

  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  const data = await handleGoogleResponse<{ files?: RawDriveFile[] }>(
    res,
    'Unable to list authorized Google Drive files.'
  );

  return (data.files || []).map((f) => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    webViewLink:
      f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`,
    thumbnailLink: f.thumbnailLink,
    modifiedTime: f.modifiedTime,
    size: f.size,
    owners: f.owners,
    isFolder: f.mimeType === 'application/vnd.google-apps.folder',
  }));
}

export async function createDriveFolder(
  accessToken: string,
  name: string,
  parentFolderId?: string
): Promise<DriveFolderMeta> {
  const cleanName = name.trim();
  if (!cleanName) {
    throw new Error('Folder name is required.');
  }

  const body: Record<string, unknown> = {
    name: cleanName,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentFolderId?.trim()) {
    body.parents = [parentFolderId.trim()];
  }

  const res = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name,webViewLink&supportsAllDrives=true',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    }
  );

  const created = await handleGoogleResponse<{
    id: string;
    name: string;
    webViewLink?: string;
  }>(res, 'Unable to create Google Drive folder.');

  return {
    id: created.id,
    name: created.name,
    webViewLink: created.webViewLink,
  };
}

export async function moveDriveFileToFolder(
  accessToken: string,
  fileId: string,
  targetFolderId: string
): Promise<void> {
  const cleanFileId = fileId.trim();
  const cleanFolderId = targetFolderId.trim();
  if (!cleanFileId || !cleanFolderId) {
    throw new Error('Both file ID and destination folder ID are required.');
  }

  const metaRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      cleanFileId
    )}?fields=parents&supportsAllDrives=true`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const meta = await handleGoogleResponse<{ parents?: string[] }>(
    metaRes,
    'Unable to inspect existing Drive file parents.'
  );

  const prevParents = (meta.parents || []).join(',');
  const query = new URLSearchParams({
    addParents: cleanFolderId,
    supportsAllDrives: 'true',
    fields: 'id,parents',
  });
  if (prevParents) {
    query.set('removeParents', prevParents);
  }

  const moveRes = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      cleanFileId
    )}?${query.toString()}`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  await handleGoogleResponse(
    moveRes,
    'Unable to move file to the selected Drive folder. Check Drive permissions.'
  );
}

