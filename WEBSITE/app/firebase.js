import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from "firebase/firestore";

// Public Firebase web config.
const firebaseConfig = {
    apiKey: "AIzaSyByijKpkMMvxpkHpBiWkNioGFUnUP3JknA",
    authDomain: "silent-key-a92a9.firebaseapp.com",
    projectId: "silent-key-a92a9",
    appId: "1:999225919458:web:adbbb10b6120f989a91bbb",
    messagingSenderId: "999225919458",
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

let firestoreDb;
try {
    firestoreDb = initializeFirestore(app, {
        localCache: persistentLocalCache({
            tabManager: persistentMultipleTabManager(),
        }),
        experimentalAutoDetectLongPolling: true,
    });
} catch (e) {
    // If already initialized (e.g. during Fast Refresh / HMR), fallback to existing instance
    firestoreDb = getFirestore(app);
}

export const db = firestoreDb;
export default app;
