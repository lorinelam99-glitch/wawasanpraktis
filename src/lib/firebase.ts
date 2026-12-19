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
  ToolAccessRecord,
  ToolSettings,
} from '../types/blog';
import { formatDateId, validatePostInput } from '../utils/blogLogic';
import {
  DEFAULT_TOOL_SETTINGS,
  isValidPaymentUrl,
  validateCashflowInput,
} from '../utils/cashflowLogic';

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
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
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
  const authorName = (user.displayName || 'Penulis').slice(0, 100);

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
    return {
      priceLabel:
        typeof d.priceLabel === 'string' && d.priceLabel.trim()
          ? d.priceLabel
          : DEFAULT_TOOL_SETTINGS.priceLabel,
      priceAmount:
        typeof d.priceAmount === 'number'
          ? d.priceAmount
          : DEFAULT_TOOL_SETTINGS.priceAmount,
      billingLabel:
        typeof d.billingLabel === 'string' && d.billingLabel.trim()
          ? d.billingLabel
          : DEFAULT_TOOL_SETTINGS.billingLabel,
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
  const payload: ToolSettings = {
    priceLabel: settings.priceLabel.trim().slice(0, 40) || 'Rp29.000',
    priceAmount: Math.max(0, Math.min(100_000_000, Math.round(settings.priceAmount || 0))),
    billingLabel:
      settings.billingLabel.trim().slice(0, 80) || 'Sekali bayar · Akses selamanya',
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
    return snap.exists() && snap.data().active === true;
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
      return {
        userId: d.id,
        email: typeof data.email === 'string' ? data.email : '',
        active: Boolean(data.active),
        planLabel: typeof data.planLabel === 'string' ? data.planLabel : 'Akses Penuh',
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
  planLabel = 'Akses Penuh'
): Promise<void> {
  const path = `toolAccess/${targetUserId}`;
  try {
    await setDoc(doc(db, 'toolAccess', targetUserId), {
      userId: targetUserId,
      email: email.trim().slice(0, 180),
      active,
      planLabel: planLabel.trim().slice(0, 60) || 'Akses Penuh',
      updatedAt: serverTimestamp(),
    });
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
  planLabel: string
): Promise<void> {
  const reqRef = doc(db, 'accessRequests', reqItem.userId);
  const accessRef = doc(db, 'toolAccess', reqItem.userId);
  const batch = writeBatch(db);
  batch.update(reqRef, {
    status: approve ? 'approved' : 'rejected',
    updatedAt: serverTimestamp(),
  });
  batch.set(accessRef, {
    userId: reqItem.userId,
    email: reqItem.email.slice(0, 180),
    active: approve,
    planLabel: planLabel.trim().slice(0, 60) || 'Akses Penuh',
    updatedAt: serverTimestamp(),
  });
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
