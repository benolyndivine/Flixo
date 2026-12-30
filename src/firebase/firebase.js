import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider} from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
  apiKey: "AIzaSyA5xv6e0yu-9ANGhwnZYtum9lCCvdXIo2Q",
  authDomain: "flixo-7c1e3.firebaseapp.com",
  projectId: "flixo-7c1e3",
  storageBucket: "flixo-7c1e3.firebasestorage.app",
  messagingSenderId: "745738091444",
  appId: "1:745738091444:web:1e2b750b1b5eac708810e1",
  measurementId: "G-ZD9W8FCSNN"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
export const provider = new GoogleAuthProvider();