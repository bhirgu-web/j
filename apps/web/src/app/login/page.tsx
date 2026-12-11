"use client";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function CustomerLoginPage() {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [resendSeconds, setResendSeconds] = useState(0);
  const [otpExpiresSeconds, setOtpExpiresSeconds] = useState(0);
  const [step, setStep] = useState<"phone" | "otp">("phone");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [devOtp, setDevOtp] = useState("");
  useEffect(() => {
    const timer = window.setInterval(() => {
      setResendSeconds(value => Math.max(0, value - 1));
      setOtpExpiresSeconds(value => Math.max(0, value - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("logout") === "server-pending") {
      setError("इस डिवाइस से लॉगआउट किया गया है, लेकिन सर्वर सेशन रद्द होने की पुष्टि नहीं हो सकी। कृपया सहायता से संपर्क करें।");
    }
  }, []);

  async function sendOtp(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setMessage(""); setDevOtp("");
    try {
      const response = await fetch("/api/customer/auth/send-otp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phoneNumber: phone }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "OTP भेजा नहीं जा सका।");
      setOtp(""); setStep("otp");
      setResendSeconds(Number(data.resendAfterSeconds) || 60);
      setOtpExpiresSeconds(Number(data.expiresInSeconds) || 300);
      setDevOtp(typeof data.devOtp === "string" ? data.devOtp : "");
      setMessage(typeof data.devOtp === "string" ? "Staging development OTP नीचे दिया गया है।" : "यदि इस नंबर पर SMS सेवा उपलब्ध है, तो OTP भेज दिया गया है।");
    } catch (e) { setError(e instanceof Error ? e.message : "कृपया पुनः प्रयास करें।"); }
    finally { setBusy(false); }
  }

  async function verifyOtp(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const response = await fetch("/api/customer/auth/verify-otp", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ phoneNumber: phone, otp }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.message || "OTP सत्यापन नहीं हुआ।");
      router.replace("/account"); router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "OTP सत्यापन नहीं हुआ।"); }
    finally { setBusy(false); }
  }

  return (
    <main className="customer-auth-page">
      <section className="customer-auth-card">
        <a href="/" className="customer-auth-brand"><span>ॐ</span><strong>कर्म फल ज्योतिष</strong></a>
        <p className="customer-auth-eyebrow">सुरक्षित ग्राहक लॉगिन</p>
        <h1>{step === "phone" ? "मोबाइल नंबर से जुड़ें" : "OTP सत्यापित करें"}</h1>
        <p className="customer-auth-copy">आपके खाते की सुरक्षा के लिए मोबाइल नंबर पर एक बार उपयोग होने वाला OTP भेजा जाएगा।</p>
        {step === "phone" ? (
          <form onSubmit={sendOtp} className="customer-auth-form">
            <label htmlFor="customer-phone">मोबाइल नंबर</label>
            <div className="customer-phone-input"><span>+91</span><input id="customer-phone" autoComplete="tel-national" inputMode="numeric" maxLength={10} placeholder="10 अंकों का मोबाइल नंबर" value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, "").slice(0,10))} required /></div>
            <button disabled={busy || phone.length !== 10}>{busy ? "OTP भेज रहे हैं…" : "OTP भेजें"}</button>
          </form>
        ) : (
          <form onSubmit={verifyOtp} className="customer-auth-form">
            <div className="customer-phone-summary">+91 {phone} <button type="button" onClick={() => { setStep("phone"); setOtp(""); setDevOtp(""); setError(""); }}>बदलें</button></div>
            <label htmlFor="customer-otp">6 अंकों का OTP</label>
            <input id="customer-otp" className="customer-otp-input" autoComplete="one-time-code" inputMode="numeric" maxLength={6} placeholder="••••••" value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, "").slice(0,6))} required />
            <button disabled={busy || otp.length !== 6}>{busy ? "सत्यापन हो रहा है…" : "लॉगिन करें"}</button>
            {otpExpiresSeconds > 0 ? <p className="customer-auth-copy">OTP की वैधता: {Math.floor(otpExpiresSeconds / 60)}:{String(otpExpiresSeconds % 60).padStart(2, "0")}</p> : <p className="customer-auth-error" role="status">OTP की समय-सीमा समाप्त हो गई है। नया OTP मँगाएँ।</p>}
            <button type="button" className="customer-link-button" disabled={busy || resendSeconds > 0} onClick={sendOtp}>{resendSeconds > 0 ? `नया OTP ${resendSeconds} सेकंड बाद भेजें` : "नया OTP भेजें"}</button>
          </form>
        )}
        {message && <p className="customer-auth-success" role="status">{message}</p>}
        {devOtp && <p className="customer-auth-success" role="status">Staging Dev OTP: <strong>{devOtp}</strong></p>}
        {error && <p className="customer-auth-error" role="alert">{error}</p>}
        <p className="customer-auth-footnote">लॉगिन जारी रखकर आप हमारी सेवा शर्तों और गोपनीयता नीति से सहमत होते हैं। OTP किसी के साथ साझा न करें।</p>
        <a href="/" className="customer-back-link">← मुख्य वेबसाइट पर वापस जाएँ</a>
      </section>
    </main>
  );
}
