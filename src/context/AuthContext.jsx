import React, { createContext, useContext, useEffect, useState } from 'react';
import { auth } from '../firebase/firebase';
import { 
  onAuthStateChanged, 
  signInWithEmailAndPassword, 
  createUserWithEmailAndPassword, 
  signOut,
  GoogleAuthProvider,
  signInWithPopup
} from 'firebase/auth';

const AuthContext = createContext();

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  
  // Initialize 18+ mode setting from localStorage (defaults to false/locked
  // until the user verifies their PIN — a security gate that starts open
  // defeats the purpose of the gate).
  const [is18Plus, setIs18Plus] = useState(() => {
    const saved = localStorage.getItem('flixo_is18Plus');
    return saved !== null ? JSON.parse(saved) : false;
  });

  const toggle18Plus = (value) => {
    setIs18Plus(value);
    localStorage.setItem('flixo_is18Plus', JSON.stringify(value));
  };

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const login = (email, password) => signInWithEmailAndPassword(auth, email, password);
  const signup = (email, password) => createUserWithEmailAndPassword(auth, email, password);
  const loginWithGoogle = () => {
    const provider = new GoogleAuthProvider();
    return signInWithPopup(auth, provider);
  };
  const logout = () => signOut(auth);

  return (
    <AuthContext.Provider value={{ user, login, signup, loginWithGoogle, logout, loading, is18Plus, toggle18Plus }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);