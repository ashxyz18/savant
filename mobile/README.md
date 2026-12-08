# SAVANT Admin — Android app

Manage your shop from your phone: dashboard stats, products (add/edit with
photos, live/offline toggle, delete), inventory stock +/−, and barcode
view/share. Uses the same backend API and admin login as the website.

- API: `https://savant-backend-kgxl.onrender.com/api` (change `BASE_URL` in `src/api.js` if it moves)
- Package: `com.savant.admin`
- Built on Expo SDK 58 (current Expo Go compatible)

## Get an APK (easiest — cloud build with EAS)

You need a free Expo account. No Android Studio required.

```bash
cd mobile
npm install -g eas-cli
eas login
npm install
eas build -p android --profile preview
```

When the build finishes, EAS gives you a download link for the **APK**.
Install it on your phone (allow "install from unknown sources" if asked),
open it, and log in with your website admin email/password.

## Run on your phone during development (Expo Go)

```bash
cd mobile
npm install
npx expo start
```

Scan the QR code with the **Expo Go** app (Play Store).

## Run on a real device with Android Studio

```bash
cd mobile
npm install
npx expo run:android
```

## Screens

- **Login** — admin email/password, session persisted on device
- **Home** — revenue, orders, stock alerts, top sellers
- **Products** — search, live/offline switch, add/edit (photos, price,
  category, stock, featured), barcode, delete
- **Stock** — lowest stock first, instant +/− stock adjustment, barcode
