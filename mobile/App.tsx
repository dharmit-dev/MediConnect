import React, { useState } from "react";
import { StatusBar } from "expo-status-bar";
import LoginScreen from "./src/screens/LoginScreen";
import DashboardScreen from "./src/screens/DashboardScreen";

export default function App() {
  const [auth, setAuth] = useState<{ token: string; user: any } | null>(null);

  return (
    <>
      <StatusBar style="dark" />
      {auth ? (
        <DashboardScreen token={auth.token} user={auth.user} onLogout={() => setAuth(null)} />
      ) : (
        <LoginScreen onLogin={(token, user) => setAuth({ token, user })} />
      )}
    </>
  );
}
