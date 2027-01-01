import React, { useEffect, useState } from "react";
import { View, Text, ScrollView, StyleSheet, TouchableOpacity } from "react-native";
import { apiRequest } from "../api";

export default function DashboardScreen({ token, user, onLogout }: { token: string; user: any; onLogout: () => void }) {
  const [timeline, setTimeline] = useState<any[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    if (user?.role === "patient") {
      apiRequest("/patients/timeline", token).then(setTimeline).catch((e) => setError(e.message));
    } else if (user?.role === "doctor") {
      apiRequest("/appointments", token)
        .then((appts) =>
          setTimeline(
            appts.map((a: any) => ({
              type: "appointment",
              date: a.appointment_date,
              title: a.patient_name,
              details: `${a.time_slot} • ${a.status}`,
            }))
          )
        )
        .catch((e) => setError(e.message));
    }
  }, [token, user?.role]);

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.greeting}>Hello, {user?.full_name}</Text>
          <Text style={styles.sub}>Patient Health Timeline</Text>
        </View>
        <TouchableOpacity onPress={onLogout}>
          <Text style={styles.logout}>Sign out</Text>
        </TouchableOpacity>
      </View>
      {error ? <Text style={{ color: "#e11d48", marginBottom: 10 }}>{error}</Text> : null}
      {!error && timeline.length === 0 ? <Text style={styles.sub}>No items to display for {user?.role} role.</Text> : null}
      {timeline.map((ev, i) => (
        <View key={i} style={styles.card}>
          <Text style={styles.badge}>{ev.type.toUpperCase()} • {ev.date}</Text>
          <Text style={styles.title}>{ev.title}</Text>
          <Text style={styles.details}>{ev.details}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#f8fafc", padding: 18, paddingTop: 52 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginBottom: 18 },
  greeting: { fontSize: 20, fontWeight: "700", color: "#0f172a" },
  sub: { fontSize: 12, color: "#64748b" },
  logout: { color: "#0284c7", fontWeight: "600" },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: "#e2e8f0" },
  badge: { fontSize: 10, fontWeight: "700", color: "#0284c7" },
  title: { fontSize: 15, fontWeight: "600", color: "#0f172a", marginTop: 4 },
  details: { fontSize: 13, color: "#475569", marginTop: 4 },
});
