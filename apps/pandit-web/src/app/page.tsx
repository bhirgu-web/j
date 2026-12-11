"use client";
import {useEffect,useState} from "react";
type Me={username:string;display_name:string;roles:string[];must_change_password?:boolean};
type Application={verification_status?:string;rejection_reason?:string|null;public_name?:string};
const statusCopy:Record<string,{title:string;detail:string;next:string}>={
 applied:{title:"आवेदन जमा हुआ",detail:"आपका आवेदन प्राप्त हो गया है। Admin दस्तावेज़ और विवरण की समीक्षा करेगा।",next:"अगला चरण: Admin द्वारा समीक्षा।"},
 under_review:{title:"समीक्षा जारी है",detail:"आपके आवेदन की Admin टीम जाँच कर रही है।",next:"समीक्षा पूरी होने पर स्थिति यहाँ अपडेट होगी।"},
 verified:{title:"दस्तावेज़ सत्यापित",detail:"आपके दस्तावेज़ सत्यापित हैं। सेवा शुरू करने से पहले Admin activation बाकी है।",next:"अगला चरण: Admin द्वारा प्रोफ़ाइल सक्रिय करना।"},
 active:{title:"प्रोफ़ाइल सक्रिय",detail:"आपकी Pandit प्रोफ़ाइल सक्रिय है। आप अपनी साप्ताहिक उपलब्धता प्रकाशित कर सकते हैं।",next:"अब उपलब्धता सेट करें।"},
 suspended:{title:"प्रोफ़ाइल अस्थायी रूप से निलंबित",detail:"आपकी प्रोफ़ाइल फिलहाल सार्वजनिक नहीं है और उपलब्धता स्लॉट निष्क्रिय हैं।",next:"कृपया Admin/support से संपर्क करें।"},
 rejected:{title:"आवेदन में सुधार आवश्यक",detail:"Admin ने आवेदन पर सुधार माँगा है।",next:"कारण पढ़ें, आवेदन में सुधार करें और दोबारा जमा करें।"}
};
export default function Home(){
 const[me,setMe]=useState<Me|null>(null),[application,setApplication]=useState<Application|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 useEffect(()=>{
  let live=true;
  async function load(){
   try{
    const auth=await fetch("/api/pandit/auth/me",{cache:"no-store"});
    const identity=await auth.json();
    if(!auth.ok)throw new Error("Sign in required");
    if(identity.must_change_password){window.location.href="/change-password";return;}
    if(!live)return;
    setMe(identity);
    const response=await fetch("/api/pandit/application",{cache:"no-store"});
    if(response.status===401){window.location.href="/login";return;}
    if(response.ok){const data=await response.json();if(live)setApplication(data);}
    else if(response.status!==404)throw new Error("आवेदन स्थिति लोड नहीं हो सकी।");
   }catch(e){if(live){setError(e instanceof Error?e.message:"कनेक्शन समस्या");}}
   finally{if(live)setLoading(false);}
  }
  void load();return()=>{live=false;};
 },[]);
 async function logout(){await fetch("/api/pandit/auth/logout",{method:"POST"});window.location.href="/login";}
 const status=application?.verification_status??"not_submitted",copy=statusCopy[status];
 const active=status==="active";
 return <><header className="bar"><span className="om">ॐ</span><div><div className="brand">कर्म फल ज्योतिष</div><div className="sub">PANDIT PORTAL</div></div><span style={{marginLeft:"auto"}}>{me?.display_name??""}</span><a className="button" href="/application">आवेदन / प्रोफ़ाइल</a><a className="button" href="/research/ephemeris">Ephemeris Research</a><button className="button" onClick={logout}>Logout</button></header><main className="wrap"><span className="eyebrow">VERIFIED PARTNER WORKSPACE</span><h1 className="title">पंडित सेवा केंद्र</h1><section className="hero"><h2>आपकी सेवा, हमारी साझा जिम्मेदारी</h2><p>यह Pandit portal केवल पंडित भागीदारों के लिए है। ग्राहक और प्रशासनिक कार्यक्षेत्र यहाँ उपलब्ध नहीं हैं।</p></section>
 {error&&<p className="notice" role="alert">{error}</p>}
 <section className="card" aria-live="polite" style={{marginTop:18}}><h2>आपकी सत्यापन स्थिति</h2>{loading?<p>स्थिति लोड हो रही है…</p>:!application?<><h3>अभी आवेदन जमा नहीं हुआ</h3><p>सेवाएँ शुरू करने के लिए पहले अपना Pandit आवेदन पूरा करें।</p><a className="button" href="/application">आवेदन शुरू करें →</a></>:<><h3>{copy?.title??"स्थिति उपलब्ध नहीं"}</h3><p>{copy?.detail??"कृपया Admin/support से संपर्क करें।"}</p><p><strong>{copy?.next}</strong></p>{status==="rejected"&&application.rejection_reason&&<p className="notice">सुधार का कारण: {application.rejection_reason}</p>}{status==="suspended"&&<p className="notice">सेवा क्षेत्र और उपलब्धता अस्थायी रूप से बंद हैं।</p>}</>}</section>
 <section className="grid" style={{marginTop:18}}><article className="card"><h3>मेरी प्रोफ़ाइल</h3><div className="muted" style={{color:"#756b75"}}>योग्यता, अनुभव और सेवा विवरण</div><div className="state"><a href="/application">प्रोफ़ाइल खोलें →</a></div></article><article className="card"><h3>सेवा क्षेत्र और उपलब्धता</h3><div className="muted" style={{color:"#756b75"}}>साप्ताहिक consultation समय सेट करें</div><div className="state">{active?<a href="/availability">उपलब्धता सेट करें →</a>:"Admin activation के बाद उपलब्ध"}</div></article><article className="card"><h3>मेरी बुकिंग</h3><div className="muted" style={{color:"#756b75"}}>नई, स्वीकार और पूरी हुई बुकिंग</div><div className="state"><a href="/bookings">बुकिंग देखें / जवाब दें →</a></div></article><article className="card"><h3>कमाई और भुगतान</h3><div className="muted" style={{color:"#756b75"}}>सेवा-वार देय राशि और सेटलमेंट</div><div className="state"><a href="/finance">कमाई और भुगतान देखें →</a></div></article></section>
 <p className="notice" style={{marginTop:18}}>प्रोफ़ाइल सार्वजनिक होने और बुकिंग प्राप्त करने से पहले Admin द्वारा सत्यापन और activation आवश्यक है। अभी उपलब्धता केवल active Pandit सेट कर सकते हैं। Booking requests और Pandit response उपलब्ध हैं। वास्तविक call/chat और भुगतान प्रक्रिया अलग चरण में है। Finance statement अभी केवल उपलब्ध ledger records दिखाता है।</p></main></>;
}
