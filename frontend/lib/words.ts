export type Lang = "en" | "mr" | "hi";
const en = {
  title: "Check a paper copy", intro: "Scan the code printed on the paper. The check runs on this phone, even without internet.",
  scan: "Scan with camera", photo: "Use a photo", stop: "Stop camera", point: "Hold the whole code inside the frame, about 15 cm away.",
  ok: "Matches the public log", okText: "Now compare these details with the paper. If anything is different, the paper was changed.",
  bad: "Do not trust this code", format: "This is not a Bharat Trust Log code. If it is a link, do not open it.",
  proof: "The details in this code do not match the log.", log_signature: "The log did not sign this. The details were changed or made up.",
  witnesses: "Not enough independent witnesses signed this.", origin: "This code belongs to a different log.",
  asof: "Unchanged since it was logged, as of", offline: "This phone is offline, so it cannot see newer changes. Go online to check for them.",
  current: "This is the newest version. The proof was checked on this phone.", superseded: "This copy is out of date", supersededText: "The copy is genuine, but a newer version exists. Ask for version",
  revoked: "This record was cancelled", revokedText: "The copy is genuine, but the record was cancelled on", erased: "This record was removed by order.", latestBad: "The server's answer about newer versions did not pass the check. Do not rely on it.",
  not: "This does not prove the record was true when it was issued, or that it is legally valid.", listen: "Read aloud", again: "Check another copy",
  noCamera: "The camera could not be opened. Allow camera access, or use a photo.", noCode: "No code was found in that photo. Try a sharper photo with the whole code in it.",
  version: "Version", issued: "Issued", code: "Short code", signed: "witnesses signed", compare: "Compare two phones", single: "Check a paper copy",
  keys: "This server's keys are different from the ones saved on this phone. That should not happen on a real log.", useKeys: "Use the new keys",
  cmpIntro: "Two people can check that the log is showing them the same history. No internet is needed.", cmpFirst: "Scan a checkpoint code or a paper copy first.",
  mine: "Your checkpoint", mineText: "Let the other phone scan this, or scan theirs.", scanOther: "Scan the other phone", clear: "Forget this checkpoint",
  same: "Both phones see the same history", conflict: "The log signed two different histories", conflictText: "Both codes carry the log's own signature for the same size, but the contents differ. Together they are proof. Save both.",
  different_size: "The two checkpoints were taken at different times, so they cannot be compared offline. Update both phones and try again.", different_log: "These come from two different logs.", not_signed: "One of these was not signed by the log.",
  unwitnessed: "The witnesses did not sign this one.", entries: "entries",
  noDevice: "No camera was found on this device. Use a photo of the code instead.", badFile: "That file is not a picture. Choose a photo or screenshot of the code.",
  where: "The code is printed at the bottom left of the paper.", compareHelp: "A separate check: do two people see the same public log?", checked: "What was checked: the details in the code, the log's signature and the witnesses' signatures.",
  sample: "Sample", paperAlt: "A paper copy with the code at the bottom left", starting: "Getting ready…",
};
type Words = typeof en;
const mr: Words = {
  title: "कागदी प्रत तपासा", intro: "कागदावरील कोड स्कॅन करा. तपासणी याच फोनवर होते, इंटरनेट नसले तरीही.",
  scan: "कॅमेऱ्याने स्कॅन करा", photo: "फोटो वापरा", stop: "कॅमेरा बंद करा", point: "पूर्ण कोड चौकटीत धरा, सुमारे 15 सेमी अंतरावर.",
  ok: "सार्वजनिक नोंदीशी जुळते", okText: "आता ही माहिती कागदाशी जुळवून पहा. काही वेगळे असल्यास कागद बदलला आहे.",
  bad: "या कोडवर विश्वास ठेवू नका", format: "हा भारत ट्रस्ट लॉगचा कोड नाही. ही लिंक असल्यास उघडू नका.",
  proof: "या कोडमधील माहिती नोंदीशी जुळत नाही.", log_signature: "यावर लॉगची सही नाही. माहिती बदललेली किंवा खोटी आहे.",
  witnesses: "पुरेशा स्वतंत्र साक्षीदारांची सही नाही.", origin: "हा कोड दुसऱ्या लॉगचा आहे.",
  asof: "नोंद झाल्यापासून बदल नाही, या वेळेपर्यंत:", offline: "फोन ऑफलाइन आहे, त्यामुळे नंतरचे बदल दिसणार नाहीत. ते पाहण्यासाठी इंटरनेट सुरू करा.",
  current: "ही सर्वात नवीन आवृत्ती आहे. पुरावा याच फोनवर तपासला.", superseded: "ही प्रत जुनी आहे", supersededText: "प्रत खरी आहे, पण नवीन आवृत्ती उपलब्ध आहे. ही आवृत्ती मागा:",
  revoked: "ही नोंद रद्द झाली आहे", revokedText: "प्रत खरी आहे, पण नोंद या दिवशी रद्द झाली:", erased: "ही नोंद आदेशानुसार काढली आहे.", latestBad: "नवीन आवृत्तीबद्दल सर्व्हरचे उत्तर तपासणीत टिकले नाही. त्यावर विसंबू नका.",
  not: "मूळ नोंद खरी होती किंवा कायदेशीर वैध आहे, हे यावरून सिद्ध होत नाही.", listen: "वाचून दाखवा", again: "दुसरी प्रत तपासा",
  noCamera: "कॅमेरा उघडता आला नाही. परवानगी द्या किंवा फोटो वापरा.", noCode: "फोटोत कोड सापडला नाही. पूर्ण कोड असलेला स्पष्ट फोटो घ्या.",
  version: "आवृत्ती", issued: "दिनांक", code: "लघु कोड", signed: "साक्षीदारांच्या सह्या", compare: "दोन फोन जुळवा", single: "कागदी प्रत तपासा",
  keys: "या सर्व्हरच्या किल्ल्या फोनमध्ये जतन केलेल्यांपेक्षा वेगळ्या आहेत. खऱ्या लॉगमध्ये असे होऊ नये.", useKeys: "नवीन किल्ल्या वापरा",
  cmpIntro: "लॉग दोघांना एकच इतिहास दाखवतो का, हे दोन जण तपासू शकतात. इंटरनेट लागत नाही.", cmpFirst: "आधी चेकपॉइंट कोड किंवा कागदी प्रत स्कॅन करा.",
  mine: "तुमचा चेकपॉइंट", mineText: "दुसऱ्या फोनला हा स्कॅन करू द्या, किंवा त्यांचा स्कॅन करा.", scanOther: "दुसरा फोन स्कॅन करा", clear: "हा चेकपॉइंट काढून टाका",
  same: "दोन्ही फोनवर एकच इतिहास आहे", conflict: "लॉगने दोन वेगळ्या इतिहासांवर सही केली आहे", conflictText: "दोन्ही कोडवर लॉगचीच सही आहे आणि आकार एकच आहे, पण मजकूर वेगळा आहे. दोन्ही मिळून पुरावा आहे. जपून ठेवा.",
  different_size: "दोन्ही चेकपॉइंट वेगळ्या वेळचे आहेत, म्हणून ऑफलाइन तुलना होत नाही. दोन्ही फोन अपडेट करून पुन्हा पहा.", different_log: "हे दोन वेगळ्या लॉगचे आहेत.", not_signed: "यापैकी एकावर लॉगची सही नाही.",
  unwitnessed: "साक्षीदारांनी यावर सही केलेली नाही.", entries: "नोंदी",
  noDevice: "या डिव्हाइसवर कॅमेरा सापडला नाही. त्याऐवजी कोडचा फोटो वापरा.", badFile: "ही फाइल चित्र नाही. कोडचा फोटो किंवा स्क्रीनशॉट निवडा.",
  where: "कोड कागदाच्या खाली डाव्या बाजूला छापलेला असतो.", compareHelp: "वेगळी तपासणी: दोघांना एकच सार्वजनिक लॉग दिसतो का?", checked: "काय तपासले: कोडमधील माहिती, लॉगची सही आणि साक्षीदारांच्या सह्या.",
  sample: "नमुना", paperAlt: "खाली डाव्या बाजूला कोड असलेली कागदी प्रत", starting: "तयारी सुरू आहे…",
};
const hi: Words = {
  title: "कागज़ी प्रति जाँचें", intro: "कागज़ पर छपा कोड स्कैन करें. जाँच इसी फ़ोन पर होती है, इंटरनेट न हो तब भी.",
  scan: "कैमरे से स्कैन करें", photo: "फ़ोटो चुनें", stop: "कैमरा बंद करें", point: "पूरा कोड चौखट में रखें, लगभग 15 सेमी दूर.",
  ok: "सार्वजनिक लॉग से मेल खाता है", okText: "अब यह जानकारी कागज़ से मिलाएँ. कुछ अलग हो तो कागज़ बदला गया है.",
  bad: "इस कोड पर भरोसा न करें", format: "यह भारत ट्रस्ट लॉग का कोड नहीं है. अगर यह लिंक है तो न खोलें.",
  proof: "इस कोड की जानकारी लॉग से मेल नहीं खाती.", log_signature: "इस पर लॉग के हस्ताक्षर नहीं हैं. जानकारी बदली गई है या झूठी है.",
  witnesses: "पर्याप्त स्वतंत्र गवाहों के हस्ताक्षर नहीं हैं.", origin: "यह कोड किसी दूसरे लॉग का है.",
  asof: "दर्ज होने के बाद से नहीं बदला, इस समय तक:", offline: "फ़ोन ऑफ़लाइन है, इसलिए नए बदलाव नहीं दिखेंगे. उन्हें देखने के लिए इंटरनेट चालू करें.",
  current: "यह सबसे नया संस्करण है. प्रमाण इसी फ़ोन पर जाँचा गया.", superseded: "यह प्रति पुरानी है", supersededText: "प्रति असली है, पर नया संस्करण मौजूद है. यह संस्करण माँगें:",
  revoked: "यह रिकॉर्ड रद्द हो चुका है", revokedText: "प्रति असली है, पर रिकॉर्ड इस दिन रद्द हुआ:", erased: "यह रिकॉर्ड आदेश से हटाया गया है.", latestBad: "नए संस्करण पर सर्वर का जवाब जाँच में सही नहीं निकला. उस पर भरोसा न करें.",
  not: "इससे यह सिद्ध नहीं होता कि मूल रिकॉर्ड सही था या कानूनी रूप से मान्य है.", listen: "पढ़कर सुनाएँ", again: "दूसरी प्रति जाँचें",
  noCamera: "कैमरा नहीं खुला. अनुमति दें या फ़ोटो चुनें.", noCode: "फ़ोटो में कोड नहीं मिला. पूरे कोड की साफ़ फ़ोटो लें.",
  version: "संस्करण", issued: "तारीख", code: "छोटा कोड", signed: "गवाहों के हस्ताक्षर", compare: "दो फ़ोन मिलाएँ", single: "कागज़ी प्रति जाँचें",
  keys: "इस सर्वर की कुंजियाँ फ़ोन में सहेजी कुंजियों से अलग हैं. असली लॉग में ऐसा नहीं होना चाहिए.", useKeys: "नई कुंजियाँ अपनाएँ",
  cmpIntro: "दो लोग जाँच सकते हैं कि लॉग दोनों को एक ही इतिहास दिखा रहा है. इंटरनेट नहीं चाहिए.", cmpFirst: "पहले चेकपॉइंट कोड या कागज़ी प्रति स्कैन करें.",
  mine: "आपका चेकपॉइंट", mineText: "दूसरे फ़ोन को इसे स्कैन करने दें, या उनका स्कैन करें.", scanOther: "दूसरा फ़ोन स्कैन करें", clear: "यह चेकपॉइंट हटाएँ",
  same: "दोनों फ़ोन पर एक ही इतिहास है", conflict: "लॉग ने दो अलग इतिहासों पर हस्ताक्षर किए हैं", conflictText: "दोनों कोड पर लॉग के ही हस्ताक्षर हैं और आकार एक है, पर सामग्री अलग है. दोनों मिलकर सबूत हैं. सँभालकर रखें.",
  different_size: "दोनों चेकपॉइंट अलग समय के हैं, इसलिए ऑफ़लाइन तुलना नहीं हो सकती. दोनों फ़ोन अपडेट करके फिर देखें.", different_log: "ये दो अलग लॉग के हैं.", not_signed: "इनमें से एक पर लॉग के हस्ताक्षर नहीं हैं.",
  unwitnessed: "गवाहों ने इस पर हस्ताक्षर नहीं किए.", entries: "प्रविष्टियाँ",
  noDevice: "इस डिवाइस पर कोई कैमरा नहीं मिला. इसकी जगह कोड की फ़ोटो चुनें.", badFile: "यह फ़ाइल चित्र नहीं है. कोड की फ़ोटो या स्क्रीनशॉट चुनें.",
  where: "कोड कागज़ पर नीचे बाईं ओर छपा होता है.", compareHelp: "एक अलग जाँच: क्या दो लोगों को एक ही सार्वजनिक लॉग दिखता है?", checked: "क्या जाँचा गया: कोड की जानकारी, लॉग के हस्ताक्षर और गवाहों के हस्ताक्षर.",
  sample: "नमूना", paperAlt: "नीचे बाईं ओर कोड वाली कागज़ी प्रति", starting: "तैयारी हो रही है…",
};
export const WORDS: Record<Lang, Words> = { en, mr, hi };
export const LANG_NAMES: Record<Lang, string> = { mr: "मराठी", hi: "हिन्दी", en: "English" };
export const FIELD_NAMES: Record<Lang, Record<string, string>> = {
  en: { district: "District", taluka: "Taluka", village: "Village", survey: "Survey number", area: "Area (ha)", owner: "Owner", crop: "Crop", remarks: "Remarks", reference: "Reference", applicant: "Applicant", subject: "Subject", application: "Application", reply: "Reply", kind: "Certificate", holder: "Holder", details: "Details" },
  mr: { district: "जिल्हा", taluka: "तालुका", village: "गाव", survey: "गट क्रमांक", area: "क्षेत्र (हेक्टर)", owner: "भोगवटादार", crop: "पीक", remarks: "शेरा", reference: "संदर्भ क्र.", applicant: "अर्जदार", subject: "विषय", application: "अर्ज क्र.", reply: "उत्तर", kind: "दाखला", holder: "धारक", details: "तपशील" },
  hi: { district: "ज़िला", taluka: "तालुका", village: "गाँव", survey: "सर्वे नंबर", area: "क्षेत्र (हेक्टेयर)", owner: "मालिक", crop: "फ़सल", remarks: "टिप्पणी", reference: "संदर्भ सं.", applicant: "आवेदक", subject: "विषय", application: "आवेदन सं.", reply: "उत्तर", kind: "प्रमाणपत्र", holder: "धारक", details: "विवरण" },
};

const navEn = {
  main: "Main", skip: "Skip to content", demo: "Demo • Synthetic data", live: "Live demo", check: "Citizen check", spaces: "Workspaces", menu: "Menu", tests: "Attack tests",
  office: "Office desk", registrar: "Registrar", auditor: "Auditor",
  liveNote: "The guided walkthrough", officeNote: "Issue records with two officers", registrarNote: "Is this the latest version?", auditorNote: "Compare office rows with the log", testsNote: "18 attacks run against the code",
};
export const NAV: Record<Lang, typeof navEn> = {
  en: navEn,
  mr: {
    main: "मुख्य", skip: "मजकुराकडे जा", demo: "डेमो • बनावट नमुना माहिती", live: "थेट डेमो", check: "नागरिक तपासणी", spaces: "कार्यक्षेत्रे", menu: "मेनू", tests: "हल्ला चाचण्या",
    office: "कार्यालय टेबल", registrar: "निबंधक", auditor: "लेखापरीक्षक",
    liveNote: "मार्गदर्शित प्रात्यक्षिक", officeNote: "दोन अधिकाऱ्यांसह नोंद काढा", registrarNote: "ही सर्वात नवीन आवृत्ती आहे का?", auditorNote: "कार्यालयातील नोंदी लॉगशी जुळवा", testsNote: "कोडवर 18 हल्ले",
  },
  hi: {
    main: "मुख्य", skip: "सामग्री पर जाएँ", demo: "डेमो • बनावटी नमूना डेटा", live: "लाइव डेमो", check: "नागरिक जाँच", spaces: "कार्यक्षेत्र", menu: "मेन्यू", tests: "हमला परीक्षण",
    office: "कार्यालय डेस्क", registrar: "रजिस्ट्रार", auditor: "लेखा परीक्षक",
    liveNote: "निर्देशित प्रदर्शन", officeNote: "दो अधिकारियों के साथ रिकॉर्ड जारी करें", registrarNote: "क्या यह सबसे नया संस्करण है?", auditorNote: "कार्यालय की पंक्तियाँ लॉग से मिलाएँ", testsNote: "कोड पर 18 हमले",
  },
};
