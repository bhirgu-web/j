import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from "react-native";

type Tab = "home" | "services" | "bookings" | "account";
type Workspace = "customer" | "pandit";

const services = [
  { key: "jyotish", title: "ज्योतिष परामर्श", subtitle: "Verified ज्योतिष विशेषज्ञ से सलाह", icon: "✦", phase: "Phase 1" },
  { key: "kundli", title: "कुंडली सेवा", subtitle: "विशेषज्ञ द्वारा मैनुअल कुंडली विश्लेषण", icon: "☼", phase: "Phase 1" },
  { key: "muhurat", title: "शुभ मुहूर्त", subtitle: "महत्वपूर्ण कार्यों के लिए परामर्श", icon: "◷", phase: "Phase 1" },
  { key: "puja", title: "पूजा एवं पाठ", subtitle: "उपलब्ध सत्यापित पंडितों के साथ बुकिंग", icon: "ॐ", phase: "Phase 1" },
  { key: "panchang", title: "पंचांग", subtitle: "दैनिक तिथि और पर्व जानकारी", icon: "☾", phase: "Planned" },
  { key: "store", title: "धार्मिक सामग्री", subtitle: "पूजा सामग्री और आध्यात्मिक उत्पाद", icon: "❀", phase: "Planned" },
];

export default function App() {
  const [tab, setTab] = useState<Tab>("home");
  const [workspace, setWorkspace] = useState<Workspace>("customer");
  const [selectedService, setSelectedService] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [apiStatus, setApiStatus] = useState<"unknown" | "online" | "offline">("unknown");

  const heading = useMemo(() => ({
    home: "आपका आध्यात्मिक साथी",
    services: "सभी सेवाएँ",
    bookings: "मेरी बुकिंग",
    account: "मेरा अकाउंट",
  })[tab], [tab]);

  async function checkApi() {
    setChecking(true);
    try {
      const base = process.env.EXPO_PUBLIC_API_BASE_URL ?? "http://localhost:4000/api/v1";
      const response = await fetch(`${base}/health/live`);
      setApiStatus(response.ok ? "online" : "offline");
    } catch {
      setApiStatus("offline");
    } finally {
      setChecking(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <View style={styles.brandMark}><Text style={styles.om}>ॐ</Text></View>
        <View style={styles.brandCopy}>
          <Text style={styles.brand}>कर्म फल ज्योतिष</Text>
          <Text style={styles.tagline}>सनातन परंपरा · विश्वसनीय मार्गदर्शन</Text>
        </View>
        <View style={styles.language}><Text style={styles.languageText}>हिंदी</Text></View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.eyebrow}>KARMA PHAL JYOTISH</Text>
        <Text style={styles.pageTitle}>{heading}</Text>

        {tab === "home" && (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroOverline}>धर्म • ज्योतिष • संस्कार</Text>
              <Text style={styles.heroTitle}>जीवन के शुभ पथ पर,{ "\n" }सही मार्गदर्शन के साथ</Text>
              <Text style={styles.heroText}>ज्योतिष परामर्श, कुंडली, पूजा और सनातन सेवाएँ — एक ही स्थान पर।</Text>
              <Pressable style={styles.primaryButton} onPress={() => setTab("services")}>
                <Text style={styles.primaryButtonText}>सेवाएँ देखें　→</Text>
              </Pressable>
            </View>
            <View style={styles.sectionHeading}>
              <Text style={styles.sectionTitle}>लोकप्रिय सेवाएँ</Text>
              <Pressable onPress={() => setTab("services")}><Text style={styles.link}>सभी देखें</Text></Pressable>
            </View>
            <View style={styles.serviceGrid}>
              {services.slice(0, 4).map((service) => (
                <ServiceCard key={service.key} service={service} onPress={() => setSelectedService(service.key)} />
              ))}
            </View>
            <View style={styles.note}>
              <Text style={styles.noteTitle}>विश्वास और पारदर्शिता</Text>
              <Text style={styles.noteText}>सेवाएँ केवल सत्यापित विशेषज्ञों और उपलब्ध सेवा क्षेत्रों के अनुसार दिखाई जाएँगी।</Text>
            </View>
          </>
        )}

        {tab === "services" && (
          <View style={styles.serviceList}>
            <Text style={styles.helper}>Phase 1 की सेवाएँ पहले शुरू होंगी। अन्य सुविधाएँ उनके तैयार होने पर इसी ऐप में सक्रिय होंगी।</Text>
            {services.map((service) => <ServiceCard key={service.key} service={service} onPress={() => setSelectedService(service.key)} horizontal />)}
          </View>
        )}

        {tab === "bookings" && (
          <EmptyState title="बुकिंग यहाँ दिखाई देंगी" text="लॉगिन और Booking API तैयार होने के बाद आपकी सभी वेबसाइट और ऐप बुकिंग एक ही जगह दिखेंगी।" />
        )}

        {tab === "account" && (
          <View style={styles.accountPanel}>
            <Text style={styles.accountTitle}>एक ऐप, अलग-अलग सुरक्षित कार्यक्षेत्र</Text>
            <Text style={styles.helper}>Customer और सत्यापित Pandit एक ही ऐप इस्तेमाल करेंगे। वास्तविक अधिकार सर्वर पर लॉगिन और भूमिका के आधार पर तय होंगे।</Text>
            <View style={styles.workspaceChoices}>
              <Pressable onPress={() => setWorkspace("customer")} style={[styles.workspaceChoice, workspace === "customer" && styles.workspaceChoiceActive]}>
                <Text style={styles.workspaceTitle}>ग्राहक</Text>
                <Text style={styles.workspaceDescription}>सेवाएँ, बुकिंग, भुगतान और प्रोफ़ाइल</Text>
              </Pressable>
              <Pressable onPress={() => setWorkspace("pandit")} style={[styles.workspaceChoice, workspace === "pandit" && styles.workspaceChoiceActive]}>
                <Text style={styles.workspaceTitle}>पंडित</Text>
                <Text style={styles.workspaceDescription}>प्रोफ़ाइल, उपलब्धता और सेवा-बुकिंग</Text>
              </Pressable>
            </View>
            {workspace === "customer" ? (
              <Text style={styles.apiStatus}>ग्राहक कार्यक्षेत्र: वेबसाइट और ऐप के लिए एक साझा अकाउंट और बुकिंग इतिहास रहेगा।</Text>
            ) : (
              <Text style={styles.apiStatus}>पंडित कार्यक्षेत्र: केवल Admin द्वारा सत्यापित और सक्रिय पंडित को अनुमति मिलेगी। Pandit लॉगिन/API जुड़ने तक यह पूर्वावलोकन है; अभी कोई लॉगिन या बुकिंग कार्रवाई सक्रिय नहीं है।</Text>
            )}
            <View style={styles.adminNotice}>
              <Text style={styles.adminNoticeTitle}>Admin Dashboard</Text>
              <Text style={styles.adminNoticeText}>सुरक्षा और पूर्ण प्रबंधन के लिए Admin Panel फिलहाल वेबसाइट पर उपलब्ध रहेगा। मोबाइल ऐप में Admin access बाद के चरण में जोड़ा जा सकता है।</Text>
            </View>
            <Pressable style={styles.outlineButton} onPress={() => void checkApi()}>
              {checking ? <ActivityIndicator color="#d8b879" /> : <Text style={styles.outlineButtonText}>Backend कनेक्शन जाँचें</Text>}
            </Pressable>
            <Text style={styles.apiStatus}>API स्थिति: {apiStatus === "online" ? "Online" : apiStatus === "offline" ? "अभी कनेक्ट नहीं है" : "अभी जाँची नहीं गई"}</Text>
          </View>
        )}

        {selectedService && (
          <View style={styles.selection}>
            <Text style={styles.selectionTitle}>सेवा चुनी गई</Text>
            <Text style={styles.helper}>यह सेवा स्क्रीन API, विशेषज्ञ उपलब्धता और वास्तविक बुकिंग प्रवाह जुड़ने के बाद सक्रिय होगी।</Text>
            <Pressable onPress={() => setSelectedService(null)}><Text style={styles.link}>बंद करें</Text></Pressable>
          </View>
        )}
        <Text style={styles.footer}>कर्म फल ज्योतिष · आपका विश्वास, हमारी जिम्मेदारी</Text>
      </ScrollView>

      <View style={styles.tabBar}>
        <TabButton label="होम" symbol="⌂" active={tab === "home"} onPress={() => { setTab("home"); setSelectedService(null); }} />
        <TabButton label="सेवाएँ" symbol="✧" active={tab === "services"} onPress={() => { setTab("services"); setSelectedService(null); }} />
        <TabButton label="बुकिंग" symbol="▤" active={tab === "bookings"} onPress={() => { setTab("bookings"); setSelectedService(null); }} />
        <TabButton label="अकाउंट" symbol="♙" active={tab === "account"} onPress={() => { setTab("account"); setSelectedService(null); }} />
      </View>
    </SafeAreaView>
  );
}

function ServiceCard({ service, onPress, horizontal = false }: { service: (typeof services)[number]; onPress: () => void; horizontal?: boolean }) {
  return (
    <Pressable onPress={onPress} style={[styles.serviceCard, horizontal && styles.serviceCardHorizontal]}>
      <View style={styles.serviceIcon}><Text style={styles.serviceSymbol}>{service.icon}</Text></View>
      <View style={styles.serviceCopy}>
        <Text style={styles.serviceTitle}>{service.title}</Text>
        <Text style={styles.serviceSubtitle}>{service.subtitle}</Text>
        <Text style={styles.phase}>{service.phase}</Text>
      </View>
      <Text style={styles.cardArrow}>›</Text>
    </Pressable>
  );
}

function TabButton({ label, symbol, active, onPress }: { label: string; symbol: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.tabItem}>
      <Text style={[styles.tabSymbol, active && styles.tabActive]}>{symbol}</Text>
      <Text style={[styles.tabLabel, active && styles.tabActive]}>{label}</Text>
    </Pressable>
  );
}

function EmptyState({ title, text }: { title: string; text: string }) {
  return <View style={styles.empty}><Text style={styles.emptySymbol}>ॐ</Text><Text style={styles.accountTitle}>{title}</Text><Text style={styles.helper}>{text}</Text></View>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: "#f7f4ef" },
  header: { minHeight: 76, backgroundColor: "#241b2d", flexDirection: "row", alignItems: "center", paddingHorizontal: 18, gap: 11 },
  brandMark: { width: 43, height: 43, borderRadius: 22, borderWidth: 1, borderColor: "#c9a96e", alignItems: "center", justifyContent: "center" },
  om: { color: "#e2c58e", fontSize: 25 },
  brandCopy: { flex: 1 },
  brand: { color: "#fff9ef", fontSize: 17, fontWeight: "800" },
  tagline: { color: "#cdbfce", fontSize: 9, marginTop: 3 },
  language: { borderColor: "#74677a", borderWidth: 1, borderRadius: 14, paddingHorizontal: 10, paddingVertical: 6 },
  languageText: { color: "#f6e8ce", fontSize: 10 },
  content: { padding: 18, paddingBottom: 30 },
  eyebrow: { color: "#9a7545", fontSize: 9, letterSpacing: 2, fontWeight: "800", marginTop: 8 },
  pageTitle: { color: "#2b2133", fontSize: 25, fontWeight: "800", marginTop: 6, marginBottom: 17 },
  hero: { backgroundColor: "#30243a", borderRadius: 18, padding: 20, overflow: "hidden" },
  heroOverline: { color: "#e0c48e", fontSize: 10, letterSpacing: 1 },
  heroTitle: { color: "#fff8eb", fontSize: 25, fontWeight: "800", lineHeight: 34, marginTop: 14 },
  heroText: { color: "#e0d6e1", fontSize: 12, lineHeight: 19, marginTop: 10 },
  primaryButton: { alignSelf: "flex-start", backgroundColor: "#d7b77d", borderRadius: 8, paddingHorizontal: 16, paddingVertical: 11, marginTop: 18 },
  primaryButtonText: { color: "#30243a", fontWeight: "800", fontSize: 12 },
  sectionHeading: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: 24, marginBottom: 12 },
  sectionTitle: { color: "#30243a", fontSize: 16, fontWeight: "800" },
  link: { color: "#936d3e", fontWeight: "800", fontSize: 11 },
  serviceGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  serviceCard: { width: "48%", minHeight: 142, backgroundColor: "#fff", borderColor: "#eee7dc", borderWidth: 1, borderRadius: 13, padding: 12, gap: 8 },
  serviceCardHorizontal: { width: "100%", minHeight: 84, flexDirection: "row", alignItems: "center", padding: 12 },
  serviceIcon: { width: 34, height: 34, borderRadius: 18, backgroundColor: "#f4ead7", alignItems: "center", justifyContent: "center" },
  serviceSymbol: { color: "#8b6132", fontSize: 19 },
  serviceCopy: { flex: 1 },
  serviceTitle: { color: "#33283a", fontSize: 12, fontWeight: "800" },
  serviceSubtitle: { color: "#827986", fontSize: 10, lineHeight: 15, marginTop: 4 },
  phase: { color: "#977446", fontSize: 9, marginTop: 7, fontWeight: "700" },
  cardArrow: { color: "#9a784f", fontSize: 24, position: "absolute", right: 12, top: 8 },
  note: { backgroundColor: "#eee8dc", borderRadius: 12, padding: 15, marginTop: 18 },
  noteTitle: { color: "#48364a", fontSize: 12, fontWeight: "800" },
  noteText: { color: "#756b75", fontSize: 10, lineHeight: 16, marginTop: 5 },
  serviceList: { gap: 10 },
  helper: { color: "#766e79", fontSize: 12, lineHeight: 19, marginBottom: 7 },
  accountPanel: { backgroundColor: "#30243a", borderRadius: 15, padding: 18 },
  accountTitle: { color: "#fff8eb", fontSize: 16, fontWeight: "800", lineHeight: 24, marginBottom: 8 },
  workspaceChoices: { flexDirection: "row", gap: 9, marginTop: 14 },
  workspaceChoice: { flex: 1, backgroundColor: "#403449", borderColor: "#66566d", borderWidth: 1, borderRadius: 10, padding: 11 },
  workspaceChoiceActive: { borderColor: "#d8b879", backgroundColor: "#514158" },
  workspaceTitle: { color: "#f7e9d1", fontSize: 12, fontWeight: "800" },
  workspaceDescription: { color: "#d7c8d9", fontSize: 9, lineHeight: 14, marginTop: 5 },
  adminNotice: { backgroundColor: "#403449", borderRadius: 10, padding: 12, marginTop: 14 },
  adminNoticeTitle: { color: "#f2d8a5", fontSize: 11, fontWeight: "800" },
  adminNoticeText: { color: "#d7c8d9", fontSize: 10, lineHeight: 16, marginTop: 4 },
  outlineButton: { borderColor: "#d8b879", borderWidth: 1, borderRadius: 8, padding: 12, alignItems: "center", marginTop: 16 },
  outlineButtonText: { color: "#f1d7a6", fontWeight: "800", fontSize: 11 },
  apiStatus: { color: "#d7c8d9", fontSize: 10, marginTop: 10 },
  empty: { backgroundColor: "#30243a", borderRadius: 15, padding: 20, alignItems: "center" },
  emptySymbol: { color: "#e2c58e", fontSize: 32, marginBottom: 12 },
  selection: { marginTop: 15, backgroundColor: "#fff", padding: 14, borderRadius: 12, borderWidth: 1, borderColor: "#e9dfcf" },
  selectionTitle: { color: "#30243a", fontWeight: "800", fontSize: 13, marginBottom: 5 },
  footer: { color: "#99909a", fontSize: 9, textAlign: "center", marginTop: 25 },
  tabBar: { minHeight: 66, backgroundColor: "#fff", borderTopColor: "#e9e3eb", borderTopWidth: 1, flexDirection: "row", justifyContent: "space-around", alignItems: "center", paddingBottom: 4 },
  tabItem: { alignItems: "center", justifyContent: "center", minWidth: 62, gap: 3 },
  tabSymbol: { color: "#948a98", fontSize: 20 },
  tabLabel: { color: "#948a98", fontSize: 9, fontWeight: "600" },
  tabActive: { color: "#815d35", fontWeight: "900" },
});
