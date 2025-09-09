// src/contexts/AuthContext.tsx
import React, { createContext, useContext, useState } from 'react';
import { auth, db } from '../firebaseConfig';

// Extend the Window interface to include confirmationResult
declare global {
  interface Window {
    confirmationResult?: import('firebase/auth').ConfirmationResult;
    recaptchaVerifier?: import('firebase/auth').RecaptchaVerifier;
  }
}

import {
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  signInWithPhoneNumber,
  RecaptchaVerifier,
  ConfirmationResult,
} from 'firebase/auth';
import { doc, setDoc } from 'firebase/firestore';


interface AuthContextType {
  login: (email: string, password: string) => Promise<boolean>;
  signup: (data: any) => Promise<boolean>;
  sendOTP: (phone: string) => Promise<boolean>;
  verifyOTP: () => Promise<boolean>;
  pendingVerification: boolean;
  logout: () => Promise<void>;
  isAuthenticated: boolean; // Added missing property
}

const AuthContext = createContext<AuthContextType>({
  login: async () => false,
  signup: async () => false,
  sendOTP: async () => false,
  verifyOTP: async () => false,
  pendingVerification: false,
  logout: async () => { },
  isAuthenticated: false, // Added missing property
});

export const useAuth = () => useContext(AuthContext);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [pendingVerification, setPendingVerification] = useState(false);
  const [tempData, setTempData] = useState<any>(null);
  const [confirmationResult, setConfirmationResult] = useState<ConfirmationResult | null>(null);
  const [isAuthenticated, setIsAuthenticated] = useState(false); // Added state for authentication

  const signup = async (data: any) => {
    try {
      await createUserWithEmailAndPassword(auth, data.email, data.password);
      setTempData(data);
      setPendingVerification(true);
      return true;
    } catch (err) {
      console.error("Signup Error:", err);
      return false;
    }
  };
  const sendOTP = async (rawPhone: string) => {
    const phone = rawPhone.startsWith('+') ? rawPhone : '+91' + rawPhone;
    try {
      if (!window.recaptchaVerifier) {
        window.recaptchaVerifier = new RecaptchaVerifier(
          auth, // ✅ auth goes first
          'recaptcha-container',
          {
            size: 'invisible',
            callback: (response: any) => {
              console.log('reCAPTCHA solved', response);
            },
          }
        );

        await window.recaptchaVerifier.render();
      }

      const appVerifier = window.recaptchaVerifier;

      const confirmation = await signInWithPhoneNumber(auth, phone, appVerifier);
      setConfirmationResult(confirmation);
      window.confirmationResult = confirmation;
      console.log("OTP sent to:", phone);
      return true;
    } catch (error) {
      console.error('OTP Error:', error);
      return false;
    }
  };



  const verifyOTP = async () => {
    try {
      setPendingVerification(false);
      setIsAuthenticated(true); // Set authentication state
      return true;
    } catch (err) {
      console.error("OTP Verification Error:", err);
      return false;
    }
  };

  const login = async (email: string, password: string) => {
    try {
      await signInWithEmailAndPassword(auth, email, password);
      setIsAuthenticated(true); // Set authentication state
      return true;
    } catch (err) {
      console.error("Login Error:", err);
      return false;
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
      setIsAuthenticated(false); // Reset authentication state
    } catch (err) {
      console.error("Logout Error:", err);
    }
  };

  return (
    <AuthContext.Provider value={{
      login,
      signup,
      sendOTP,
      verifyOTP,
      pendingVerification,
      logout,
      isAuthenticated
    }}>
      {children}
    </AuthContext.Provider>
  );
};