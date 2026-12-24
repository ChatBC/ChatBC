# ChatBC — AppsGeyser.com দিয়ে APK বানানোর নির্দেশিকা

এই প্রজেক্টটি এখন **AppsGeyser.com** এবং Android WebView-এর জন্য সম্পূর্ণ প্রস্তুত।

---

## পদ্ধতি ১ (সবচেয়ে ভালো ও সুপারিশকৃত): Website → APK

এই পদ্ধতিতে মাইক্রোফোন (ভয়েস মেসেজ ও অডিও কল), ছবি আপলোড, `localStorage`, `IndexedDB` এবং ডার্ক মোড সবচেয়ে ভালোভাবে কাজ করে।

1. চ্যাটের **Publish** বাটনে ক্লিক করে ChatBC অ্যাপটি লাইভ করুন।
2. লাইভ **HTTPS URL** টি কপি করুন।
3. **https://appsgeyser.com** ওপেন করে **Create App → Website** সিলেক্ট করুন।
4. নিচের তথ্যগুলো দিন:
   - **Website URL:** আপনার পাবলিশ করা ChatBC URL
   - **App Name:** `ChatBC`
   - **App Icon:** `public/icon.svg` (PNG করে নিলে ৫১২×৫১২ সাইজে আপলোড করুন)
   - **Theme Color:** `#1877F2`
   - **Orientation:** Portrait
5. **Next / Create** দিয়ে ফ্রি **APK** ফাইল ডাউনলোড করুন।

> **টিপ:** AppsGeyser সেটিংসে **JavaScript**, **DOM Storage / Local Storage**, এবং **File Upload / Microphone permission** চালু রাখুন।

---

## পদ্ধতি ২ (অফলাইন HTML কোড / ZIP আপলোড)

আপনি যদি সরাসরি HTML কোড বা ZIP ফাইল আপলোড করতে চান:

1. `npm run build:appsgeyser` কমান্ড চালালে নিচের ফাইলটি তৈরি হয়:
   - `appsgeyser/index.html` (CSS, JS ও আইকন সব এক ফাইলে ইনলাইন করা)
2. **https://appsgeyser.com → Create App → HTML Code** সিলেক্ট করুন।
3. `appsgeyser/index.html` ফাইলের সম্পূর্ণ কোড কপি করে পেস্ট করুন (অথবা `dist/` ফোল্ডার ZIP করে আপলোড করুন)।
4. App Name `ChatBC` দিয়ে APK ডাউনলোড করুন।

---

## তৈরি করা ফাইলসমূহ
- `vite.config.ts` — `base: './'` (relative asset paths)
- `index.html` — Android WebView / mobile viewport ও `theme-color` meta tags
- `public/icon.svg` — ChatBC ৫১২×৫১২ ভেক্টর অ্যাপ আইকন
- `public/manifest.webmanifest` — standalone portrait Android manifest
- `scripts/build-appsgeyser.mjs` — একক HTML বান্ডল তৈরি করার স্ক্রিপ্ট
- `appsgeyser/index.html` — রেডি-টু-আপলোড একক HTML ফাইল
