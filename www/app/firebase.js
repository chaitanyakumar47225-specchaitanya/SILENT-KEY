import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore, initializeFirestore, persistentLocalCache, persistentMultipleTabManager, } from "firebase/firestore";
// Public Firebase web config. Vite env is preferred, but safe fallbacks keep
// drag-and-drop production builds from shipping with undefined Firebase config.
const firebaseConfig = {
    apiKey: "AIzaSyByijKpkMMvxpkHpBiWkNioGFUnUP3JknA",
    authDomain: "silent-key-a92a9.firebaseapp.com",
    projectId: "silent-key-a92a9",
    appId: "1:999225919458:web:adbbb10b6120f989a91bbb",
    messagingSenderId: "999225919458",
};
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
initializeFirestore(app, {
    localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
    }),
});
export const db = getFirestore(app);
export default app;
