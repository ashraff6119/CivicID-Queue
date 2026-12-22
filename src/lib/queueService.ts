import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_COUNTERS,
  type AgentProfile,
  type Counter,
  type CounterId,
  type CounterStatus,
  type DepartmentSettings,
  type LanguageCode,
  type ServiceReason,
  type ServiceType,
  type Token,
  type VerifiedContact,
} from '../types/queue';
import { db, handleFirestoreError, OperationType } from './firebase';

export function getTodayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function generateId(prefix: string): string {
  const rand = crypto.getRandomValues(new Uint8Array(6));
  const hex = Array.from(rand, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${prefix}-${Date.now()}-${hex}`;
}

export function formatTokenNumber(serviceType: ServiceType, sequence: number): string {
  if (serviceType === 'issuing') {
    return `A-${100 + sequence}`;
  }
  return `I-${String(sequence).padStart(3, '0')}`;
}

export async function initializeDefaultCounters(): Promise<void> {
  const batch = writeBatch(db);
  try {
    for (const c of DEFAULT_COUNTERS) {
      const ref = doc(db, 'counters', c.id);
      batch.set(ref, {
        ...c,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'counters');
  }
}

export async function issueDigitalToken(params: {
  verified: VerifiedContact;
  serviceType: ServiceType;
  serviceReason: ServiceReason;
  priority: boolean;
  citizenName: string;
  language: LanguageCode;
}): Promise<Token> {
  const stateRef = doc(db, 'queueState', 'daily');
  const dateKey = getTodayDateKey();
  const tokenId = generateId('tk');
  const tokenRef = doc(db, 'tokens', tokenId);

  try {
    const result = await runTransaction(db, async (tx) => {
      const snap = await tx.get(stateRef);
      let nextSeq = 1;
      let issuingSeq = 0;
      let infoSeq = 0;

      if (!snap.exists()) {
        if (params.serviceType === 'issuing') {
          issuingSeq = 1;
          infoSeq = 0;
          nextSeq = 1;
        } else {
          issuingSeq = 0;
          infoSeq = 1;
          nextSeq = 1;
        }
        tx.set(stateRef, {
          dateKey,
          issuingSeq,
          infoSeq,
          announcementVersion: 0,
          updatedAt: serverTimestamp(),
        });
      } else {
        const data = snap.data();
        const sameDay = data.dateKey === dateKey;
        const currIssuing = sameDay ? Number(data.issuingSeq || 0) : 0;
        const currInfo = sameDay ? Number(data.infoSeq || 0) : 0;

        if (params.serviceType === 'issuing') {
          issuingSeq = currIssuing + 1;
          infoSeq = currInfo;
          nextSeq = issuingSeq;
        } else {
          issuingSeq = currIssuing;
          infoSeq = currInfo + 1;
          nextSeq = infoSeq;
        }

        tx.update(stateRef, {
          dateKey,
          issuingSeq,
          infoSeq,
          updatedAt: serverTimestamp(),
        });
      }

      const tokenNumber = formatTokenNumber(params.serviceType, nextSeq);
      const cleanName = params.citizenName.trim().slice(0, 60);

      const newTokenPayload = {
        id: tokenId,
        tokenNumber,
        sequence: nextSeq,
        serviceType: params.serviceType,
        serviceReason: params.serviceReason,
        priority: params.priority,
        citizenName: cleanName,
        maskedContact: params.verified.maskedContact.slice(0, 40),
        contactMethod: params.verified.method,
        contactHash: params.verified.contactHash,
        language: params.language,
        status: 'waiting' as const,
        counterId: null,
        counterNumber: null,
        agentUid: null,
        recallCount: 0,
        notes: '',
        createdAt: serverTimestamp(),
        calledAt: null,
        servedAt: null,
        completedAt: null,
        updatedAt: serverTimestamp(),
      };

      tx.set(tokenRef, newTokenPayload);

      return {
        ...newTokenPayload,
        createdAt: null,
        updatedAt: null,
      } as Token;
    });

    return result;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'tokens');
  }
}

export async function requestTokenCancellation(token: Token, contactHash: string): Promise<void> {
  const path = `cancelRequests/${token.id}`;
  try {
    await setDoc(doc(db, 'cancelRequests', token.id), {
      tokenId: token.id,
      tokenNumber: token.tokenNumber,
      contactHash,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveAgentProfileAndClaimCounter(params: {
  uid: string;
  email: string;
  displayName: string;
  employeeId: string;
  languages: LanguageCode[];
  assignedCounterId: CounterId;
  existingProfile: AgentProfile | null;
  counters: Counter[];
  isAdminUser: boolean;
}): Promise<void> {
  const agentRef = doc(db, 'agents', params.uid);
  const cleanName = params.displayName.trim().slice(0, 80);
  const cleanEmpId = params.employeeId.trim().slice(0, 32);
  const langs: LanguageCode[] = params.languages.length > 0 ? params.languages.slice(0, 5) : ['en'];

  try {
    if (!params.existingProfile) {
      await setDoc(agentRef, {
        uid: params.uid,
        displayName: cleanName,
        employeeId: cleanEmpId,
        email: params.email.slice(0, 120),
        role: params.isAdminUser ? 'admin' : 'agent',
        assignedCounterId: params.assignedCounterId,
        languages: langs,
        active: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(agentRef, {
        displayName: cleanName,
        employeeId: cleanEmpId,
        assignedCounterId: params.assignedCounterId,
        languages: langs,
        updatedAt: serverTimestamp(),
      });
    }

    const batch = writeBatch(db);
    for (const c of params.counters) {
      if (c.id !== params.assignedCounterId && c.agentUid === params.uid) {
        batch.update(doc(db, 'counters', c.id), {
          agentUid: null,
          agentName: null,
          agentLanguages: [],
          updatedAt: serverTimestamp(),
        });
      }
    }

    const targetMeta = DEFAULT_COUNTERS.find((d) => d.id === params.assignedCounterId)!;
    const existingTarget = params.counters.find((c) => c.id === params.assignedCounterId);

    if (!existingTarget) {
      batch.set(doc(db, 'counters', params.assignedCounterId), {
        ...targetMeta,
        status: 'open',
        agentUid: params.uid,
        agentName: cleanName,
        agentLanguages: langs,
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(doc(db, 'counters', params.assignedCounterId), {
        status: existingTarget.status === 'closed' ? 'open' : existingTarget.status,
        agentUid: params.uid,
        agentName: cleanName,
        agentLanguages: langs,
        updatedAt: serverTimestamp(),
      });
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `agents/${params.uid}`);
  }
}

export async function updateCounterStatus(counterId: CounterId, status: CounterStatus): Promise<void> {
  try {
    await updateDoc(doc(db, 'counters', counterId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `counters/${counterId}`);
  }
}

export async function callTokenToCounter(params: {
  token: Token;
  counter: Counter;
  agentUid: string;
  recall?: boolean;
}): Promise<void> {
  const { token, counter, agentUid, recall = false } = params;
  const tokenRef = doc(db, 'tokens', token.id);
  const counterRef = doc(db, 'counters', counter.id);
  const stateRef = doc(db, 'queueState', 'daily');
  const announcementId = generateId('an');
  const announcementRef = doc(db, 'announcements', announcementId);

  try {
    await runTransaction(db, async (tx) => {
      const stateSnap = await tx.get(stateRef);
      const currVersion = stateSnap.exists() ? Number(stateSnap.data().announcementVersion || 0) : 0;

      tx.update(tokenRef, {
        status: 'called',
        counterId: counter.id,
        counterNumber: counter.number,
        agentUid,
        recallCount: recall ? Math.min(20, (token.recallCount || 0) + 1) : token.recallCount || 0,
        calledAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(counterRef, {
        status: 'open',
        currentTokenId: token.id,
        currentTokenNumber: token.tokenNumber,
        updatedAt: serverTimestamp(),
      });

      if (stateSnap.exists()) {
        tx.update(stateRef, {
          lastCalledTokenId: token.id,
          lastCalledTokenNumber: token.tokenNumber,
          lastCalledCounterId: counter.id,
          lastCalledCounterNumber: counter.number,
          lastCalledServiceType: counter.type,
          lastCalledLanguage: token.language,
          lastCalledTimestamp: serverTimestamp(),
          announcementVersion: currVersion + 1,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(announcementRef, {
        id: announcementId,
        tokenId: token.id,
        tokenNumber: token.tokenNumber,
        counterId: counter.id,
        counterNumber: counter.number,
        serviceType: counter.type,
        language: token.language,
        recall,
        createdAt: serverTimestamp(),
      });
    });

    // Clear any stale cancel request if calling (not required to fail if missing)
    const cancelRef = doc(db, 'cancelRequests', token.id);
    const cancelSnap = await getDoc(cancelRef).catch(() => null);
    if (cancelSnap?.exists()) {
      await deleteDoc(cancelRef).catch(() => undefined);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tokens/${token.id}`);
  }
}

export async function startServingToken(tokenId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'tokens', tokenId), {
      status: 'serving',
      servedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tokens/${tokenId}`);
  }
}

export async function holdToken(tokenId: string, counter: Counter): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'tokens', tokenId), {
      status: 'hold',
      updatedAt: serverTimestamp(),
    });
    if (counter.currentTokenId === tokenId) {
      batch.update(doc(db, 'counters', counter.id), {
        currentTokenId: null,
        currentTokenNumber: null,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tokens/${tokenId}`);
  }
}

export async function completeOrCloseToken(params: {
  tokenId: string;
  counter: Counter;
  outcome: 'completed' | 'noshow' | 'cancelled';
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'tokens', params.tokenId), {
      status: params.outcome,
      completedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (params.counter.currentTokenId === params.tokenId) {
      batch.update(doc(db, 'counters', params.counter.id), {
        currentTokenId: null,
        currentTokenNumber: null,
        servedToday: params.outcome === 'completed' ? (params.counter.servedToday || 0) + 1 : params.counter.servedToday || 0,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();

    if (params.outcome === 'cancelled') {
      await deleteDoc(doc(db, 'cancelRequests', params.tokenId)).catch(() => undefined);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tokens/${params.tokenId}`);
  }
}

export async function cancelTokenFromQueue(tokenId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'tokens', tokenId), {
      status: 'cancelled',
      completedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    await deleteDoc(doc(db, 'cancelRequests', tokenId)).catch(() => undefined);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tokens/${tokenId}`);
  }
}

export async function transferTokenService(params: {
  tokenId: string;
  counter: Counter;
  targetType: ServiceType;
}): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'tokens', params.tokenId), {
      status: 'waiting',
      serviceType: params.targetType,
      serviceReason: params.targetType === 'info' ? 'inquiry' : 'new_id',
      counterId: null,
      counterNumber: null,
      agentUid: null,
      updatedAt: serverTimestamp(),
    });
    if (params.counter.currentTokenId === params.tokenId) {
      batch.update(doc(db, 'counters', params.counter.id), {
        currentTokenId: null,
        currentTokenNumber: null,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tokens/${params.tokenId}`);
  }
}

export async function saveTokenNote(tokenId: string, notes: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'tokens', tokenId), {
      notes: notes.trim().slice(0, 240),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `tokens/${tokenId}`);
  }
}

export async function callNextTokenForCounter(params: {
  counter: Counter;
  currentToken: Token | null;
  nextToken: Token | null;
  agentUid: string;
}): Promise<void> {
  const { counter, currentToken, nextToken, agentUid } = params;
  const counterRef = doc(db, 'counters', counter.id);
  const stateRef = doc(db, 'queueState', 'daily');
  const shouldCompleteCurrent =
    currentToken && !['completed', 'noshow', 'cancelled'].includes(currentToken.status);

  try {
    await runTransaction(db, async (tx) => {
      const stateSnap = await tx.get(stateRef);
      const currVersion = stateSnap.exists() ? Number(stateSnap.data().announcementVersion || 0) : 0;

      if (shouldCompleteCurrent && currentToken) {
        tx.update(doc(db, 'tokens', currentToken.id), {
          status: 'completed',
          completedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (nextToken) {
        const announcementId = generateId('an');
        tx.update(doc(db, 'tokens', nextToken.id), {
          status: 'called',
          counterId: counter.id,
          counterNumber: counter.number,
          agentUid,
          recallCount: nextToken.recallCount || 0,
          calledAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.update(counterRef, {
          status: 'open',
          currentTokenId: nextToken.id,
          currentTokenNumber: nextToken.tokenNumber,
          servedToday: shouldCompleteCurrent
            ? (counter.servedToday || 0) + 1
            : counter.servedToday || 0,
          updatedAt: serverTimestamp(),
        });

        if (stateSnap.exists()) {
          tx.update(stateRef, {
            lastCalledTokenId: nextToken.id,
            lastCalledTokenNumber: nextToken.tokenNumber,
            lastCalledCounterId: counter.id,
            lastCalledCounterNumber: counter.number,
            lastCalledServiceType: counter.type,
            lastCalledLanguage: nextToken.language,
            lastCalledTimestamp: serverTimestamp(),
            announcementVersion: currVersion + 1,
            updatedAt: serverTimestamp(),
          });
        }

        tx.set(doc(db, 'announcements', announcementId), {
          id: announcementId,
          tokenId: nextToken.id,
          tokenNumber: nextToken.tokenNumber,
          counterId: counter.id,
          counterNumber: counter.number,
          serviceType: counter.type,
          language: nextToken.language,
          recall: false,
          createdAt: serverTimestamp(),
        });
      } else if (shouldCompleteCurrent) {
        tx.update(counterRef, {
          currentTokenId: null,
          currentTokenNumber: null,
          servedToday: (counter.servedToday || 0) + 1,
          updatedAt: serverTimestamp(),
        });
      }
    });

    if (nextToken) {
      const cancelRef = doc(db, 'cancelRequests', nextToken.id);
      const cancelSnap = await getDoc(cancelRef).catch(() => null);
      if (cancelSnap?.exists()) {
        await deleteDoc(cancelRef).catch(() => undefined);
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `counters/${counter.id}`);
  }
}

export async function skipTokenAtCounter(params: {
  token: Token;
  counter: Counter;
}): Promise<void> {
  const { token, counter } = params;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'tokens', token.id), {
      status: 'hold',
      counterId: null,
      counterNumber: null,
      agentUid: null,
      updatedAt: serverTimestamp(),
    });
    if (counter.currentTokenId === token.id) {
      batch.update(doc(db, 'counters', counter.id), {
        currentTokenId: null,
        currentTokenNumber: null,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tokens/${token.id}`);
  }
}

export async function passTokenToQueue(params: {
  token: Token;
  counter: Counter;
}): Promise<void> {
  const { token, counter } = params;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'tokens', token.id), {
      status: 'waiting',
      counterId: null,
      counterNumber: null,
      agentUid: null,
      updatedAt: serverTimestamp(),
    });
    if (counter.currentTokenId === token.id) {
      batch.update(doc(db, 'counters', counter.id), {
        currentTokenId: null,
        currentTokenNumber: null,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `tokens/${token.id}`);
  }
}

export async function saveDepartmentSettings(settings: Omit<DepartmentSettings, 'updatedAt'>): Promise<void> {
  try {
    await setDoc(doc(db, 'settings', 'department'), {
      departmentName: settings.departmentName.trim().slice(0, 80),
      branchLocation: settings.branchLocation.trim().slice(0, 100),
      avgIssuingMinutes: Math.max(1, Math.min(60, Math.round(settings.avgIssuingMinutes))),
      avgInfoMinutes: Math.max(1, Math.min(60, Math.round(settings.avgInfoMinutes))),
      defaultLanguage: settings.defaultLanguage,
      bilingualAnnouncement: settings.bilingualAnnouncement,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'settings/department');
  }
}
