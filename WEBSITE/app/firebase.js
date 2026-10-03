let firestoreDb;

// WebChannel can be interrupted by browser shields, proxies, or antivirus
// traffic inspection. Force Firestore to use HTTP long-polling so the chat
// does not depend on a persistent WebChannel connection.
firestoreDb = initializeFirestore(app, {
    localCache: persistentLocalCache({
        tabManager: persistentMultipleTabManager(),
    }),
    experimentalForceLongPolling: true,
    experimentalLongPollingOptions: {
        timeoutSeconds: 25,
    },
});
