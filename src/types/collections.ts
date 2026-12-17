import type { RequestAuth, RequestBody, KeyValue } from "./request";

export interface Folder {
  id: string;
  collectionId: string;
  parentId: string | null;
  name: string;
}

export interface RequestSummary {
  id: string;
  collectionId: string;
  folderId: string | null;
  name: string;
  method: string;
  url: string;
}

export interface CollectionTree {
  id: string;
  name: string;
  description: string;
  createdAt: number;
  updatedAt: number;
  folders: Folder[];
  requests: RequestSummary[];
}

export interface RequestData {
  params: KeyValue[];
  headers: KeyValue[];
  auth: RequestAuth;
  body: RequestBody;
  description: string;
}

export interface SavedRequest {
  id: string;
  collectionId: string;
  folderId: string | null;
  name: string;
  method: string;
  url: string;
  data: RequestData;
  updatedAt: number;
}

export interface SaveRequestInput {
  id: string | null;
  collectionId: string;
  folderId: string | null;
  name: string;
  method: string;
  url: string;
  data: RequestData;
}

export interface HistoryEntry {
  id: number;
  method: string;
  url: string;
  status: number | null;
  durationMs: number | null;
  error: string | null;
  createdAt: number;
}

export interface AppSettings {
  theme: "dark" | "light";
  historyEnabled: boolean;
  timeoutMs: number;
  followRedirects: boolean;
  /** Environment whose variables are applied to requests. */
  activeEnvironmentId: string | null;
  /** Save changes to saved requests automatically. */
  autoSave: boolean;
}

export interface Variable {
  id: string;
  key: string;
  value: string;
  enabled: boolean;
  /** Secret values are masked and stored in the OS credential store. */
  secret: boolean;
}

export interface Environment {
  id: string;
  name: string;
  variables: Variable[];
  createdAt: number;
  updatedAt: number;
}
