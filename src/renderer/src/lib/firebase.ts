import { initializeApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'
import { getFirestore } from 'firebase/firestore'

const firebaseConfig = {
  apiKey: "AIzaSyBa9fKUm_kauN_lltUxVLQJsLCTWFj8IjU",
  authDomain: "mars-sync-48b86.firebaseapp.com",
  projectId: "mars-sync-48b86",
  storageBucket: "mars-sync-48b86.firebasestorage.app",
  messagingSenderId: "253764544500",
  appId: "1:253764544500:web:9fac3905973e10e41e3ba1"
};


const app = initializeApp(firebaseConfig)

export const auth = getAuth(app)
export const db = getFirestore(app)
