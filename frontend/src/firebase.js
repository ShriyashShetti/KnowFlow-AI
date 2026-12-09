import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyA3eYDY1grN1J72iaiicjgxTxtZqxBtRzc",
  authDomain: "knowflow-ai-e269f.firebaseapp.com",
  projectId: "knowflow-ai-e269f",
  storageBucket: "knowflow-ai-e269f.firebasestorage.app",
  messagingSenderId: "174564504798",
  appId: "1:174564504798:web:e887a0aaa1263863bffe4f"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
