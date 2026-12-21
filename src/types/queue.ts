import type { Timestamp } from 'firebase/firestore';

export type LanguageCode = 'en' | 'ar' | 'es' | 'fr' | 'hi';

export type ServiceType = 'issuing' | 'info';

export type ServiceReason =
  | 'new_id'
  | 'renewal'
  | 'replacement'
  | 'inquiry'
  | 'status_check'
  | 'documents';

export type CounterStatus = 'open' | 'break' | 'closed';

export type TokenStatus =
  | 'waiting'
  | 'called'
  | 'serving'
  | 'hold'
  | 'completed'
  | 'noshow'
  | 'cancelled';

export type ContactMethod = 'mobile' | 'email';

export type CounterId =
  | 'counter-1'
  | 'counter-2'
  | 'counter-3'
  | 'counter-4'
  | 'counter-5'
  | 'counter-6'
  | 'counter-info';

export interface Counter {
  id: CounterId;
  number: number; // 1..6 issuing, 7 info desk
  label: string;
  type: ServiceType;
  status: CounterStatus;
  currentTokenId?: string | null;
  currentTokenNumber?: string | null;
  agentUid?: string | null;
  agentName?: string | null;
  agentLanguages?: LanguageCode[];
  servedToday: number;
  updatedAt?: Timestamp | null;
}

export interface Token {
  id: string;
  tokenNumber: string; // e.g., A-101, I-001
  sequence: number;
  serviceType: ServiceType;
  serviceReason: ServiceReason;
  priority: boolean;
  citizenName: string;
  maskedContact: string;
  contactMethod: ContactMethod;
  contactHash: string;
  language: LanguageCode;
  status: TokenStatus;
  counterId?: string | null;
  counterNumber?: number | null;
  agentUid?: string | null;
  recallCount: number;
  notes: string;
  createdAt?: Timestamp | null;
  calledAt?: Timestamp | null;
  servedAt?: Timestamp | null;
  completedAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface QueueState {
  dateKey: string;
  issuingSeq: number;
  infoSeq: number;
  lastCalledTokenId?: string | null;
  lastCalledTokenNumber?: string | null;
  lastCalledCounterId?: string | null;
  lastCalledCounterNumber?: number | null;
  lastCalledServiceType?: ServiceType | null;
  lastCalledLanguage?: LanguageCode | null;
  lastCalledTimestamp?: Timestamp | null;
  announcementVersion: number;
  updatedAt?: Timestamp | null;
}

export interface AgentProfile {
  uid: string;
  displayName: string;
  employeeId: string;
  email: string;
  role: 'agent' | 'admin';
  assignedCounterId?: CounterId | null;
  languages: LanguageCode[];
  active: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Announcement {
  id: string;
  tokenId: string;
  tokenNumber: string;
  counterId: CounterId;
  counterNumber: number;
  serviceType: ServiceType;
  language: LanguageCode;
  recall: boolean;
  createdAt?: Timestamp | null;
}

export interface DepartmentSettings {
  departmentName: string;
  branchLocation: string;
  avgIssuingMinutes: number;
  avgInfoMinutes: number;
  defaultLanguage: LanguageCode;
  bilingualAnnouncement: boolean;
  updatedAt?: Timestamp | null;
}

export interface CancelRequest {
  tokenId: string;
  tokenNumber: string;
  contactHash: string;
  createdAt?: Timestamp | null;
}

export interface VerifiedContact {
  method: ContactMethod;
  maskedContact: string;
  contactHash: string;
  verifiedAt: string;
}

export type AppView = 'citizen' | 'counters' | 'agent' | 'display';

export const DEFAULT_COUNTERS: Omit<Counter, 'updatedAt'>[] = [
  { id: 'counter-1', number: 1, label: 'Counter 1', type: 'issuing', status: 'open', currentTokenId: null, currentTokenNumber: null, agentUid: null, agentName: null, agentLanguages: ['en'], servedToday: 0 },
  { id: 'counter-2', number: 2, label: 'Counter 2', type: 'issuing', status: 'open', currentTokenId: null, currentTokenNumber: null, agentUid: null, agentName: null, agentLanguages: ['en'], servedToday: 0 },
  { id: 'counter-3', number: 3, label: 'Counter 3', type: 'issuing', status: 'open', currentTokenId: null, currentTokenNumber: null, agentUid: null, agentName: null, agentLanguages: ['en'], servedToday: 0 },
  { id: 'counter-4', number: 4, label: 'Counter 4', type: 'issuing', status: 'closed', currentTokenId: null, currentTokenNumber: null, agentUid: null, agentName: null, agentLanguages: [], servedToday: 0 },
  { id: 'counter-5', number: 5, label: 'Counter 5', type: 'issuing', status: 'closed', currentTokenId: null, currentTokenNumber: null, agentUid: null, agentName: null, agentLanguages: [], servedToday: 0 },
  { id: 'counter-6', number: 6, label: 'Counter 6', type: 'issuing', status: 'closed', currentTokenId: null, currentTokenNumber: null, agentUid: null, agentName: null, agentLanguages: [], servedToday: 0 },
  { id: 'counter-info', number: 7, label: 'Information Desk', type: 'info', status: 'open', currentTokenId: null, currentTokenNumber: null, agentUid: null, agentName: null, agentLanguages: ['en'], servedToday: 0 },
];

export const ADMIN_EMAIL = 'ashraff6119@gmail.com';
