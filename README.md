# Baypall — Aplikasi Belanja Online Dual-Origin (Mobile-First & PWA)

Aplikasi e-commerce web **Baypall** yang dirancang ringan, responsif untuk perangkat seluler, siap menjadi PWA (*Progressive Web App*), dan dioptimalkan secara khusus agar sangat hemat kuota pada **Firebase Spark Plan (Gratis)**.

---

## Struktur Folder Proyek

```text
apk bay pal.com/
├── index.html              # Halaman utama (Splash Screen, Katalog, Lacak Pesanan, Admin, Dialog)
├── manifest.webmanifest    # Konfigurasi PWA (ikon mengarah ke ./assets/logo.png)
├── sw.js                   # Service Worker PWA (cache app shell, tidak menyentuh request Firebase)
├── firebase-config.js      # File konfigurasi Firebase terpisah (tempat API Key Anda)
├── database.rules.json     # Security Rules Firebase RTDB + .indexOn(["o", "cat"])
├── README.md               # Panduan instalasi logo, Firebase, dan deploy
├── assets/
│   └── logo.png            # Placeholder logo Baypall (tinggal timpa dengan logo Anda)
├── css/
│   └── styles.css          # Animasi splash screen, modal scroll lock, validasi :user-invalid
└── js/
    ├── app.js              # Entry point, Splash Screen (sessionStorage), navigasi & listener cleanup
    ├── firebase-service.js # Firebase Modular SDK v11.6.0 (get + TTL 15m + pagination + onValue/off)
    ├── store.js            # Keranjang & cache di localStorage, filter client-side, data demo
    └── ui.js               # Render DOM aman (anti-XSS), format Rupiah, dialog & validasi ARIA
```

---

## 1. Cara Memasang Logo Sendiri

1. Siapkan file logo Anda dalam format **PNG** (disarankan ukuran persegi `512×512` piksel dengan latar belakang rapi).
2. Ganti (timpa) file placeholder berikut dengan file logo Anda:
   - `./assets/logo.png`
3. Logo tersebut otomatis digunakan pada:
   - Animasi **Splash Screen** pembuka
   - **Header** aplikasi
   - **Ikon PWA** (*Add to Home Screen* di Android/iOS) dan favicon browser

---

## 2. Cara Menghubungkan ke Firebase Realtime Database

1. Buka [Firebase Console](https://console.firebase.google.com/) dan buat atau pilih project.
2. Masuk ke menu **Build → Realtime Database → Create Database** (pilih region terdekat, mis. `asia-southeast1` Singapore).
3. Masuk ke **Project Settings → Your apps → Web (`</>`)**, lalu salin object `firebaseConfig`.
4. Buka file `firebase-config.js`, lalu ganti seluruh nilai placeholder (`apiKey`, `authDomain`, `databaseURL`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`) dengan milik Anda.
5. **Pasang Security Rules**:
   - Di Firebase Console, buka **Realtime Database → Rules**.
   - Salin seluruh isi file `database.rules.json` dan tempelkan ke editor Rules, ganti `GANTI_EMAIL_ADMIN@gmail.com` dengan email akun admin Anda, lalu klik **Publish**.
   - Rules tersebut sudah menyertakan `.indexOn: ["o", "cat"]` pada `products_list`, `.indexOn: ["uid", "status", "ts"]` pada `orders`, aturan privasi `users/$uid`, query-based read agar pelanggan hanya bisa membaca pesanannya sendiri, serta pembatasan **khusus Admin** untuk menulis produk dan mengubah status pesanan.
6. **Aktifkan Firebase Authentication (Fitur Akun)**:
   - Di Firebase Console, buka **Build → Authentication → Get started**.
   - Buka tab **Sign-in method**:
     - Klik **Email/Password** → aktifkan **Enable** → **Save**.
     - Klik **Google** → aktifkan **Enable** → isi *Project support email* → **Save**.
   - Buka tab **Settings → Authorized domains** → pastikan `localhost` (dan domain hosting Anda nanti, tanpa `http://` maupun nomor port) sudah terdaftar.
7. **Tetapkan Akun Admin (Tombol Admin Tersembunyi bagi Pelanggan)**:
   - Secara default, tombol **Panel Admin** di header dan navigasi seluler **disembunyikan** untuk semua pengunjung dan akun pelanggan.
   - Agar tombol **Panel Admin** muncul hanya saat Anda login:
     1. **Cara 1 (Lewat Config)**: Masukkan email akun Anda ke `ADMIN_EMAILS` (atau UID ke `ADMIN_UIDS`) di `firebase-config.js`, serta samakan email tersebut di `database.rules.json`.
     2. **Cara 2 (Lewat Firebase Console)**: Daftar/masuk di aplikasi, salin **ID Akun (UID)** di halaman **Akun**, lalu di **Realtime Database → Data** tambahkan node `/admins/{UID}: true`.
8. **Isi Data Awal (Opsional)**:
   - Jalankan aplikasi di server lokal/hosting, masuk menggunakan akun Admin Anda hingga tombol **Panel Admin** muncul, lalu klik **"Isi 14 Produk Contoh"** untuk langsung mengunggah 14 produk (Lokal & Luar Negeri) dalam satu operasi atomik dan menguji pagination `12` item per halaman.

---

## 3. Arsitektur Penghematan Kuota Spark Plan

- **Node Datar & Terpisah**: Beranda hanya mengunduh node ringan `products_list` (`id`, `n`, `p`, `o`, `c`, `img`, `cat`, `etd`). Deskripsi panjang & spesifikasi di `products_detail/{id}` baru diunduh saat kartu produk diklik, lalu di-cache di `sessionStorage`.
- **Tanpa Firebase Storage**: Gambar produk pada form Admin memakai URL gambar eksternal (WebP/CDN seperti Cloudinary atau ImgBB).
- **Pembacaan Sekali (`get`) + Cache 15 Menit**: Katalog diambil menggunakan `get()` dengan `query(..., orderByKey(), limitToFirst(12))` + `startAfter()` untuk tombol **Muat Lebih Banyak**, lalu disimpan di `localStorage` selama 15 menit.
- **Pencarian & Filter Client-Side**: Filter **Semua / Produk Lokal / Produk Luar Negeri**, kategori, dan pencarian berjalan 100% di browser dari data cache (0 kuota read tambahan).
- **Keranjang di `localStorage`**: Perubahan qty maupun hapus item keranjang tidak menyentuh Firebase sama sekali.
- **Listener `onValue()` Terbatas & Wajib `off()`**: Hanya aktif di tab **Panel Admin** (`limitToLast(30)`) atau tab **Lacak Pesanan** (1 order spesifik), dan langsung dilepas (`off()`) saat tab ditinggalkan atau halaman ditutup (`pagehide`).

---

## 4. Menjalankan Secara Lokal & Deploy

Karena aplikasi menggunakan ES Modules (`<script type="module">`), jalankan melalui server HTTP lokal (bukan `file://`):

```bash
# Menggunakan Node.js (npx)
npx serve .

# Atau Python
python -m http.server 8080
```

Untuk **Deploy** (gratis, tanpa build step):
- **Firebase Hosting**: `firebase init hosting` (arah ke `.`) lalu `firebase deploy`
- **Vercel / Netlify**: Hubungkan folder proyek langsung dan deploy sebagai static site.
