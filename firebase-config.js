/**
 * ============================================================================
 * KONFIGURASI FIREBASE BAYPALL (Project: baypall-store)
 * ============================================================================
 * PENTING — Periksa `databaseURL` di Firebase Console:
 * 1. Buka Firebase Console -> Build -> Realtime Database -> Create Database
 * 2. Salin URL yang muncul di tab Data (bagian atas tabel JSON), lalu pastikan
 *    nilainya sama dengan `databaseURL` di bawah ini:
 *    - Region US (default):  https://baypall-store-default-rtdb.firebaseio.com
 *    - Region Singapore:     https://baypall-store-default-rtdb.asia-southeast1.firebasedatabase.app
 * ============================================================================
 */

export const firebaseConfig = {
  apiKey: "AIzaSyCsWuF4zOId7jlv9kWOySc7WrrE42vsrwQ",
  authDomain: "baypall-store.firebaseapp.com",
  databaseURL: "https://baypall-store-default-rtdb.firebaseio.com",
  projectId: "baypall-store",
  storageBucket: "baypall-store.firebasestorage.app",
  messagingSenderId: "501170471803",
  appId: "1:501170471803:web:9311f3c96d93fab2fc73de",
  measurementId: "G-NMWEYG9W47"
};

/**
 * ============================================================================
 * DAFTAR AKUN ADMIN YANG DIIZINKAN
 * ============================================================================
 * Tombol & Panel Admin TIDAK akan ditampilkan kepada pengunjung biasa
 * maupun akun pelanggan. Hanya akun yang terdaftar di sini (atau memiliki
 * node /admins/{uid}: true di Realtime Database) yang dapat melihat menu Admin.
 *
 * Cara mengisi:
 * - Masukkan email akun admin (huruf kecil) ke ADMIN_EMAILS, DAN/ATAU
 * - Masukkan UID akun admin (lihat di halaman Akun setelah login) ke ADMIN_UIDS.
 * Jangan lupa sesuaikan juga email admin di file `database.rules.json`!
 * ============================================================================
 */
export const ADMIN_EMAILS = [
  "rifkyihkwan8@gmail.com"
];

export const ADMIN_UIDS = [
  "moWByqYYsYeTtkOx6lorl8i9etJ3"
];

export function isConfiguredAdmin(user) {
  if (!user) return false;
  const email = (user.email || "").trim().toLowerCase();
  const uid = (user.uid || "").trim();

  const emailAllowed = ADMIN_EMAILS.some((e) => String(e).trim().toLowerCase() === email && email !== "");
  const uidAllowed = ADMIN_UIDS.some((id) => String(id).trim() === uid && uid !== "");
  return emailAllowed || uidAllowed;
}

/**
 * Mengecek apakah firebaseConfig sudah diisi oleh pengguna.
 * Jika belum diisi, aplikasi otomatis berjalan dalam Mode Demo (data lokal).
 */
export function isFirebaseConfigured() {
  return (
    Boolean(firebaseConfig.apiKey) &&
    !firebaseConfig.apiKey.includes("MASUKKAN_") &&
    Boolean(firebaseConfig.databaseURL) &&
    !firebaseConfig.databaseURL.includes("project-anda")
  );
}
