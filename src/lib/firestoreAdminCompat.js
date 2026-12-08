// Client-SDK-compatible Firestore helpers backed by the Firebase Admin SDK.
// SERVER ONLY — drop-in replacement for the 'firebase/firestore' modular
// imports used by db.admin.js / backupService.js so copied client code keeps
// working while bypassing Security Rules.
import { FieldValue } from 'firebase-admin/firestore';

function wrapDocSnap(snap) {
  return {
    id: snap.id,
    exists: () => snap.exists,
    data: () => snap.data(),
    ref: snap.ref,
    createTime: snap.createTime,
    updateTime: snap.updateTime,
  };
}

function wrapQuerySnap(snap) {
  const docs = snap.docs.map(wrapDocSnap);
  return {
    empty: snap.empty,
    size: snap.size,
    docs,
    docChanges: () => snap.docChanges().map(c => ({ ...c, doc: wrapDocSnap(c.doc) })),
    forEach: (cb) => docs.forEach(cb),
  };
}

const isConstraint = (c) => c && typeof c === 'object' && c.__adminConstraint;

export function collection(db, name) {
  return db.collection(name);
}

export function doc(db, ...segments) {
  return db.doc(segments.join('/'));
}

export async function getDoc(ref) {
  return wrapDocSnap(await ref.get());
}

export async function getDocs(queryOrRef) {
  return wrapQuerySnap(await queryOrRef.get());
}

export async function setDoc(ref, data, options) {
  await ref.set(data, { merge: !!(options && options.merge) });
}

export async function addDoc(colRef, data) {
  return colRef.add(data);
}

export async function updateDoc(ref, data) {
  await ref.update(data);
}

export async function deleteDoc(ref) {
  await ref.delete();
}

export function writeBatch(db) {
  const batch = db.batch();
  return {
    set: (ref, data, options) => batch.set(ref, data, { merge: !!(options && options.merge) }),
    update: (ref, data) => batch.update(ref, data),
    delete: (ref) => batch.delete(ref),
    commit: () => batch.commit(),
  };
}

function where(field, op, value) {
  return { __adminConstraint: true, kind: 'where', field, op, value };
}

function orderBy(field, direction) {
  return { __adminConstraint: true, kind: 'orderBy', field, direction };
}

function limit(n) {
  return { __adminConstraint: true, kind: 'limit', n };
}

function query(ref, ...constraints) {
  let q = ref;
  for (const c of constraints) {
    if (!isConstraint(c)) continue;
    if (c.kind === 'where') q = q.where(c.field, c.op, c.value);
    else if (c.kind === 'orderBy') q = q.orderBy(c.field, c.direction || 'asc');
    else if (c.kind === 'limit') q = q.limit(c.n);
  }
  return q;
}

function increment(n) {
  return FieldValue.increment(n);
}

export {
  where, orderBy, limit, query, increment,
};
