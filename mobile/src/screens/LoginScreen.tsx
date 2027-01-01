import React, { useState } from "react";
import { View, Text, TextInput, TouchableOpacity, StyleSheet, Alert } from "react-native";
import { apiRequest } from "../api";

export default function LoginScreen({ onLogin }: { onLogin: (token: string, user: any) => void }) {
  const [email, setEmail] = useState("rahul@mediconnect.demo");
  const [password, setPassword] = useState("Demo@123");

  const handleLogin = async () => {
    try {
      const data = await apiRequest("/auth/login", undefined, {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      onLogin(data.access_token, data.user);
    } catch (e: any) {
      Alert.alert("Login Failed", e.message);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.title}>MediConnect</Text>
      <Text style={styles.subtitle}>One patient. One connected healthcare journey.</Text>
      <TextInput style={styles.input} value={email} onChangeText={setEmail} autoCapitalize="none" placeholder="Email" />
      <TextInput style={styles.input} value={password} onChangeText={setPassword} secureTextEntry placeholder="Password" />
      <TouchableOpacity style={styles.btn} onPress={handleLogin}>
        <Text style={styles.btnText}>Sign In</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: "center", padding: 24, backgroundColor: "#f8fafc" },
  title: { fontSize: 28, fontWeight: "700", color: "#0284c7", marginBottom: 4 },
  subtitle: { fontSize: 13, color: "#64748b", marginBottom: 24 },
  input: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#cbd5e1", borderRadius: 10, padding: 12, marginBottom: 12 },
  btn: { backgroundColor: "#0284c7", padding: 14, borderRadius: 10, alignItems: "center" },
  btnText: { color: "#fff", fontWeight: "600", fontSize: 16 },
});
