# 🀄 MAHJONG CAFE

> **Aplikasi Permainan Mahjong 144-Ubin Gaya Hong Kong Berbasis Web (Multi-Platform, Real-Time Multiplayer & Voice Chat)**  
> Dikembangkan sebagai Tugas Besar Mata Kuliah **Pemrograman Berbasis Kerangka Kerja** sekaligus proyek portofolio *full-stack / frontend* interaktif.

[![Live Demo](https://img.shields.io/badge/▶_Play_Live-Vercel-000000?style=for-the-badge&logo=vercel)](https://<URL-VERCEL-KAMU>.vercel.app)
[![React](https://img.shields.io/badge/React-18.3-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite](https://img.shields.io/badge/Vite-5.4-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vitejs.dev/)
[![Vitest](https://img.shields.io/badge/Tested_with-Vitest-6E9F18?style=for-the-badge&logo=vitest&logoColor=white)](https://vitest.dev/)

---

## 🎮 Coba Mainkan Langsung (Live Demo)

Tidak perlu instalasi apa pun untuk mencoba game ini. Buka tautan berikut melalui browser di PC/Laptop maupun Smartphone (mode *landscape*):

👉 **Mainkan di Vercel:** **[https://mahjong-cafe-ten.vercel.app](https://mahjong-cafe-ten.vercel.app)**

---

## 👥 Anggota Kelompok

Proyek ini dirancang dan dikembangkan oleh tim mahasiswa untuk memenuhi **Tugas Besar Mata Kuliah Pemrograman Berbasis Kerangka Kerja**:

| No | NIM | Nama Mahasiswa |
| :---: | :---: | :--- |
| 1 | `2443002` | Ainun Nisa |
| 2 | `2443013` | Ihwan Farid |
| 3 | `2443038` | Fitri Annisya |
| 4 | `2443050` | Athifah Najwa Nurshabrina |
| 5 | `2443088` | Angel Pink Wong |

---

## 📖 Tentang Proyek

**Mahjong Cafe** adalah permainan meja Mahjong 144-ubin bergaya Hong Kong dengan sudut pandang orang pertama (*first-person view*) dan meja otomatis 3D berbasis CSS & SVG murni (tanpa aset gambar untuk ubin maupun meja). Aplikasi ini mendukung **2 bahasa (English & Bahasa Indonesia)**, mode bermain **Solo melawan AI Bot** maupun **Multiplayer Online hingga 4 pemain** menggunakan kode ruang 6-digit, serta **obrolan suara (*Voice Chat*)** langsung di dalam ruang permainan.

### Fitur Utama
* **Meja Otomatis 3D & Animasi Ubin:** Dinding ubin dua tingkat yang berkurang secara dinamis, animasi kocok dadu penentu titik pecah dinding (*break point*), serta efek animasi ubin terbang (*flying tiles*) saat mengambil ubin.
* **Dua Tingkat Kesulitan:**
  * **Easy Mode (*Mode Mudah*):** Ubin otomatis terurut, dilengkapi panduan visual berwarna (kuning = Chow, biru = Pong, merah = Kong, hijau = siap menang/Hu), serta klaim otomatis.
  * **Real Mode (*Mode Asli*):** Ubin dibagikan acak, pemain menyusun ubin secara manual dengan *drag-and-drop*, serta melakukan klaim secara manual tanpa bantuan indikator warna.
* **Poster Panduan Interaktif:** Sebelum setiap ronde dimulai (baik pemain baru maupun lanjutan), pemain disuguhkan poster ringkasan aturan kombinasi dan kontrol permainan.
* **Online Multiplayer (Peer-to-Peer WebRTC):** Buat ruang dengan token 6-digit atau bergabung ke ruang teman. Kursi kosong otomatis diisi oleh AI Bot dengan persona dan gaya bermain berbeda.
* **Auto-Reconnect & Session Persistence:** Jika halaman ter-*refresh*, host maupun pemain otomatis terhubung kembali ke permainan tanpa kehilangan progres.
* **Room Voice Chat:** Komunikasi suara *real-time* antar pemain dalam satu ruang lengkap dengan indikator gelombang suara pada avatar pemain yang sedang berbicara.

---

## 🎓 Implementasi Materi Pemrograman Berbasis Kerangka Kerja

Aplikasi ini menerapkan konsep-konsep inti dari kurikulum **Pemrograman Berbasis Kerangka Kerja** (CPL05, CPL08, CPL10) ke dalam arsitektur perangkat lunak nyata:

| Topik Perkuliahan | Implementasi di Mahjong Cafe |
| :--- | :--- |
| **Arsitektur Framework & Multi-Platform (3Cs)** | Pendekatan *Responsive Web App* lintas perangkat (Desktop & Mobile *landscape*) dengan pemisahan lapisan yang tegas antara *Pure Rules Engine* (`src/engine`), *Network/Transport Layer* (`src/net`), dan *Component-based UI* (`src/ui`). |
| **Component-Based Architecture** | Modularisasi antarmuka menggunakan **React + TypeScript** menjadi komponen mandiri (`Table`, `WallView`, `Hand`, `Seat`, `DiscardHistory`, `Poster`, `Modals`). |
| **State Management & Component Lifecycle** | Pengelolaan *state* aplikasi terpusat menggunakan **Zustand** (`src/store/gameStore.ts`) yang reaktif terhadap perubahan fase permainan, timer, dan sinkronisasi jaringan. |
| **Form Handling & Input Validation** | Validasi input nama pemain, pemilihan avatar/mode di `Lobby`, validasi token ruang 6-digit, serta validasi aturan kombinasi ubin (*Chow, Pong, Kong, Hu*) pada *reducer*. |
| **Real-Time Communication & Voice Mesh** | Komunikasi data *real-time* berbasis **WebRTC / PeerJS** (`src/net/`) dengan arsitektur *Host-Authoritative* (mencegah kecurangan karena ubin lawan tidak pernah dikirim ke klien) serta *audio streaming mesh* (`src/voice/mesh.ts`). |
| **Responsive UI Frameworks & Styling** | Tata letak adaptif berbasis CSS Modern (`src/styles/app.css`), perspektif 3D CSS, dukungan *internationalization* (i18n EN/ID di `src/i18n/dict.ts`), serta peringatan rotasi layar otomatis untuk perangkat *mobile*. |
| **Testing Frameworks (Unit & Integration)** | Pengujian otomatis menggunakan **Vitest** (`src/tests/`) yang mencakup pengujian aturan Mahjong, mode permainan, *internationalization*, protokol jaringan, serta simulasi *fuzz testing* 30 pertandingan penuh. |
| **Deployment & CI/CD** | Konfigurasi *production build* melalui Vite dan *continuous deployment* otomatis ke **Vercel** setiap kali terjadi pembaruan pada repositori GitHub. |

---

## 🗂️ Struktur Direktori Proyek

```text
mahjong-cafe/
├── public/
│   └── assets/          # Latar belakang kafe (cafe-bg.webp) dan aset avatar pemain
├── src/
│   ├── audio/           # Efek suara (SFX) interaksi ubin & dadu
│   ├── bots/            # Kecerdasan buatan (AI Brain) & pengatur tempo reaksi bot
│   ├── engine/          # Pure rules engine (logika ubin, dinding, klaim, cek kemenangan, reducer)
│   ├── i18n/            # Kamus multibahasa (English & Bahasa Indonesia)
│   ├── net/             # Protokol jaringan WebRTC/PeerJS (HostServer, ClientConn, Transport)
│   ├── store/           # State management global (Zustand) & pemulihan sesi
│   ├── styles/          # Styling global, animasi ubin, dan tata letak meja 3D
│   ├── tests/           # Suite pengujian otomatis menggunakan Vitest
│   ├── ui/              # Layar utama (Lobby, Paham/Poster, Table, Result) & komponen UI
│   └── voice/           # WebRTC audio mesh untuk obrolan suara dalam ruang
├── index.html           # Entry point HTML
├── package.json         # Daftar dependensi dan skrip build/test
├── tsconfig.json        # Konfigurasi TypeScript
├── vercel.json          # Konfigurasi header caching deployment Vercel
└── vite.config.ts       # Konfigurasi bundler Vite & Vitest

```

---

## 🚀 Cara Menjalankan Secara Lokal (Development)

### Prasyarat

* **Node.js** versi 20 atau lebih baru
* **npm** dan **Git**

### Langkah Instalasi

```bash
# 1. Clone repositori ini
git clone [https://github.com/](https://github.com/)<USERNAME-GITHUB-KAMU>/mahjong-cafe.git
cd mahjong-cafe

# 2. Instal seluruh dependensi
npm install

# 3. Jalankan server pengembangan (http://localhost:5173)
npm run dev

```

### Skrip Tambahan

```bash
# Menjalankan seluruh unit & integration test (Vitest)
npm test

# Melakukan pengecekan tipe TypeScript dan build produksi ke folder dist/
npm run build

```

*(Tips pengujian: Tambahkan parameter `?fast=1` pada URL lokal seperti `http://localhost:5173/?fast=1` untuk mempercepat jeda reaksi AI Bot saat melakukan pengujian).*

---

## 🕹️ Panduan Singkat Bermain

1. **Layar Awal (*Lobby*):** Pilih bahasa (**EN / ID**), masukkan nama, pilih avatar dan mode (**Easy** atau **Real**), lalu pilih **Play Solo**, **Create Room**, atau masukkan **6-digit token** untuk **Join Room**.
2. **Poster Petunjuk:** Baca ringkasan kombinasi kemenangan dan tekan tombol **PAHAM** untuk mulai membagikan ubin.
3. **Giliran Bermain (Tombol Aksi di Kanan Bawah):**
* Tekan **DRAW TILE / AMBIL UBIN** (terbuka setelah jeda 3 detik agar pemain lain sempat melakukan klaim jika membutuhkan ubin buangan terakhir).
* Pilih salah satu ubin di tangan hingga terangkat, lalu tekan **DISCARD TILE / BUANG UBIN**.


4. **Klaim Ubin & Menang (*Hu*):**
* Prioritas klaim: **HU (Menang) > KONG / PONG > CHOW**.
* Di **Real Mode**, klik ubin buangan yang menyala emas di tengah meja untuk mengklaim, atau klik area tengah meja pada giliran sendiri untuk mendeklarasikan *Self-Draw Hu* / *Kong*.


5. **Voice Chat:** Klik tombol ikon **Mikrofon** di pojok kiri bawah untuk mengaktifkan obrolan suara (disarankan menggunakan *headphone* untuk menghindari gema).

---

## 📜 Lisensi & Kredit

This project is licensed under the [MIT License](./LICENSE) — Copyright (c) 2026 **Angel Pink Wong**. Proyek ini dibuat untuk keperluan edukasi dan portofolio akademik. Bebas dipelajari dan dikembangkan lebih lanjut dengan tetap mencantumkan atribusi kepada tim pengembang.