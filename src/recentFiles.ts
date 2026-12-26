export interface RecentFileUri {
  scheme: string;
  authority?: string;
  path: string;
  query?: string;
  fragment?: string;
}

export interface RecentFile {
  uri: RecentFileUri;
  remoteAuthority?: string;
}

export interface FileNameItem {
  readonly fileName: string;
}

/**
 * Extracts the file entries from the value returned by
 * `_workbench.getRecentlyOpened`. The command returns workspace entries in a
 * separate array, so only `files` has to be considered here.
 */
export function extractRecentFiles(value: unknown): RecentFile[] {
  if (!isRecord(value) || !Array.isArray(value.files)) {
    return [];
  }

  const seen = new Set<string>();
  const files: RecentFile[] = [];

  for (const entry of value.files) {
    if (!isRecord(entry)) {
      continue;
    }

    const uri = toUri(entry.fileUri);
    if (!uri || uri.scheme === 'untitled') {
      continue;
    }

    const key = uriKey(uri);
    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    const file: RecentFile = { uri };
    const remoteAuthority = toNonEmptyString(entry.remoteAuthority);
    if (remoteAuthority !== undefined) {
      file.remoteAuthority = remoteAuthority;
    }

    files.push(file);
  }

  return files;
}

export function fileNameFromPath(path: string): string {
  const slash = path.lastIndexOf('/');
  return slash === -1 ? path : path.slice(slash + 1);
}

/**
 * VS Code's Quick Pick keeps the input order while filtering when
 * `sortByLabel` is false. Moving contiguous or camelCase filename matches to
 * the front therefore prioritizes them over path-only matches without losing
 * MRU order within each group.
 */
export function prioritizeFileNameMatches<T extends FileNameItem>(
  items: readonly T[],
  query: string
): T[] {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) {
    return items.slice();
  }

  const nameMatches: T[] = [];
  const others: T[] = [];
  for (const item of items) {
    if (matchesFileName(needle, item.fileName)) {
      nameMatches.push(item);
    } else {
      others.push(item);
    }
  }

  return [...nameMatches, ...others];
}

function matchesFileName(query: string, fileName: string): boolean {
  if (fileName.toLowerCase().includes(query)) {
    return true;
  }

  return matchesCamelCase(query, fileName);
}

function matchesCamelCase(query: string, fileName: string): boolean {
  const anchors = camelCaseAnchors(fileName);
  const matchesFrom = (queryIndex: number, fileNameIndex: number): boolean => {
    if (queryIndex === query.length) {
      return true;
    }
    if (fileNameIndex >= fileName.length) {
      return false;
    }
    if (fileName.charAt(fileNameIndex).toLowerCase() !== query.charAt(queryIndex)) {
      return false;
    }
    if (queryIndex + 1 === query.length) {
      return true;
    }
    if (matchesFrom(queryIndex + 1, fileNameIndex + 1)) {
      return true;
    }
    return anchors.some((anchor) =>
      anchor > fileNameIndex && matchesFrom(queryIndex + 1, anchor)
    );
  };

  return anchors.some((anchor) => matchesFrom(0, anchor));
}

function camelCaseAnchors(fileName: string): number[] {
  const anchors: number[] = [];
  for (let index = 0; index < fileName.length; index++) {
    const character = fileName.charAt(index);
    const previous = fileName.charAt(index - 1);
    if (
      index === 0 ||
      isUpperCase(character) ||
      isDigit(character) ||
      !isAlphanumeric(previous)
    ) {
      anchors.push(index);
    }
  }
  return anchors;
}

function isUpperCase(character: string): boolean {
  return character >= 'A' && character <= 'Z';
}

function isDigit(character: string): boolean {
  return character >= '0' && character <= '9';
}

function isAlphanumeric(character: string): boolean {
  return isUpperCase(character) || (character >= 'a' && character <= 'z') || isDigit(character);
}

function toUri(value: unknown): RecentFileUri | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  const scheme = toNonEmptyString(value.scheme);
  const path = toNonEmptyString(value.path);
  if (scheme === undefined || !/^[a-zA-Z][a-zA-Z0-9+.-]*$/.test(scheme) || path === undefined) {
    return undefined;
  }

  const uri: RecentFileUri = { scheme, path };
  const authority = toNonEmptyString(value.authority);
  if (authority !== undefined) {
    uri.authority = authority;
  }

  const query = toNonEmptyString(value.query);
  if (query !== undefined) {
    uri.query = query;
  }

  const fragment = toNonEmptyString(value.fragment);
  if (fragment !== undefined) {
    uri.fragment = fragment;
  }

  return uri;
}

function uriKey(uri: RecentFileUri): string {
  let key = `${uri.scheme}://${uri.authority ?? ''}${uri.path}`;
  if (uri.query !== undefined) {
    key += `?${uri.query}`;
  }
  if (uri.fragment !== undefined) {
    key += `#${uri.fragment}`;
  }
  return key;
}

function toNonEmptyString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
