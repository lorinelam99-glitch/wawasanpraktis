import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  getDoc,
  getFirestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import type {
  AccessRequest,
  BlogComment,
  BlogPost,
  CashflowCategory,
  CashflowInput,
  CashflowTransaction,
  CashflowTxType,
  PostDraftInput,
  SubscriptionPlanId,
  ToolAccessRecord,
  ToolSettings,
} from '../types/blog';
import { formatDateId, validateAuthorName, validatePostInput } from '../utils/blogLogic';
import type { CashflowWallet, RecurringBill, SavingsGoal, WalletTransfer } from '../utils/cashflowExtras';
import {
  DEFAULT_TOOL_SETTINGS,
  isValidPaymentUrl,
  validateCashflowInput,
} from '../utils/cashflowLogic';
import {
  buildNewsletterLeadId,
  coerceNewsletterTopic,
  isValidSubscriberEmail,
  mergeAndDeduplicateSubscribers,
  normalizeEmail,
  sanitizeSubscriberName,
  type NewsletterSource,
  type NewsletterSubscriberRecord,
  type NewsletterTopic,
} from '../utils/retentionLogic';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const auth = getAuth(app);
void setPersistence(auth, browserLocalPersistence).catch(() => {});

export const ADMIN_EMAIL = 'lorinelam99@gmail.com';

export function isAdminUser(user: User | null): boolean {
  return Boolean(
    user &&
      user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function testConnection(): Promise<void> {
  if (
    !firebaseConfig.projectId ||
    !firebaseConfig.firestoreDatabaseId ||
    firebaseConfig.projectId === 'remixed-project-id'
  ) {
    console.error('Please check your Firebase configuration.');
    return;
  }

  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    console.warn('Koneksi internet sedang terputus; Firestore berjalan dalam mode offline sementara.');
    return;
  }

  try {
    await getDocFromServer(doc(db, 'settings', 'cashflowTool'));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const isTransientNetwork =
      message.includes('the client is offline') ||
      message.includes('auth/network-request-failed') ||
      message.includes('unavailable') ||
      message.includes('Failed to get document because the client is offline');

    if (isTransientNetwork) {
      console.warn(
        'Koneksi ke server Firestore belum tersedia saat ini. Periksa jaringan internet Anda atau coba muat ulang halaman.'
      );
    }
  }
}

export async function signInWithGoogle(): Promise<User> {
  const provider = new GoogleAuthProvider();
  const credential = await signInWithPopup(auth, provider);
  const user = credential.user;
  if (user.email && user.emailVerified) {
    const infoPath = `users/${user.uid}/private/info`;
    try {
      await setDoc(
        doc(db, 'users', user.uid, 'private', 'info'),
        {
          displayName: (user.displayName || 'Penulis').slice(0, 100),
          email: user.email.slice(0, 180),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, infoPath);
    }
  }
  return user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

function docToBlogPost(id: string, data: Record<string, unknown>): BlogPost {
  return {
    id,
    title: typeof data.title === 'string' ? data.title : 'Tanpa Judul',
    slug: typeof data.slug === 'string' ? data.slug : id,
    excerpt: typeof data.excerpt === 'string' ? data.excerpt : '',
    content: typeof data.content === 'string' ? data.content : '',
    category:
      data.category === 'Arus Kas' ||
      data.category === 'Investasi' ||
      data.category === 'Perencanaan' ||
      data.category === 'Pajak & Proteksi'
        ? data.category
        : 'Arus Kas',
    coverImage: typeof data.coverImage === 'string' ? data.coverImage : '',
    tags: Array.isArray(data.tags)
      ? data.tags.filter((t): t is string => typeof t === 'string').slice(0, 8)
      : [],
    readMinutes: typeof data.readMinutes === 'number' ? data.readMinutes : 3,
    status: data.status === 'draft' ? 'draft' : 'published',
    featured: Boolean(data.featured),
    authorId: typeof data.authorId === 'string' ? data.authorId : '',
    authorName: typeof data.authorName === 'string' ? data.authorName : 'Penulis',
    publishedAt: typeof data.publishedAt === 'string' ? data.publishedAt : '2026-12-01',
    likesCount: typeof data.likesCount === 'number' ? data.likesCount : 0,
    source: 'cloud',
  };
}

export async function fetchPublishedPosts(): Promise<BlogPost[]> {
  const path = 'posts';
  try {
    const q = query(
      collection(db, path),
      where('status', '==', 'published'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToBlogPost(d.id, d.data()));
  } catch (error) {
    console.warn('Tidak dapat memuat artikel cloud:', error);
    return [];
  }
}

export async function fetchAuthorPosts(uid: string): Promise<BlogPost[]> {
  const path = 'posts';
  try {
    const q = query(
      collection(db, path),
      where('authorId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => docToBlogPost(d.id, d.data()));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function savePostToCloud(
  input: PostDraftInput,
  user: User,
  existingPostId?: string
): Promise<BlogPost> {
  const validation = validatePostInput(input);
  if (!validation.valid || !validation.sanitized) {
    throw new Error('Data artikel belum lengkap atau tidak valid.');
  }
  const clean = validation.sanitized;
  const postId = existingPostId || `post_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `posts/${postId}`;
  const authorName = clean.authorName;

  try {
    if (existingPostId) {
      await updateDoc(doc(db, 'posts', existingPostId), {
        title: clean.title,
        slug: clean.slug,
        excerpt: clean.excerpt,
        content: clean.content,
        category: clean.category,
        coverImage: clean.coverImage,
        tags: clean.tags,
        readMinutes: clean.readMinutes,
        status: clean.status,
        featured: clean.featured,
        authorName,
        publishedAt: clean.publishedAt,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'posts', postId), {
        title: clean.title,
        slug: clean.slug,
        excerpt: clean.excerpt,
        content: clean.content,
        category: clean.category,
        coverImage: clean.coverImage,
        tags: clean.tags,
        readMinutes: clean.readMinutes,
        status: clean.status,
        featured: clean.featured,
        authorId: user.uid,
        authorName,
        publishedAt: clean.publishedAt,
        likesCount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: postId,
      ...clean,
      authorId: user.uid,
      authorName,
      likesCount: 0,
      source: 'cloud',
    };
  } catch (error) {
    handleFirestoreError(
      error,
      existingPostId ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deletePostFromCloud(postId: string): Promise<void> {
  const path = `posts/${postId}`;
  try {
    await deleteDoc(doc(db, 'posts', postId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function bulkUpdatePostsAuthorName(
  posts: BlogPost[],
  rawAuthorName: string
): Promise<{ updatedIds: string[]; authorName: string }> {
  const check = validateAuthorName(rawAuthorName);
  if (!check.valid) {
    throw new Error(check.error || 'Nama penulis tidak valid.');
  }
  const cleanName = check.value;
  const targets = posts.filter((p) => p.source === 'cloud' && p.authorName !== cleanName);
  if (targets.length === 0) {
    return { updatedIds: [], authorName: cleanName };
  }

  const chunkSize = 400;
  try {
    for (let i = 0; i < targets.length; i += chunkSize) {
      const chunk = targets.slice(i, i + chunkSize);
      const batch = writeBatch(db);
      for (const post of chunk) {
        batch.update(doc(db, 'posts', post.id), {
          authorName: cleanName,
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    return {
      updatedIds: targets.map((p) => p.id),
      authorName: cleanName,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'posts');
  }
}

export async function checkUserLikedPost(postId: string, uid: string): Promise<boolean> {
  const path = `posts/${postId}/likes/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'posts', postId, 'likes', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function toggleLikeInCloud(
  postId: string,
  user: User,
  currentlyLiked: boolean
): Promise<void> {
  const path = `posts/${postId}/likes/${user.uid}`;
  try {
    const batch = writeBatch(db);
    const postRef = doc(db, 'posts', postId);
    const likeRef = doc(db, 'posts', postId, 'likes', user.uid);
    if (currentlyLiked) {
      batch.delete(likeRef);
      batch.update(postRef, {
        likesCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(likeRef, {
        userId: user.uid,
        createdAt: serverTimestamp(),
      });
      batch.update(postRef, {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCommentsForPost(postId: string): Promise<BlogComment[]> {
  const path = `posts/${postId}/comments`;
  try {
    const q = query(
      collection(db, 'posts', postId, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null;
      const iso = ts ? ts.toISOString().slice(0, 10) : '2026-12-18';
      return {
        id: d.id,
        postId,
        authorId: typeof data.authorId === 'string' ? data.authorId : '',
        authorName: typeof data.authorName === 'string' ? data.authorName : 'Pembaca',
        body: typeof data.body === 'string' ? data.body : '',
        createdAtLabel: formatDateId(iso, 'short'),
      };
    });
  } catch {
    return [];
  }
}

export async function addCommentToCloud(
  postId: string,
  user: User,
  body: string
): Promise<BlogComment> {
  const cleanBody = body.trim().slice(0, 1500);
  if (cleanBody.length < 2) {
    throw new Error('Komentar minimal 2 karakter.');
  }
  const commentId = `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `posts/${postId}/comments/${commentId}`;
  const authorName = (user.displayName || 'Pembaca').slice(0, 100);
  try {
    await setDoc(doc(db, 'posts', postId, 'comments', commentId), {
      postId,
      authorId: user.uid,
      authorName,
      body: cleanBody,
      createdAt: serverTimestamp(),
    });
    return {
      id: commentId,
      postId,
      authorId: user.uid,
      authorName,
      body: cleanBody,
      createdAtLabel: formatDateId(new Date().toISOString().slice(0, 10), 'short'),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteCommentFromCloud(
  postId: string,
  commentId: string
): Promise<void> {
  const path = `posts/${postId}/comments/${commentId}`;
  try {
    await deleteDoc(doc(db, 'posts', postId, 'comments', commentId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fetchUserBookmarks(uid: string): Promise<string[]> {
  const path = `users/${uid}/bookmarks`;
  try {
    const q = query(collection(db, 'users', uid, 'bookmarks'), limit(100));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.id);
  } catch {
    return [];
  }
}

export async function toggleBookmarkInCloud(
  uid: string,
  postId: string,
  title: string,
  shouldBookmark: boolean
): Promise<void> {
  const path = `users/${uid}/bookmarks/${postId}`;
  try {
    const ref = doc(db, 'users', uid, 'bookmarks', postId);
    if (shouldBookmark) {
      await setDoc(ref, {
        postId,
        title: title.slice(0, 140),
        createdAt: serverTimestamp(),
      });
    } else {
      await deleteDoc(ref);
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function subscribeNewsletterInCloud(user: User): Promise<void> {
  if (!user.email) {
    throw new Error('Akun tidak memiliki alamat email yang terverifikasi.');
  }
  const path = `subscribers/${user.uid}`;
  try {
    await setDoc(doc(db, 'subscribers', user.uid), {
      userId: user.uid,
      email: user.email.slice(0, 180),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchToolSettings(): Promise<ToolSettings> {
  try {
    const snap = await getDoc(doc(db, 'settings', 'cashflowTool'));
    if (!snap.exists()) return { ...DEFAULT_TOOL_SETTINGS };
    const d = snap.data();
    const monthlyAmount =
      typeof d.monthlyPriceAmount === 'number' && Number.isFinite(d.monthlyPriceAmount) && d.monthlyPriceAmount >= 0
        ? Math.round(d.monthlyPriceAmount)
        : DEFAULT_TOOL_SETTINGS.monthlyPriceAmount;
    const annualAmount =
      typeof d.annualPriceAmount === 'number' && Number.isFinite(d.annualPriceAmount) && d.annualPriceAmount >= 0
        ? Math.round(d.annualPriceAmount)
        : DEFAULT_TOOL_SETTINGS.annualPriceAmount;
    return {
      priceLabel:
        typeof d.priceLabel === 'string' && d.priceLabel.trim()
          ? d.priceLabel
          : DEFAULT_TOOL_SETTINGS.priceLabel,
      priceAmount:
        typeof d.priceAmount === 'number'
          ? d.priceAmount
          : annualAmount,
      billingLabel:
        typeof d.billingLabel === 'string' && d.billingLabel.trim()
          ? d.billingLabel
          : DEFAULT_TOOL_SETTINGS.billingLabel,
      monthlyPriceAmount: monthlyAmount,
      monthlyPriceLabel:
        typeof d.monthlyPriceLabel === 'string' && d.monthlyPriceLabel.trim()
          ? d.monthlyPriceLabel
          : DEFAULT_TOOL_SETTINGS.monthlyPriceLabel,
      annualPriceAmount: annualAmount,
      annualPriceLabel:
        typeof d.annualPriceLabel === 'string' && d.annualPriceLabel.trim()
          ? d.annualPriceLabel
          : DEFAULT_TOOL_SETTINGS.annualPriceLabel,
      paymentUrl: typeof d.paymentUrl === 'string' ? d.paymentUrl : '',
      paymentNote:
        typeof d.paymentNote === 'string' && d.paymentNote.trim()
          ? d.paymentNote
          : DEFAULT_TOOL_SETTINGS.paymentNote,
    };
  } catch {
    return { ...DEFAULT_TOOL_SETTINGS };
  }
}

export async function saveToolSettings(settings: ToolSettings): Promise<ToolSettings> {
  const path = 'settings/cashflowTool';
  const cleanUrl = settings.paymentUrl.trim();
  if (!isValidPaymentUrl(cleanUrl)) {
    throw new Error('Link pembayaran harus diawali https:// atau dikosongkan.');
  }
  const monthlyPriceAmount = Math.max(0, Math.min(100_000_000, Math.round(settings.monthlyPriceAmount || 0)));
  const annualPriceAmount = Math.max(0, Math.min(100_000_000, Math.round(settings.annualPriceAmount || 0)));
  const payload: ToolSettings = {
    priceLabel: settings.annualPriceLabel.trim().slice(0, 40) || DEFAULT_TOOL_SETTINGS.annualPriceLabel,
    priceAmount: annualPriceAmount,
    billingLabel:
      settings.billingLabel.trim().slice(0, 80) || DEFAULT_TOOL_SETTINGS.billingLabel,
    monthlyPriceAmount,
    monthlyPriceLabel:
      settings.monthlyPriceLabel.trim().slice(0, 40) || DEFAULT_TOOL_SETTINGS.monthlyPriceLabel,
    annualPriceAmount,
    annualPriceLabel:
      settings.annualPriceLabel.trim().slice(0, 40) || DEFAULT_TOOL_SETTINGS.annualPriceLabel,
    paymentUrl: cleanUrl.slice(0, 500),
    paymentNote: settings.paymentNote.trim().slice(0, 400),
  };
  try {
    await setDoc(doc(db, 'settings', 'cashflowTool'), {
      ...payload,
      updatedAt: serverTimestamp(),
    });
    return payload;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function checkCashflowAccess(uid: string): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'toolAccess', uid));
    if (!snap.exists()) return false;
    const data = snap.data();
    if (data.active !== true) return false;
    if (data.expiresAt instanceof Timestamp) {
      return data.expiresAt.toMillis() > Date.now();
    }
    return true;
  } catch {
    return false;
  }
}

export async function fetchAllToolAccess(): Promise<ToolAccessRecord[]> {
  const path = 'toolAccess';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.updatedAt instanceof Timestamp ? data.updatedAt.toDate() : null;
      const expTs = data.expiresAt instanceof Timestamp ? data.expiresAt.toDate() : null;
      const rawPlanId = data.planId;
      const planId: SubscriptionPlanId | 'lifetime' | undefined =
        rawPlanId === 'monthly' || rawPlanId === 'annual' || rawPlanId === 'lifetime'
          ? rawPlanId
          : undefined;
      return {
        userId: d.id,
        email: typeof data.email === 'string' ? data.email : '',
        active: Boolean(data.active),
        planLabel: typeof data.planLabel === 'string' ? data.planLabel : 'Akses Penuh',
        planId,
        expiresAtIso: expTs ? expTs.toISOString() : undefined,
        expiresAtLabel: expTs ? formatDateId(expTs.toISOString().slice(0, 10), 'short') : undefined,
        updatedAtLabel: ts ? formatDateId(ts.toISOString().slice(0, 10), 'short') : '-',
      };
    });
  } catch {
    return [];
  }
}

export async function setToolAccessStatus(
  targetUserId: string,
  email: string,
  active: boolean,
  planLabel = 'Akses Penuh',
  durationDays?: number
): Promise<void> {
  const path = `toolAccess/${targetUserId}`;
  try {
    const payload: Record<string, unknown> = {
      userId: targetUserId,
      email: email.trim().slice(0, 180),
      active,
      planLabel: planLabel.trim().slice(0, 60) || 'Akses Penuh',
      updatedAt: serverTimestamp(),
    };
    if (active && durationDays && durationDays > 0) {
      payload.planId = durationDays <= 35 ? 'monthly' : 'annual';
      payload.expiresAt = Timestamp.fromMillis(Date.now() + durationDays * 86_400_000);
    }
    await setDoc(doc(db, 'toolAccess', targetUserId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchOwnAccessRequest(uid: string): Promise<AccessRequest | null> {
  try {
    const snap = await getDoc(doc(db, 'accessRequests', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    const ts = data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null;
    return {
      userId: snap.id,
      email: typeof data.email === 'string' ? data.email : '',
      displayName: typeof data.displayName === 'string' ? data.displayName : 'Pembaca',
      note: typeof data.note === 'string' ? data.note : '',
      status:
        data.status === 'approved' || data.status === 'rejected' ? data.status : 'pending',
      createdAtLabel: ts ? formatDateId(ts.toISOString().slice(0, 10), 'short') : '-',
    };
  } catch {
    return null;
  }
}

export async function submitAccessRequest(user: User, note: string): Promise<AccessRequest> {
  if (!user.email || !user.emailVerified) {
    throw new Error('Gunakan akun Google dengan email terverifikasi.');
  }
  const path = `accessRequests/${user.uid}`;
  const cleanNote = note.trim().slice(0, 300);
  try {
    await setDoc(doc(db, 'accessRequests', user.uid), {
      userId: user.uid,
      email: user.email.slice(0, 180),
      displayName: (user.displayName || 'Pembaca').slice(0, 100),
      note: cleanNote,
      status: 'pending',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      userId: user.uid,
      email: user.email,
      displayName: user.displayName || 'Pembaca',
      note: cleanNote,
      status: 'pending',
      createdAtLabel: formatDateId(new Date().toISOString().slice(0, 10), 'short'),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchAllAccessRequests(): Promise<AccessRequest[]> {
  const path = 'accessRequests';
  try {
    const q = query(collection(db, path), limit(200));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt instanceof Timestamp ? data.createdAt.toDate() : null;
      return {
        userId: d.id,
        email: typeof data.email === 'string' ? data.email : '',
        displayName: typeof data.displayName === 'string' ? data.displayName : 'Pembaca',
        note: typeof data.note === 'string' ? data.note : '',
        status:
          data.status === 'approved' || data.status === 'rejected' ? data.status : 'pending',
        createdAtLabel: ts ? formatDateId(ts.toISOString().slice(0, 10), 'short') : '-',
      };
    });
  } catch {
    return [];
  }
}

export async function decideAccessRequest(
  reqItem: AccessRequest,
  approve: boolean,
  planLabel: string,
  planId: SubscriptionPlanId = 'monthly'
): Promise<void> {
  const reqRef = doc(db, 'accessRequests', reqItem.userId);
  const accessRef = doc(db, 'toolAccess', reqItem.userId);
  const batch = writeBatch(db);
  batch.update(reqRef, {
    status: approve ? 'approved' : 'rejected',
    updatedAt: serverTimestamp(),
  });
  const accessPayload: Record<string, unknown> = {
    userId: reqItem.userId,
    email: reqItem.email.slice(0, 180),
    active: approve,
    planLabel: planLabel.trim().slice(0, 60) || 'Akses Penuh',
    updatedAt: serverTimestamp(),
  };
  if (approve) {
    const durationDays = planId === 'annual' ? 365 : 30;
    accessPayload.planId = planId;
    accessPayload.expiresAt = Timestamp.fromMillis(Date.now() + durationDays * 86_400_000);
  }
  batch.set(accessRef, accessPayload);
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `accessRequests/${reqItem.userId}`);
  }
}

export async function fetchCashflowTransactions(uid: string): Promise<CashflowTransaction[]> {
  const path = `users/${uid}/cashflow`;
  try {
    const q = query(collection(db, 'users', uid, 'cashflow'), limit(500));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: uid,
        type: (data.type === 'income' ? 'income' : 'expense') as CashflowTxType,
        category: data.category as CashflowCategory,
        title: typeof data.title === 'string' ? data.title : '',
        amount: typeof data.amount === 'number' ? data.amount : 0,
        date: typeof data.date === 'string' ? data.date : '',
        monthKey: typeof data.monthKey === 'string' ? data.monthKey : '',
        notes: typeof data.notes === 'string' ? data.notes : '',
      };
    });
  } catch {
    return [];
  }
}

export async function saveCashflowTransaction(
  uid: string,
  input: CashflowInput,
  existingId?: string
): Promise<CashflowTransaction> {
  const validation = validateCashflowInput(input);
  if (!validation.valid || !validation.sanitized) {
    throw new Error('Periksa kembali isian transaksi Anda.');
  }
  const clean = validation.sanitized;
  const txId = existingId || `tx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const path = `users/${uid}/cashflow/${txId}`;
  try {
    if (existingId) {
      await updateDoc(doc(db, 'users', uid, 'cashflow', existingId), {
        type: clean.type,
        category: clean.category,
        title: clean.title,
        amount: clean.amount,
        date: clean.date,
        monthKey: clean.monthKey,
        notes: clean.notes,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'users', uid, 'cashflow', txId), {
        userId: uid,
        type: clean.type,
        category: clean.category,
        title: clean.title,
        amount: clean.amount,
        date: clean.date,
        monthKey: clean.monthKey,
        notes: clean.notes,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: txId,
      userId: uid,
      ...clean,
    };
  } catch (error) {
    handleFirestoreError(
      error,
      existingId ? OperationType.UPDATE : OperationType.CREATE,
      path
    );
  }
}

export async function deleteCashflowTransaction(uid: string, txId: string): Promise<void> {
  const path = `users/${uid}/cashflow/${txId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'cashflow', txId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface CashflowWorkspaceData {
  wallets: CashflowWallet[];
  goals: SavingsGoal[];
  budgets: Record<string, number>;
  txWalletMap: Record<string, string>;
  bills: RecurringBill[];
  transfers: WalletTransfer[];
}

export async function fetchCashflowWorkspace(uid: string): Promise<CashflowWorkspaceData | null> {
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'cashflowMeta', 'workspace'));
    if (!snap.exists()) return null;
    const d = snap.data();
    const wallets = Array.isArray(d.wallets)
      ? d.wallets
          .slice(0, 20)
          .filter((w): w is CashflowWallet => Boolean(w && typeof w.id === 'string' && typeof w.name === 'string'))
          .map((w) => ({
            id: w.id.slice(0, 60),
            name: w.name.slice(0, 40),
            kind:
              w.kind === 'bank' || w.kind === 'ewallet' || w.kind === 'tunai' || w.kind === 'tabungan'
                ? w.kind
                : 'bank',
            initialBalance: Number.isFinite(Number(w.initialBalance)) ? Math.round(Number(w.initialBalance)) : 0,
          }))
      : [];
    const goals = Array.isArray(d.goals)
      ? d.goals
          .slice(0, 20)
          .filter((g): g is SavingsGoal => Boolean(g && typeof g.id === 'string' && typeof g.title === 'string'))
          .map((g) => ({
            id: g.id.slice(0, 60),
            title: g.title.slice(0, 60),
            targetAmount: Math.max(0, Math.round(Number(g.targetAmount) || 0)),
            currentAmount: Math.max(0, Math.round(Number(g.currentAmount) || 0)),
            monthlyTarget: Math.max(0, Math.round(Number(g.monthlyTarget) || 0)),
            isEmergencyFund: Boolean(g.isEmergencyFund),
          }))
      : [];
    const budgets: Record<string, number> = {};
    if (d.budgets && typeof d.budgets === 'object') {
      for (const [k, v] of Object.entries(d.budgets as Record<string, unknown>).slice(0, 16)) {
        if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
          budgets[k.slice(0, 40)] = Math.round(v);
        }
      }
    }
    const txWalletMap: Record<string, string> = {};
    if (d.txWalletMap && typeof d.txWalletMap === 'object') {
      for (const [k, v] of Object.entries(d.txWalletMap as Record<string, unknown>).slice(0, 1000)) {
        if (typeof v === 'string' && v.trim()) {
          txWalletMap[k.slice(0, 64)] = v.slice(0, 60);
        }
      }
    }
    const bills: RecurringBill[] = Array.isArray(d.bills)
      ? d.bills
          .slice(0, 50)
          .filter((b): b is RecurringBill => Boolean(b && typeof b.id === 'string' && typeof b.title === 'string'))
          .map((b) => {
            const paidMonths: Record<string, boolean> = {};
            if (b.paidMonths && typeof b.paidMonths === 'object') {
              for (const [mk, flag] of Object.entries(b.paidMonths as Record<string, unknown>).slice(-60)) {
                if (flag === true && /^\d{4}-\d{2}$/.test(mk)) {
                  paidMonths[mk] = true;
                }
              }
            }
            const clean: RecurringBill = {
              id: b.id.slice(0, 60),
              title: b.title.slice(0, 60),
              kind: b.kind === 'cicilan' ? 'cicilan' : 'tagihan',
              amount: Math.max(0, Math.round(Number(b.amount) || 0)),
              dueDay: Math.max(1, Math.min(31, Math.round(Number(b.dueDay) || 1))),
              paidMonths,
            };
            const tenor = Math.max(0, Math.round(Number(b.totalInstallments) || 0));
            const prior = Math.max(0, Math.round(Number(b.paidBefore) || 0));
            if (tenor > 0) clean.totalInstallments = Math.min(360, tenor);
            if (prior > 0) clean.paidBefore = Math.min(360, prior);
            return clean;
          })
      : [];
    const transfers: WalletTransfer[] = Array.isArray(d.transfers)
      ? d.transfers
          .slice(-500)
          .filter(
            (tr): tr is WalletTransfer =>
              Boolean(
                tr &&
                  typeof tr.id === 'string' &&
                  typeof tr.fromWalletId === 'string' &&
                  typeof tr.toWalletId === 'string'
              )
          )
          .map((tr) => ({
            id: tr.id.slice(0, 60),
            fromWalletId: tr.fromWalletId.slice(0, 60),
            toWalletId: tr.toWalletId.slice(0, 60),
            amount: Math.max(0, Math.round(Number(tr.amount) || 0)),
            date:
              typeof tr.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(tr.date)
                ? tr.date
                : new Date().toISOString().slice(0, 10),
            ...(typeof tr.notes === 'string' && tr.notes.trim()
              ? { notes: tr.notes.trim().slice(0, 100) }
              : {}),
          }))
          .filter((tr) => tr.amount > 0 && tr.fromWalletId !== tr.toWalletId)
      : [];
    return { wallets, goals, budgets, txWalletMap, bills, transfers };
  } catch {
    return null;
  }
}

export async function saveCashflowWorkspace(
  uid: string,
  workspace: CashflowWorkspaceData
): Promise<void> {
  const path = `users/${uid}/cashflowMeta/workspace`;
  try {
    const cleanWallets = workspace.wallets.slice(0, 20).map((w) => ({
      id: w.id.slice(0, 60),
      name: w.name.slice(0, 40),
      kind: w.kind,
      initialBalance: Math.round(w.initialBalance || 0),
    }));
    const cleanGoals = workspace.goals.slice(0, 20).map((g) => ({
      id: g.id.slice(0, 60),
      title: g.title.slice(0, 60),
      targetAmount: Math.max(0, Math.round(g.targetAmount || 0)),
      currentAmount: Math.max(0, Math.round(g.currentAmount || 0)),
      monthlyTarget: Math.max(0, Math.round(g.monthlyTarget || 0)),
      isEmergencyFund: Boolean(g.isEmergencyFund),
    }));
    const cleanBudgets: Record<string, number> = {};
    for (const [k, v] of Object.entries(workspace.budgets).slice(0, 16)) {
      if (Number.isFinite(v) && v >= 0) {
        cleanBudgets[k.slice(0, 40)] = Math.round(v);
      }
    }
    const cleanTxMap: Record<string, string> = {};
    for (const [k, v] of Object.entries(workspace.txWalletMap).slice(-1000)) {
      if (v) cleanTxMap[k.slice(0, 64)] = v.slice(0, 60);
    }
    const cleanBills = (workspace.bills || []).slice(0, 50).map((b) => {
      const paidMonths: Record<string, boolean> = {};
      for (const [mk, flag] of Object.entries(b.paidMonths || {}).slice(-60)) {
        if (flag === true && /^\d{4}-\d{2}$/.test(mk)) {
          paidMonths[mk] = true;
        }
      }
      const entry: Record<string, unknown> = {
        id: b.id.slice(0, 60),
        title: b.title.slice(0, 60),
        kind: b.kind === 'cicilan' ? 'cicilan' : 'tagihan',
        amount: Math.max(0, Math.round(b.amount || 0)),
        dueDay: Math.max(1, Math.min(31, Math.round(b.dueDay || 1))),
        paidMonths,
      };
      const tenor = Math.max(0, Math.round(b.totalInstallments || 0));
      const prior = Math.max(0, Math.round(b.paidBefore || 0));
      if (tenor > 0) entry.totalInstallments = Math.min(360, tenor);
      if (prior > 0) entry.paidBefore = Math.min(360, prior);
      return entry;
    });
    const cleanTransfers = (workspace.transfers || [])
      .slice(-500)
      .filter((tr) => tr.amount > 0 && tr.fromWalletId !== tr.toWalletId)
      .map((tr) => {
        const entry: Record<string, unknown> = {
          id: tr.id.slice(0, 60),
          fromWalletId: tr.fromWalletId.slice(0, 60),
          toWalletId: tr.toWalletId.slice(0, 60),
          amount: Math.max(1, Math.round(tr.amount)),
          date: /^\d{4}-\d{2}-\d{2}$/.test(tr.date)
            ? tr.date
            : new Date().toISOString().slice(0, 10),
        };
        if (tr.notes && tr.notes.trim()) {
          entry.notes = tr.notes.trim().slice(0, 100);
        }
        return entry;
      });
    await setDoc(doc(db, 'users', uid, 'cashflowMeta', 'workspace'), {
      wallets: cleanWallets,
      goals: cleanGoals,
      budgets: cleanBudgets,
      txWalletMap: cleanTxMap,
      bills: cleanBills,
      transfers: cleanTransfers,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export interface UploadedCoverRecord {
  id: string;
  url: string;
  width: number;
  height: number;
}

export async function uploadCoverImageToCloud(
  user: User,
  payload: {
    mimeType: 'image/webp' | 'image/jpeg';
    dataBase64: string;
    width: number;
    height: number;
  }
): Promise<UploadedCoverRecord> {
  if (!isAdminUser(user)) {
    throw new Error('Hanya pemilik blog yang dapat mengunggah foto sampul.');
  }
  const rand = Math.random().toString(36).slice(2, 8);
  const mediaId = `cov_${Date.now()}_${rand}`;
  const path = `media/${mediaId}`;

  try {
    await setDoc(doc(db, 'media', mediaId), {
      mimeType: payload.mimeType,
      dataBase64: payload.dataBase64,
      width: Math.max(100, Math.min(2000, Math.round(payload.width))),
      height: Math.max(100, Math.min(2000, Math.round(payload.height))),
      uploadedBy: user.uid,
      createdAt: serverTimestamp(),
    });
    return {
      id: mediaId,
      url: `/media/${mediaId}`,
      width: payload.width,
      height: payload.height,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fetchRecentCoverMedia(): Promise<UploadedCoverRecord[]> {
  const path = 'media';
  try {
    const q = query(collection(db, 'media'), orderBy('createdAt', 'desc'), limit(12));
    const snap = await getDocs(q);
    return snap.docs.map((docSnap) => {
      const d = docSnap.data();
      return {
        id: docSnap.id,
        url: `/media/${docSnap.id}`,
        width: typeof d.width === 'number' ? d.width : 1200,
        height: typeof d.height === 'number' ? d.height : 675,
      };
    });
  } catch {
    return [];
  }
}

const VALID_DOC_ID_RE = /^[a-zA-Z0-9_\-]{1,128}$/;

export async function recordArticleViewInCloud(postId: string): Promise<number | null> {
  if (!VALID_DOC_ID_RE.test(postId)) return null;
  const ref = doc(db, 'postStats', postId);
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const prev = typeof snap.data().viewsCount === 'number' ? snap.data().viewsCount : 0;
      await updateDoc(ref, {
        viewsCount: increment(1),
        updatedAt: serverTimestamp(),
      });
      return prev + 1;
    }
    await setDoc(ref, {
      postId,
      viewsCount: 1,
      updatedAt: serverTimestamp(),
    });
    return 1;
  } catch {
    return null;
  }
}

export async function fetchAllPostStats(): Promise<Record<string, number>> {
  try {
    const q = query(collection(db, 'postStats'), limit(200));
    const snap = await getDocs(q);
    const out: Record<string, number> = {};
    for (const docSnap of snap.docs) {
      const d = docSnap.data();
      if (typeof d.viewsCount === 'number' && Number.isFinite(d.viewsCount) && d.viewsCount >= 0) {
        out[docSnap.id] = Math.floor(d.viewsCount);
      }
    }
    return out;
  } catch {
    return {};
  }
}

export async function subscribeEmailNewsletter(input: {
  email: string;
  name?: string;
  topic?: NewsletterTopic;
  source: NewsletterSource;
}): Promise<{ status: 'subscribed' | 'already_subscribed'; email: string }> {
  const email = normalizeEmail(input.email);
  if (!isValidSubscriberEmail(email)) {
    throw new Error('Masukkan alamat email yang valid.');
  }
  const leadId = buildNewsletterLeadId(email);
  const cleanName = sanitizeSubscriberName(input.name);
  const topic = coerceNewsletterTopic(input.topic);
  const source: NewsletterSource =
    input.source === 'article' || input.source === 'cashflow' ? input.source : 'home';

  try {
    await setDoc(doc(db, 'newsletterLeads', leadId), {
      email,
      name: cleanName,
      topic,
      source,
      createdAt: serverTimestamp(),
    });
    return { status: 'subscribed', email };
  } catch (error) {
    const code =
      error && typeof error === 'object' && 'code' in error
        ? String((error as { code?: unknown }).code)
        : '';
    const msg = error instanceof Error ? error.message : String(error);
    if (code.includes('permission-denied') || msg.includes('Missing or insufficient permissions')) {
      // Because newsletterLeads allows create-only (update=false), a collision on the
      // deterministic email ID returns permission-denied when already subscribed.
      return { status: 'already_subscribed', email };
    }
    throw new Error('Gagal menyimpan langganan saat ini. Periksa koneksi internet lalu coba lagi.');
  }
}

export async function fetchAllNewsletterSubscribers(): Promise<NewsletterSubscriberRecord[]> {
  try {
    const [leadsSnap, legacySnap] = await Promise.all([
      getDocs(query(collection(db, 'newsletterLeads'), limit(200))),
      getDocs(query(collection(db, 'subscribers'), limit(200))),
    ]);

    const leads: NewsletterSubscriberRecord[] = leadsSnap.docs.map((docSnap) => {
      const d = docSnap.data();
      const ts = d.createdAt instanceof Timestamp ? d.createdAt.toDate() : null;
      return {
        id: docSnap.id,
        email: typeof d.email === 'string' ? d.email : '',
        name: typeof d.name === 'string' ? d.name : '',
        topic: coerceNewsletterTopic(d.topic),
        source:
          d.source === 'article' || d.source === 'cashflow' || d.source === 'home'
            ? d.source
            : 'home',
        collection: 'newsletterLeads',
        createdAtIso: ts ? ts.toISOString().slice(0, 10) : '-',
        createdAtMs: ts ? ts.getTime() : 0,
      };
    });

    const legacy: NewsletterSubscriberRecord[] = legacySnap.docs.map((docSnap) => {
      const d = docSnap.data();
      const ts = d.createdAt instanceof Timestamp ? d.createdAt.toDate() : null;
      return {
        id: docSnap.id,
        email: typeof d.email === 'string' ? d.email : '',
        name: '',
        topic: 'Semua Topik',
        source: 'google',
        collection: 'subscribers',
        createdAtIso: ts ? ts.toISOString().slice(0, 10) : '-',
        createdAtMs: ts ? ts.getTime() : 0,
      };
    });

    return mergeAndDeduplicateSubscribers(leads, legacy);
  } catch {
    return [];
  }
}

export async function deleteNewsletterSubscriber(
  record: Pick<NewsletterSubscriberRecord, 'id' | 'collection'>
): Promise<void> {
  const path = `${record.collection}/${record.id}`;
  try {
    await deleteDoc(doc(db, record.collection, record.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


