import { initializeApp as i } from "https://www.gstatic.com/firebasejs/11.0.0/firebase-app.js";
import {
  getAuth as g,
  signOut as s,
  signInWithPopup as j,
  GoogleAuthProvider as G,
  onAuthStateChanged as A,
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-auth.js";
import {
  initializeFirestore as a,
  persistentLocalCache as p,
  persistentMultipleTabManager as c,
  getFirestore as b,
  getDoc as d,
  doc as e,
  updateDoc as u,
  serverTimestamp as f,
  setDoc as h,
  writeBatch as w,
  query as q,
  collection as k,
  where as l,
  getDocs as m,
  arrayRemove as n,
  Timestamp as T,
  addDoc as o,
  onSnapshot as r,
  deleteDoc as t,
  increment as v,
  arrayUnion as x,
  deleteField as y,
  limit as z,
} from "https://www.gstatic.com/firebasejs/11.0.0/firebase-firestore.js";

export {
  i, g, s, j, G, A,
  a, p, c, b, d, e, u, f, h, w, q, k, l, m, n, T, o, r, t, v, x, y, z
};
