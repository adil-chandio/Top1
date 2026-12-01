# Phone Bridge — 3 minute ka kaam, dono taale khulte hain 🔑

YouTube ne GitHub/Supabase/Vercel ke datacenter IPs band kar rakhe hain.
Lekin **Google ka apna server, aapke apne account se, YouTube se baat kare** —
wo deewar nahi lagti. Isliye ek Google Apps Script "bridge" banaya hai jo:

1. **Captions/meta** nikalta hai (competitor transcripts — gap #5)
2. **Thumbnail set** karta hai aapke channel par (gap #4 — thumbnail A/B)

Sab code ready hai: `Code.gs` + `appsscript.json` (is folder mein).
Aapko sirf paste karna hai — phone par bhi ho jata hai.

## Steps (Android phone, Chrome)

1. **script.google.com** kholein → Google account se login (wohi jis se
   YouTube channel juda hai) → **New project** (naam: kuch bhi)

2. **Code.gs** kholein → saara code select kar ke delete →
   `Code.gs` ka poora code paste kar dein

3. ⚙ **Project Settings** (gear icon) → check karein
   **"Show 'appsscript.json' manifest file in editor"** → wapas jayen →
   `appsscript.json` kholein → purana content delete → hamara paste karein

4. **Deploy** → **New deployment** → ⚙ icon → **Web app** →
   - Execute as: **Me**
   - Who has access: **Anyone**
   → **Deploy** → "Authorize access" → account choose karein →
   Agar "Google hasn't verified" aaye to **Advanced → Go to … (unsafe)**
   (ye AAPKA apna script hai, safe hai) → Allow

5. Jo **Web app URL** milega (`https://script.google.com/macros/s/.../exec`)
   — wo copy kar ke chat mein paste kar dein.

## Uske baad (main kar loonga)

- URL test kar ke GitHub secret bana doonga (`SOVEREIGN_BRIDGE_URL`)
- 3 missing transcripts khud nikaal ke commit kar doonga
- Thumbnail rotation chalu — `?action=thumb&video=ID&url=IMAGE_URL`
- CI mein hamesha ke liye route add

## Security

- URL mein `?key=...` gate hai — bina key ke kuch nahi hota
- **Code.gs ki line 1 ka KEY khud badlein** (lambi random string) — kyunki
  hamara repo PUBLIC hai, main wahan placeholder rakhta hoon. Jo key aap
  rakhenge, wahi URL mein hogi — wo URL sirf chat mein mujhe dein
- Script sirf tab chalta hai jab aap URL dete ho (koi cron nahi)
- Thumbnails.set sirf aapke hi channel par (aapka account, aapka haq)
