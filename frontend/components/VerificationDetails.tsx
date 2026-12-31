"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { store } from "@/lib/api";
import { usableTrust, type Trust, type Check, type Result } from "@/lib/btl";
import type { Lang } from "@/lib/words";

const labels = {
  en: {
    how: "How was this verified?", passed: "Passed", failed: "Failed", unavailable: "Unavailable", skipped: "Not performed",
    tests: ["Record decoding", "Fingerprint match", "Merkle inclusion", "Log signature", "Witness signatures", "Latest version proof"],
    help: "The QR proof rebuilds the root signed by the log. A separate fingerprint comparison needs the public log entry. A valid latest-version proof can point to a newer copy.",
    retry: "Retry latest version", ready: "Offline ready", pending: "Checking offline setup…", incomplete: "Offline setup incomplete",
    parts: ["Active service worker", "Cached verification app", "Cached QR decoder", "Saved public keys"],
    setup: "Connect once to save the app, scanner and keys. Check again before going offline.",
    offline: "With saved keys you can verify the signed checkpoint offline. Reconnect to retrieve newer changes.",
    refresh: "Check setup again",
  },
  mr: {
    how: "पडताळणी कशी केली?", passed: "यशस्वी", failed: "अयशस्वी", unavailable: "उपलब्ध नाही", skipped: "तपासले नाही",
    tests: ["नोंद वाचणे", "ठशाची तुलना", "मर्कल वृक्षातील समावेश", "लॉगची सही", "साक्षीदारांच्या सह्या", "नवीनतम आवृत्तीचा पुरावा"],
    help: "क्यूआरमधील पुराव्यावरून लॉगने सही केलेले मूळ मूल्य पुन्हा काढले जाते. ठसा स्वतंत्रपणे तपासण्यासाठी सार्वजनिक नोंद लागते. वैध पुरावा नवीन आवृत्ती दाखवू शकतो.",
    retry: "नवीनतम आवृत्ती पुन्हा तपासा", ready: "ऑफलाइन वापरासाठी तयार", pending: "ऑफलाइन तयारी तपासत आहोत…", incomplete: "ऑफलाइन तयारी अपूर्ण",
    parts: ["सक्रिय सेवा वर्कर", "जतन केलेले अ‍ॅप", "जतन केलेला क्यूआर वाचक", "जतन केलेल्या सार्वजनिक किल्ल्या"],
    setup: "अ‍ॅप, स्कॅनर आणि किल्ल्या जतन करण्यासाठी एकदा इंटरनेट सुरू करा. ऑफलाइन जाण्यापूर्वी पुन्हा तपासा.",
    offline: "जतन केलेल्या किल्ल्यांनी सही केलेला चेकपॉइंट ऑफलाइन तपासता येतो. नंतरचे बदल पाहण्यासाठी इंटरनेट सुरू करा.",
    refresh: "तयारी पुन्हा तपासा",
  },
  hi: {
    how: "सत्यापन कैसे हुआ?", passed: "सफल", failed: "असफल", unavailable: "उपलब्ध नहीं", skipped: "जाँच नहीं हुई",
    tests: ["रिकॉर्ड पढ़ना", "फ़िंगरप्रिंट का मिलान", "मर्कल ट्री में समावेश", "लॉग के हस्ताक्षर", "गवाहों के हस्ताक्षर", "नवीनतम संस्करण का प्रमाण"],
    help: "क्यूआर प्रमाण से लॉग द्वारा हस्ताक्षरित मूल मान फिर से निकाला जाता है। फ़िंगरप्रिंट को अलग से जाँचने के लिए सार्वजनिक प्रविष्टि चाहिए। सही प्रमाण भी नया संस्करण दिखा सकता है।",
    retry: "नवीनतम संस्करण फिर जाँचें", ready: "ऑफ़लाइन उपयोग के लिए तैयार", pending: "ऑफ़लाइन तैयारी की जाँच…", incomplete: "ऑफ़लाइन तैयारी अधूरी",
    parts: ["सक्रिय सर्विस वर्कर", "सहेजा गया ऐप", "सहेजा गया क्यूआर रीडर", "सहेजी गई सार्वजनिक कुंजियाँ"],
    setup: "ऐप, स्कैनर और कुंजियाँ सहेजने के लिए एक बार इंटरनेट से जुड़ें। ऑफ़लाइन होने से पहले फिर जाँचें।",
    offline: "सहेजी गई कुंजियों से हस्ताक्षरित चेकपॉइंट ऑफ़लाइन जाँच सकते हैं। नए बदलाव देखने के लिए इंटरनेट से जुड़ें।",
    refresh: "तैयारी फिर जाँचें",
  },
};

function Checks({lang, names, values}: {lang: Lang; names: string[]; values: Check[]}) {
  return <ul className="checks">{names.map((name, i) => <li key={name}>
    <span>{name}</span><span className={`state ${values[i] === "passed" ? "ok" : values[i] === "failed" ? "bad" : "wait"}`}>{labels[lang][values[i]]}</span>
  </li>)}</ul>;
}

export function Breakdown({lang, checks, fingerprint, latest, retry}: {
  lang: Lang; checks: Result["checks"]; fingerprint: Check; latest: Check; retry?: () => void;
}) {
  const t = labels[lang];
  return <>
    {retry && <button type="button" className="btn" onClick={retry}>{t.retry}</button>}
    <details className="verification"><summary>{t.how}</summary>
      <Checks lang={lang} names={t.tests} values={[checks.decode, fingerprint, checks.inclusion, checks.signature, checks.witnesses, latest]}/>
      <p className="small soft">{t.help}</p>
    </details>
  </>;
}

async function probe(): Promise<Check[]> {
  const missing: Check[] = ["unavailable", "unavailable", "unavailable"];
  try {
    const sw = navigator.serviceWorker;
    const worker = sw?.controller;
    if (!worker || worker.state !== "activated" || worker.scriptURL !== location.origin + "/sw.js" ||
        (await sw.getRegistration("/verify/"))?.active !== worker) return missing;
    const resources = await new Promise<Check[]>(resolve => {
      const {port1, port2} = new MessageChannel();
      const finish = (app?: boolean, decoder?: boolean) => {
        clearTimeout(timer);
        port1.close();
        resolve(["passed", app === true ? "passed" : "unavailable", decoder === true ? "passed" : "unavailable"]);
      };
      const timer = setTimeout(finish, 4000);
      port1.onmessage = ({data}) => finish(data?.app, data?.decoder);
      worker.postMessage("check-offline", [port2]);
    });
    return worker === sw.controller && worker.state === "activated" ? resources : missing;
  } catch { return missing; }
}

export function Readiness({lang, trust, changed, offline}: {lang: Lang; trust: Trust | null; changed: boolean; offline: boolean}) {
  const [checks, setChecks] = useState<Check[] | null>(null);
  const request = useRef(0);
  const refresh = useCallback(async () => {
    const id = ++request.current;
    setChecks(null);
    const resources = await probe();
    if (request.current !== id) return;
    const saved = store.get("btl-trust");
    const keys = !changed && usableTrust(trust) && saved === JSON.stringify(trust);
    setChecks([...resources, keys ? "passed" : "unavailable"]);
  }, [trust, changed]);
  useEffect(() => {
    const events = ["online", "offline", "focus", "storage", "pageshow"];
    const sw = navigator.serviceWorker;
    let active = true;
    refresh();
    sw?.ready.then(() => { if (active) refresh(); }, () => {});
    sw?.addEventListener("controllerchange", refresh);
    events.forEach(e => window.addEventListener(e, refresh));
    return () => {
      active = false;
      request.current++;
      sw?.removeEventListener("controllerchange", refresh);
      events.forEach(e => window.removeEventListener(e, refresh));
    };
  }, [refresh]);
  const t = labels[lang], ready = checks?.every(v => v === "passed");
  return <div className="stack">
    <details className="readiness verification" onToggle={e => { if (e.currentTarget.open) refresh(); }}>
      <summary><span className={`state ${ready ? "ok" : "wait"}`} role="status">{!checks ? t.pending : ready ? t.ready : t.incomplete}</span></summary>
      <p className="small">{t.setup}</p>
      {checks && <Checks lang={lang} names={t.parts} values={checks}/>}
      <button className="btn small-btn" type="button" disabled={!checks} onClick={refresh}>{t.refresh}</button>
    </details>
    {offline && <p className="small note review">{t.offline}</p>}
  </div>;
}
