<p align="center">
  <img src="./docs/screenshots/landing-2026-11-17.png" alt="POINTER PHOTOBOOTH — Tampilan Landing Biru Elektrik & Aksen Lime" width="100%" />
</p>

<h1 align="center">POINTER PHOTOBOOTH</h1>

<p align="center">
  <strong>Modern Web-Based Photobooth Kiosk System untuk Event, Expo, Wedding, Pop-up, dan Komersial.</strong><br />
  Cepat digunakan tamu, responsif dengan identitas biru elektrik &amp; aksen lime, timer sesi 6 menit, retake per kolom, cetak 4R, dan cloud share QR.
</p>

<p align="center">
  <a href="https://photobooth1-swart.vercel.app"><strong>Demo Live App</strong></a> &nbsp;·&nbsp;
  <a href="https://photobooth1-swart.vercel.app/api/health">API Health</a> &nbsp;·&nbsp;
  <a href="https://photobooth1-swart.vercel.app/api/ready">DB Readiness</a> &nbsp;·&nbsp;
  <a href="./docs/DSLR_BRIDGE_SETUP.md">DSLR Bridge Docs</a> &nbsp;·&nbsp;
  <a href="./docs/PRINT_BRIDGE.md">Print Bridge Docs</a> &nbsp;·&nbsp;
  <a href="./docs/hki/surat-pencatatan-ciptaan-001684039.pdf">Sertifikat HKI</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/HKI%20DJKI-No.%20001684039-B8860B?style=flat-square" alt="HKI Terdaftar DJKI No. 001684039" />
  <img src="https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=node.js&logoColor=white" alt="Node.js 20+" />
  <img src="https://img.shields.io/badge/Next.js-16%20(Turbopack)-000000?style=flat-square&logo=next.js&logoColor=white" alt="Next.js 16" />
  <img src="https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=20232A" alt="React 19" />
  <img src="https://img.shields.io/badge/TailwindCSS-4-38B2AC?style=flat-square&logo=tailwind-css&logoColor=white" alt="TailwindCSS 4" />
  <img src="https://img.shields.io/badge/Express-5-000000?style=flat-square&logo=express&logoColor=white" alt="Express 5" />
  <img src="https://img.shields.io/badge/Prisma-5-2D3748?style=flat-square&logo=prisma&logoColor=white" alt="Prisma 5" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL-3ECF8E?style=flat-square&logo=supabase&logoColor=white" alt="Supabase PostgreSQL" />
  <img src="https://img.shields.io/badge/Storage-Backblaze%20B2%20%2F%20R2-F38020?style=flat-square&logo=cloudflare&logoColor=white" alt="Backblaze B2 / Cloudflare R2" />
</p>

---

## Daftar Isi

1. [Ringkasan Proyek](#ringkasan-proyek)
2. [Pratinjau Antarmuka](#pratinjau-antarmuka)
3. [Fitur Utama](#fitur-utama)
4. [Arsitektur & Alur Sistem](#arsitektur--alur-sistem)
5. [Struktur Repositori](#struktur-repositori)
6. [Skema Database & Referensi API](#skema-database--referensi-api)
7. [Katalog Frame (28 Aktif)](#katalog-frame-28-aktif)
8. [Panduan Menambah Frame Baru](#panduan-menambah-frame-baru)
9. [Instalasi & Menjalankan Lokal](#instalasi--menjalankan-lokal)
10. [Variabel Lingkungan](#variabel-lingkungan)
11. [Panduan Deployment (Vercel + Supabase)](#panduan-deployment-vercel--supabase)
12. [DSLR Bridge Auto-Connect (iPad + DSLR + Laptop)](#dslr-bridge-auto-connect-ipad--dslr--laptop)
13. [Print Bridge & Cetak 4R](#print-bridge--cetak-4r)
14. [Keamanan & Privasi](#keamanan--privasi)
15. [Daftar Perintah](#daftar-perintah)
16. [Troubleshooting Operasional](#troubleshooting-operasional)
17. [Riwayat Pembaruan](#riwayat-pembaruan)
18. [Hak Kekayaan Intelektual (HKI) & Lisensi](#hak-kekayaan-intelektual-hki--lisensi)

---

## Ringkasan Proyek

**POINTER PHOTOBOOTH** adalah aplikasi web photobooth berbasis browser yang dirancang khusus untuk kebutuhan kiosk interaktif. Mengusung identitas visual biru elektrik (`#0038FF`), aksen lime (`#CCFF00`), tipografi *Plus Jakarta Sans*, serta ilustrasi mesin printer interaktif *top-down*.

Seluruh sistem dijalankan sebagai **1 proyek terpadu di Vercel** (`Root Directory: frontend`) yang menggabungkan antarmuka Next.js 16 dengan REST API Express 5 di `/api/*`:

- **Compositing 1:1 Native HD di Browser**: Penggabungan foto dan bingkai dilakukan langsung di browser klien pada resolusi master PNG asli (hingga `4800 × 7200`), tanpa membebani server dan tanpa *resampling blur*.
- **Database & Cloud Storage**: Menggunakan **Supabase PostgreSQL** (PgBouncer Transaction Pooler) untuk metadata dan katalog frame, serta **S3-Compatible Object Storage** (Backblaze B2 / Cloudflare R2) untuk arsip foto dan tautan QR.
- **Kontrol Sesi & Privasi**: Sesi dibuka dengan token/PIN kasir dengan **timer otomatis 6 menit**, sementara foto tamu dilindungi *guest access token* terenkripsi dan retensi otomatis.

---

## Pratinjau Antarmuka

<table width="100%">
  <tr>
    <th align="center" width="50%">1. Landing Screen &amp; Otorisasi Sesi</th>
    <th align="center" width="50%">2. Hasil Foto, Printer Top-Down &amp; Timer 6 Menit</th>
  </tr>
  <tr>
    <td align="center" width="50%">
      <img src="./docs/screenshots/landing-2026-11-17.png" alt="Landing POINTER PHOTOBOOTH" width="100%" />
    </td>
    <td align="center" width="50%">
      <img src="./docs/screenshots/hasil-foto-2026-12-07.jpg" alt="Halaman hasil foto dengan printer top-down, timer 6 menit, panel Edit Foto, dan Cetak & Bagikan" width="100%" />
    </td>
  </tr>
</table>

---

## Fitur Utama

<table width="100%">
  <thead>
    <tr>
      <th align="left" width="26%">Modul</th>
      <th align="left" width="74%">Kemampuan Utama</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>Otorisasi &amp; Timer 6 Menit</strong></td>
      <td>Modal token/PIN dengan keypad sentuh (<code>NEXT_PUBLIC_OPERATOR_PIN</code>). Setiap sesi otomatis berjalan selama <strong>6 menit</strong> dengan countdown live di <code>BoothHeader</code> dan reset otomatis ke layar awal saat waktu habis.</td>
    </tr>
    <tr>
      <td><strong>Katalog Frame Interaktif</strong></td>
      <td><strong>28 frame aktif</strong> lintas kategori (<code>Aesthetic</code>, <code>Basic</code>, <code>Creative</code>, <code>Cute</code>, <code>Event</code>, <code>Party</code>, <code>Vintage</code>) dengan pratinjau penuh dan indikator jumlah slot pose (1–8 foto).</td>
    </tr>
    <tr>
      <td><strong>Kamera Kiosk &amp; DSLR Bridge Auto-Connect</strong></td>
      <td>Live framing overlay, pilihan countdown 3 / 5 / 10 detik, dukungan kamera iPad/webcam bawaan serta <strong>mode DSLR Bridge Auto-Connect</strong> via laptop (<code>start-dslr-bridge.bat</code>) dengan <strong>fallback otomatis</strong> ke kamera perangkat saat DSLR tidak aktif.</td>
    </tr>
    <tr>
      <td><strong>Periksa &amp; Retake per Kolom</strong></td>
      <td>Tamu dapat memeriksa setiap hasil foto sebelum dicetak dan mengulang hanya slot tertentu tanpa menghapus foto lain yang sudah bagus.</td>
    </tr>
    <tr>
      <td><strong>Printer Interaktif Top-Down</strong></td>
      <td>Mesin <code>ReceiptPrinter</code> berada di bagian atas sehingga kertas foto meluncur mulus dari atas ke bawah, lengkap dengan kontrol suara dan interaksi tarik untuk menyobek.</td>
    </tr>
    <tr>
      <td><strong>Edit, Cetak 4R &amp; QR Share</strong></td>
      <td>Penyesuaian kecerahan, kontras, dan saturasi real-time; cetak 4R presisi (<code>1200 × 1800</code> px @ 300 DPI) via Browser Print atau Print Bridge; unduh lokal PNG lossless / JPG <code>0.98</code> via <code>Blob</code>; serta bagikan ke ponsel lewat QR Code.</td>
    </tr>
    <tr>
      <td><strong>Health &amp; Readiness Check</strong></td>
      <td>Endpoint <code>/api/health</code> (liveness) dan <code>/api/ready</code> (cek koneksi database Supabase) untuk pemantauan uptime kiosk.</td>
    </tr>
  </tbody>
</table>

---

## Arsitektur & Alur Sistem

### Alur Kiosk Tamu

```mermaid
flowchart TD
    A["1. Landing Screen (Token/PIN Kasir)"] --> B["2. Pilih Frame (28 Katalog · Timer 6 Menit Aktif)"]
    B --> C["3. Kamera Kiosk (Countdown & Live Slot Overlay)"]
    C --> D{"Semua Slot Selesai?"}
    D -- Belum --> C
    D -- Selesai --> E["4. Periksa Foto / Pilih Kolom Retake"]
    E -- "Retake Kolom Pilihan" --> C
    E -- "Foto Sudah Sesuai" --> H["5. Halaman Hasil & Printer Top-Down"]
    H --> F["Cetak 4R (Browser Print / Print Bridge)"]
    H --> G["Unduh Lokal HD / Upload B2 & QR Code"]
    H -- "Retake" --> E
    H -- "Akhiri Sesi / Timer 00:00" --> A
```

### Arsitektur Deployment Terpadu

```mermaid
flowchart LR
    subgraph Client ["Client Layer (Kiosk Device)"]
        Kiosk["Browser Kiosk / iPad / Laptop"]
        Canvas["HTML5 Canvas 1:1 HD Compositor"]
    end

    subgraph Vercel ["Vercel Unified Deployment (frontend/)"]
        Next["Next.js 16 App Router"]
        API["Express 5 REST API (/api/[[...slug]])"]
        Prisma["Prisma ORM (PgBouncer Pooler)"]
    end

    subgraph Cloud ["Data & Storage Layer"]
        Supabase[("Supabase PostgreSQL")]
        S3Storage[("Backblaze B2 / Cloudflare R2")]
    end

    subgraph Hardware ["Hardware Layer (Laptop Bridge — Opsional)"]
        DslrBridge["DSLR Bridge Auto-Connect (start-dslr-bridge.bat)"]
        DSLR["Kamera DSLR (USB Tethering)"]
        PrintBridge["Print Bridge (Opsional)"]
        Printer["Photo Printer 4R"]
    end

    Kiosk --> Canvas
    Kiosk -->|Same-Origin HTTPS| Next
    Kiosk -->|Same-Origin /api/*| API
    API --> Prisma --> Supabase
    API -->|S3 Client SDK| S3Storage
    DslrBridge -.->|Auto-Register /api/bridge| API
    Kiosk -.->|HTTPS Tunnel Live View & Capture| DslrBridge --> DSLR
    Kiosk -.->|Webhook Lokal| PrintBridge --> Printer
    Kiosk -.->|Browser Print| Printer
```

---

## Struktur Repositori

```text
PHOTOBOOTH/
├── backend/                            # Backend standalone, skrip seed, migrasi, & utilitas pemrosesan frame
│   ├── prisma/
│   │   ├── schema.prisma               # Definisi model database (Frame, FrameSlot, Photo, ShareLink, PrintJob)
│   │   └── seed.js                     # Seeding katalog 24 frame, kategori, dan koordinat slot
│   ├── src/
│   │   ├── controllers/                # Handler endpoint (frame, photo, media, share, admin, print)
│   │   ├── lib/
│   │   │   ├── prisma.js               # Inisialisasi client Prisma dengan koneksi PgBouncer pooler
│   │   │   └── r2.js                   # S3-compatible client (Backblaze B2 / Cloudflare R2)
│   │   ├── routes/                     # Routing REST API Express
│   │   ├── services/                   # Logika bisnis (upload foto, validasi magic bytes, privasi media)
│   │   └── app.js                      # Inisialisasi Express app, middleware, rate-limit, dan CORS
│   ├── MIGRATION_GUIDE.md              # Panduan migrasi database & storage
│   ├── package.json
│   └── vercel.json                     # Konfigurasi deploy serverless backend standalone (legacy)
│
├── frontend/                           # Root Directory utama untuk deploy terpadu 1 project di Vercel
│   ├── prisma/
│   │   └── schema.prisma               # Skema Prisma PostgreSQL (binaryTargets rhel-openssl-3.0.x)
│   ├── public/
│   │   ├── frames/                     # 23 master PNG HD + preview WebP
│   │   └── images/                     # Aset logo lokal
│   ├── src/
│   │   ├── app/                        # Next.js App Router (page.tsx, layout.tsx, /share/[token], /[token])
│   │   ├── pages/api/[[...slug]].ts    # Catch-all API route yang menjalankan Express 5 app
│   │   ├── server/                     # Runtime backend Express terpadu (app.js, controllers, routes, services, lib)
│   │   ├── components/
│   │   │   ├── booth/                  # LandingScreen, OperatorCameraModal, BoothHeader (+ timer 6 menit), FrameSelection, Camera, Review, Preview
│   │   │   ├── editor/                 # Panel filter EditPanel
│   │   │   ├── export/                 # Modal QR share & unduh lokal (ExportDialog)
│   │   │   ├── frame/                  # Komponen pemilih & pratinjau bingkai
│   │   │   ├── print/                  # Dialog konfigurasi cetak 4R (PrintPreviewDialog)
│   │   │   └── ui/                     # Komponen UI & animasi top-down ReceiptPrinter
│   │   ├── hooks/                      # Custom hook (useCamera, useBoothCamera)
│   │   ├── lib/                        # compositor.ts (1:1 HD), dslrBridge, frameMeta, api, print4R, printAdapter, printQueue
│   │   ├── store/                      # State management Zustand (useAppStore, useAuthStore, useUIStore)
│   │   └── types/                      # Definisi tipe TypeScript
│   ├── next.config.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── vercel.json                     # Konfigurasi durasi fungsi serverless Vercel
│
├── docs/                               # Dokumentasi teknis (DSLR_BRIDGE_SETUP.md, PRINT_BRIDGE.md), sertifikat HKI (hki/), & screenshot antarmuka
├── expo-poster/                        # Poster promosi, X-banner, & materi Coming Soon
├── FRAME/                              # Arsip file master & sumber desain (.figcraft / PNG)
├── proposal_ti_expo_2026/              # Berkas proposal & dokumentasi event TI Expo 2026
├── scripts/                            # Booth local/bridge launcher, EOS Utility helper, backup, & validasi rilis
├── start-booth-local.bat               # Launcher klik-2x Mode LAN Lokal (Web + DSLR + Auto-Print USB — 20–25 FPS tanpa delay!)
├── start-dslr-bridge.bat               # Launcher klik-2x Auto-Connect DSLR Bridge + HTTPS tunnel untuk Vercel
├── ARCHITECTURE.md                     # Catatan arsitektur & panduan teknis mendalam
├── PHOTOBOOTH_USAHA_PLAN.md            # Rencana operasional & komersialisasi
└── README.md
```

---

## Skema Database & Referensi API

### Ringkasan Tabel Database (Supabase PostgreSQL)

<table width="100%">
  <thead>
    <tr>
      <th align="left" width="22%">Tabel / Model</th>
      <th align="left" width="28%">Relasi Utama</th>
      <th align="left" width="50%">Fungsi</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>frames</code> (<code>Frame</code>)</td>
      <td>1 &rarr; N <code>frame_slots</code>, <code>photos</code></td>
      <td>Menyimpan metadata katalog frame (nama, kategori, URL master &amp; preview, dimensi, status aktif).</td>
    </tr>
    <tr>
      <td><code>frame_slots</code> (<code>FrameSlot</code>)</td>
      <td>N &rarr; 1 <code>frames</code></td>
      <td>Menyimpan koordinat normalisasi (<code>0–1</code>) setiap lubang foto (<code>x</code>, <code>y</code>, <code>width</code>, <code>height</code>, <code>rotation</code>, <code>zIndex</code>).</td>
    </tr>
    <tr>
      <td><code>photos</code> (<code>Photo</code>)</td>
      <td>N &rarr; 1 <code>frames</code>, 1 &rarr; N <code>share_links</code></td>
      <td>Menyimpan arsip foto hasil compositing, <code>guestAccessTokenHash</code>, <code>idempotencyKey</code>, dan hitungan unduh/share.</td>
    </tr>
    <tr>
      <td><code>share_links</code> (<code>ShareLink</code>)</td>
      <td>N &rarr; 1 <code>photos</code></td>
      <td>Menyimpan token unik tautan QR publik (<code>/share/[token]</code>) beserta masa berlaku dan jumlah akses.</td>
    </tr>
    <tr>
      <td><code>print_jobs</code> (<code>PrintJob</code>)</td>
      <td>Referensi <code>photo_id</code></td>
      <td>Mencatat status antrean cetak (<code>queued</code>, <code>printing</code>, <code>completed</code>, <code>failed</code>) dan jumlah salinan.</td>
    </tr>
    <tr>
      <td><code>bridge_registry</code></td>
      <td>Standalone (auto-created)</td>
      <td>Menyimpan alamat aktif laptop DSLR Bridge (Auto-Connect) beserta TTL kedaluwarsa otomatis 5 menit.</td>
    </tr>
  </tbody>
</table>

### Referensi REST API Endpoints

<table width="100%">
  <thead>
    <tr>
      <th align="left" width="14%">Method</th>
      <th align="left" width="34%">Endpoint</th>
      <th align="left" width="52%">Deskripsi</th>
    </tr>
  </thead>
  <tbody>
    <tr><td><code>GET</code></td><td><code>/api/health</code></td><td>Health check server (liveness), selalu mengembalikan <code>200 OK</code>.</td></tr>
    <tr><td><code>GET</code></td><td><code>/api/ready</code></td><td>Readiness check koneksi Prisma ke database Supabase (<code>SELECT 1</code>).</td></tr>
    <tr><td><code>GET</code></td><td><code>/api/frames</code></td><td>Mengambil seluruh katalog frame aktif beserta daftar <code>slots</code> terurut.</td></tr>
    <tr><td><code>GET</code></td><td><code>/api/frames/:id</code></td><td>Mengambil detail 1 frame aktif berdasarkan UUID.</td></tr>
    <tr><td><code>POST</code></td><td><code>/api/photos</code></td><td>Mengunggah hasil foto komposit ke S3 Storage (mendukung <code>Idempotency-Key</code>).</td></tr>
    <tr><td><code>POST</code></td><td><code>/api/share</code></td><td>Membuat token tautan berbagi QR untuk foto yang sudah tersimpan.</td></tr>
    <tr><td><code>GET</code></td><td><code>/api/share/:token</code></td><td>Mengambil metadata foto untuk halaman unduh QR (<code>/share/[token]</code>).</td></tr>
    <tr><td><code>GET</code></td><td><code>/api/media/:filename</code></td><td>Streaming aman file foto privat dari S3 Storage dengan validasi token akses.</td></tr>
    <tr><td><code>POST</code></td><td><code>/api/print</code></td><td>Mencatat &amp; memperbarui status antrean cetak 4R.</td></tr>
    <tr><td><code>GET</code></td><td><code>/api/bridge/current</code></td><td>Mengambil alamat DSLR Bridge aktif (Auto-Connect) jika laptop bridge sedang berjalan.</td></tr>
    <tr><td><code>POST</code></td><td><code>/api/bridge/register</code></td><td>Mendaftarkan / memperbarui heartbeat alamat DSLR Bridge dari laptop (divalidasi PIN operator).</td></tr>
    <tr><td><code>DELETE</code></td><td><code>/api/bridge/register</code></td><td>Menghapus pendaftaran DSLR Bridge saat launcher di laptop ditutup.</td></tr>
  </tbody>
</table>

---

## Katalog Frame (28 Aktif)

Seluruh frame aktif tersimpan di Supabase dengan aset master PNG + preview WebP di `frontend/public/frames/`:

<table width="100%">
  <thead>
    <tr>
      <th align="left" width="36%">Nama Frame</th>
      <th align="left" width="18%">Kategori</th>
      <th align="center" width="16%">Slot Foto</th>
      <th align="left" width="30%">Resolusi Master</th>
    </tr>
  </thead>
  <tbody>
    <tr><td><code>Tanpa Frame</code></td><td>Basic</td><td align="center">1</td><td>Polos (Native Kamera)</td></tr>
    <tr><td><code>Strawberry Shortcake</code></td><td>Cute</td><td align="center">6</td><td><code>4800 × 7200</code> (4R)</td></tr>
    <tr><td><code>Pointer Vintage Postage</code></td><td>Vintage</td><td align="center">8</td><td><code>4800 × 7200</code> (4R)</td></tr>
    <tr><td><code>Pointer Tomato Gingham</code></td><td>Cute</td><td align="center">8</td><td><code>4800 × 7200</code> (4R)</td></tr>
    <tr><td><code>Pointer Retro Paint</code></td><td>Creative</td><td align="center">4</td><td><code>4800 × 7200</code> (4R)</td></tr>
    <tr><td><code>Retro Teal Checker</code></td><td>Vintage</td><td align="center">8</td><td><code>4800 × 7200</code> (4R)</td></tr>
    <tr><td><code>Movie Ticket Pointer</code></td><td>Vintage</td><td align="center">8</td><td><code>4800 × 7200</code> (4R)</td></tr>
    <tr><td><code>Newspaper Collage</code></td><td>Aesthetic</td><td align="center">6</td><td><code>4167 × 6250</code> (4R)</td></tr>
    <tr><td><code>Purple Vintage Friends</code></td><td>Vintage</td><td align="center">6</td><td><code>4167 × 6250</code> (4R)</td></tr>
    <tr><td><code>Chrome Subway</code></td><td>Aesthetic</td><td align="center">6</td><td><code>4167 × 6250</code> (4R)</td></tr>
    <tr><td><code>Dongker</code></td><td>Aesthetic</td><td align="center">6</td><td><code>4167 × 6250</code> (4R)</td></tr>
    <tr><td><code>Panasea Rumahsakit</code></td><td>Creative</td><td align="center">6</td><td><code>4167 × 6250</code> (4R)</td></tr>
    <tr><td><code>Spiderman</code></td><td>Party</td><td align="center">6</td><td><code>4112 × 6168</code> (4R)</td></tr>
    <tr><td><code>Snap On Top</code></td><td>Creative</td><td align="center">6</td><td><code>4096 × 6144</code> (4R)</td></tr>
    <tr><td><code>Pointer Colorful</code></td><td>Cute</td><td align="center">6</td><td><code>4096 × 6144</code> (4R)</td></tr>
    <tr><td><code>Sore Vintage</code></td><td>Vintage</td><td align="center">4</td><td><code>4096 × 6144</code> (4R)</td></tr>
    <tr><td><code>Arcade Machine</code></td><td>Party</td><td align="center">6</td><td><code>4096 × 6144</code> (4R)</td></tr>
    <tr><td><code>Pointer Folder</code></td><td>Creative</td><td align="center">6</td><td><code>2944 × 4416</code> (4R)</td></tr>
    <tr><td><code>Pointer Newspaper</code></td><td>Creative</td><td align="center">3</td><td><code>2169 × 3254</code> (4R)</td></tr>
    <tr><td><code>Cinema Premiere</code></td><td>Vintage</td><td align="center">6</td><td><code>2046 × 3072</code> (4R)</td></tr>
    <tr><td><code>Jejak Kebersamaan</code></td><td>Vintage</td><td align="center">4</td><td><code>2046 × 3072</code> (4R)</td></tr>
    <tr><td><code>OMG Checkerboard</code></td><td>Cute</td><td align="center">6</td><td><code>2046 × 3072</code> (4R)</td></tr>
    <tr><td><code>Pointer Striped</code></td><td>Creative</td><td align="center">6</td><td><code>2046 × 3072</code> (4R)</td></tr>
    <tr><td><code>Kirby Sparkle</code></td><td>Cute</td><td align="center">3</td><td><code>1024 × 1536</code> (4R)</td></tr>
    <tr><td><code>Pointer Red Collage</code></td><td>Creative</td><td align="center">7</td><td><code>1024 × 1536</code> (4R)</td></tr>
    <tr><td><code>Pointer Green Nusantara</code></td><td>Creative</td><td align="center">6</td><td><code>1024 × 1536</code> (4R)</td></tr>
    <tr><td><code>Innovation 4 Force Split</code></td><td>Event</td><td align="center">1</td><td><code>1728 × 3072</code> (9:16)</td></tr>
    <tr><td><code>Innovation 4 Force World</code></td><td>Event</td><td align="center">1</td><td><code>1728 × 3072</code> (9:16)</td></tr>
  </tbody>
</table>

---

## Panduan Menambah Frame Baru

Untuk menambahkan bingkai custom baru agar tampil tajam di unduhan HD dan presisi saat cetak 4R:

1. **Siapkan File Master PNG**:
   - Format **PNG RGBA** dengan seluruh area lubang foto **transparan penuh (`alpha = 0`)**.
   - Gunakan rasio **4R portrait (`2:3`)** dengan resolusi minimal `2048 × 3072` (direkomendasikan `4096 × 6144` atau `4800 × 7200`).
2. **Simpan Aset & Buat Preview WebP**:
   - Letakkan file master di `frontend/public/frames/<Nama Frame>.png`.
   - Buat versi thumbnail ringan `frontend/public/frames/<Nama Frame>-preview.webp` (lebar `800px`, kualitas `85`) agar katalog frame cepat dimuat.
3. **Daftarkan ke Supabase & `seed.js`**:
   - Masukkan data frame beserta koordinat normalisasi slot (`0–1` untuk `x`, `y`, `width`, `height`, ditambah *micro-bleed* ~3–4 px agar tidak ada celah tepi) ke tabel `frames` & `frame_slots` di Supabase serta ke `backend/prisma/seed.js`.
4. **Push ke GitHub**:
   - Commit dan push aset baru ke branch `main`; Vercel akan otomatis men-deploy file gambar baru tersebut.

---

## Instalasi & Menjalankan Lokal

### Prasyarat
- **Node.js** `v20+` (disarankan `v24` untuk tes TypeScript native) dan **npm** `v10+`
- **Supabase PostgreSQL** & bucket **S3-Compatible Storage** (Backblaze B2 / Cloudflare R2)
- **Webcam** laptop atau kamera USB eksternal

### Menjalankan Aplikasi (1 Terminal Terpadu)
Karena frontend dan REST API Express sudah terpadu di `frontend/`, cukup jalankan dari satu folder:

```bash
git clone https://github.com/tegokkk/PHOTOBOOTH1.git
cd PHOTOBOOTH1/frontend
npm install
cp .env.example .env
```

Isi konfigurasi di `frontend/.env` (pastikan `NEXT_PUBLIC_API_URL` dikosongkan untuk mode *same-origin*), sinkronkan skema Prisma ke Supabase (gunakan **Session Pooler port `5432`**), lalu jalankan:

```bash
npx prisma db push
npm run dev
```

Aplikasi dan seluruh endpoint `/api/*` siap diakses di **[http://localhost:3000](http://localhost:3000)**.

---

## Variabel Lingkungan

Semua variabel lingkungan dikonfigurasi di `frontend/.env` (lokal) atau **Vercel → Project Settings → Environment Variables** (produksi):

<table width="100%">
  <thead>
    <tr>
      <th align="left" width="28%">Variabel</th>
      <th align="left" width="44%">Keterangan</th>
      <th align="left" width="28%">Contoh / Default</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>DATABASE_URL</code></td>
      <td>Connection string <strong>Supabase Transaction Pooler</strong> (port <code>6543</code>) untuk runtime Vercel. Gunakan port <code>5432</code> (Session Pooler) saat menjalankan <code>prisma db push</code>.</td>
      <td><code>postgresql://postgres.REF:PASS@aws-0-...pooler.supabase.com:6543/postgres?pgbouncer=true</code></td>
    </tr>
    <tr>
      <td><code>PRISMA_PGBOUNCER</code></td>
      <td>Mengaktifkan mode PgBouncer untuk koneksi serverless Prisma.</td>
      <td><code>true</code></td>
    </tr>
    <tr>
      <td><code>STORAGE_ENDPOINT</code></td>
      <td>Endpoint S3 Cloud Storage (Backblaze B2 / Cloudflare R2).</td>
      <td><code>https://s3.us-east-005.backblazeb2.com</code></td>
    </tr>
    <tr>
      <td><code>R2_ACCESS_KEY_ID</code></td>
      <td>Access Key ID untuk S3-compatible bucket.</td>
      <td><code>005a...</code></td>
    </tr>
    <tr>
      <td><code>R2_SECRET_ACCESS_KEY</code></td>
      <td>Secret Access Key untuk S3-compatible bucket.</td>
      <td><code>K005...</code></td>
    </tr>
    <tr>
      <td><code>R2_BUCKET_NAME</code></td>
      <td>Nama bucket penyimpanan foto tamu.</td>
      <td><code>photobooth-photo</code></td>
    </tr>
    <tr>
      <td><code>JWT_SECRET</code></td>
      <td>Kunci rahasia enkripsi token (minimal 32 karakter acak).</td>
      <td><code>32+ random hex chars</code></td>
    </tr>
    <tr>
      <td><code>NEXT_PUBLIC_OPERATOR_PIN</code></td>
      <td>Token/PIN pembukaan sesi foto 6 menit di layar landing.</td>
      <td><em>Dikonfigurasi di <code>.env</code></em></td>
    </tr>
    <tr>
      <td><code>NEXT_PUBLIC_API_URL</code></td>
      <td><strong>Kosongkan / hapus</strong> untuk deploy terpadu 1 project (<em>same-origin</em>).</td>
      <td><code>""</code> <em>(kosong)</em></td>
    </tr>
    <tr>
      <td><code>NEXT_PUBLIC_PRINT_BRIDGE_URL</code></td>
      <td>Endpoint Print Bridge lokal (opsional; kosong = dialog print browser).</td>
      <td><code>""</code> <em>(opsional)</em></td>
    </tr>
    <tr>
      <td><code>NEXT_PUBLIC_DSLR_BRIDGE_URL</code></td>
      <td>Endpoint DSLR Bridge manual (opsional; kosong = Auto-Connect atau kamera bawaan iPad).</td>
      <td><code>""</code> <em>(opsional)</em></td>
    </tr>
    <tr>
      <td><code>TRUST_PROXY</code></td>
      <td>Jumlah hop proxy untuk akurasi rate-limit IP di belakang Vercel Edge.</td>
      <td><code>1</code></td>
    </tr>
    <tr>
      <td><code>GUEST_PHOTO_RETENTION_HOURS</code></td>
      <td>Masa simpan foto tamu sebelum dibersihkan otomatis.</td>
      <td><code>168</code> <em>(7 hari)</em></td>
    </tr>
  </tbody>
</table>

---

## Panduan Deployment (Vercel + Supabase)

1. Hubungkan repositori GitHub ke **Vercel** dan atur **Root Directory** ke `frontend` (**Framework Preset**: `Next.js`, **Build Command**: default `npm run build` yang otomatis menjalankan `prisma generate && next build`).
2. Masukkan seluruh variabel dari tabel [Variabel Lingkungan](#variabel-lingkungan) di atas ke **Project Settings → Environment Variables** (pastikan `NEXT_PUBLIC_API_URL` tidak diisi).
3. Jalankan sinkronisasi skema Prisma dari lokal memakai **Supabase Session Pooler (port `5432`, mendukung IPv4)**:
   ```bash
   cd frontend
   npx prisma db push
   ```
4. Verifikasi endpoint produksi setelah deploy selesai:

<table width="100%">
  <thead>
    <tr>
      <th align="left" width="42%">Endpoint</th>
      <th align="left" width="58%">Hasil yang Diharapkan</th>
    </tr>
  </thead>
  <tbody>
    <tr><td><code>https://photobooth1-swart.vercel.app/</code></td><td>Halaman utama kiosk Pointer Photobooth</td></tr>
    <tr><td><code>https://photobooth1-swart.vercel.app/api/health</code></td><td><code>200 OK</code> &mdash; <code>{"status": "ok"}</code></td></tr>
    <tr><td><code>https://photobooth1-swart.vercel.app/api/ready</code></td><td><code>200 OK</code> &mdash; <code>{"status": "ready"}</code> (koneksi Supabase aktif)</td></tr>
    <tr><td><code>https://photobooth1-swart.vercel.app/api/frames</code></td><td><code>200 OK</code> &mdash; daftar 28 katalog frame aktif</td></tr>
  </tbody>
</table>

---

## DSLR Bridge Auto-Connect (iPad + DSLR + Laptop)

Setup profesional untuk menggunakan **iPad sebagai layar sentuh pelanggan**, **DSLR sebagai kamera utama**, dan **Laptop sebagai jembatan USB terpadu** ke **DSLR + Printer 4R** — **tanpa perlu menyalin link ke iPad dan tetap 100% bisa dipakai tanpa DSLR/Laptop**:

- **Tanpa Laptop (Default):** Langsung buka web di iPad → kamera memakai kamera bawaan iPad dan cetak memakai dialog browser/AirPrint seperti biasa.
- **Mode LAN Lokal (Direkomendasikan — 20–25 FPS Tanpa Delay!):**
  1. Sambungkan kamera Canon (buka **Canon EOS Utility 3** → *Remote Shooting* → *Live View shoot.*) dan Printer 4R USB (*Default Printer* Windows) ke laptop.
  2. Klik 2x **`start-booth-local.bat`** dari Windows File Explorer pada laptop (`1` → `1`).
  3. Buka alamat LAN yang tampil (misalnya `http://192.168.x.x:3000`) di Safari **iPad** → Live View langsung 20–25 FPS mulus lewat Wi-Fi lokal, foto asli DSLR, Auto-Print USB otomatis, dan QR tetap tersimpan ke cloud.
- **Mode Vercel + Tunnel (`start-dslr-bridge.bat`):**
  1. Klik 2x **`start-dslr-bridge.bat`** di laptop → buka `https://photobooth1-swart.vercel.app` di iPad (Auto-Connect tanpa copas link).
- **Pengaturan Operator (Opsional):** Di layar awal, klik **Mulai Sesi Foto** → masukkan PIN operator → klik **Pengaturan Kamera & DSLR Bridge** untuk memaksa mode kamera, tes koneksi, atau mengatur opsi *mirror*.

Panduan lengkap tersedia di [docs/DSLR_BRIDGE_SETUP.md](docs/DSLR_BRIDGE_SETUP.md).

---

## Print Bridge & Cetak 4R

- **Standar Media 4R**: Seluruh bingkai ditempatkan pada lembar portrait **4 × 6 inci** (`101,6 × 152,4 mm`) dengan raster **`1200 × 1800` px @ 300 DPI** (mendukung 1–3 salinan dan opsi strip kembar).
- **Browser Print (Default)**: Pilih kertas **4 × 6 inci / 4R**, **skala 100%**, **margin 0**, dan nonaktifkan header/footer browser.
- **Print Bridge (Opsional)**: Untuk cetak fisik otomatis tanpa dialog browser, jalankan bridge lokal pada perangkat kiosk lalu isi `NEXT_PUBLIC_PRINT_BRIDGE_URL`. Detail payload tersedia di [docs/PRINT_BRIDGE.md](docs/PRINT_BRIDGE.md).

---

## Keamanan & Privasi

- **Privasi Media Tamu**: Foto disimpan privat di bucket S3-compatible dan diakses melalui `/api/media/:key` menggunakan *guest access token* terenkripsi.
- **Proteksi Idempotency**: Upload foto dan pembuatan tautan QR menggunakan header `Idempotency-Key` untuk mencegah duplikasi saat koneksi lambat.
- **Retensi Otomatis**: Skrip `npm run photos:cleanup` di `backend/` membersihkan foto tamu yang melewati batas `GUEST_PHOTO_RETENTION_HOURS`.
- **Mode Kiosk**: Disarankan menjalankan browser dalam mode *Full Screen Kiosk* dengan HTTPS agar izin kamera selalu aktif.

---

## Daftar Perintah

<table width="100%">
  <thead>
    <tr>
      <th align="left" width="16%">Folder</th>
      <th align="left" width="42%">Perintah</th>
      <th align="left" width="42%">Deskripsi</th>
    </tr>
  </thead>
  <tbody>
    <tr><td><code>frontend/</code></td><td><code>npm run dev</code></td><td>Menjalankan Next.js + Express API secara lokal (Turbopack)</td></tr>
    <tr><td><code>frontend/</code></td><td><code>npm run build</code></td><td>Generate Prisma Client dan membuat build produksi teroptimasi</td></tr>
    <tr><td><code>frontend/</code></td><td><code>npm start</code></td><td>Menjalankan server produksi hasil build</td></tr>
    <tr><td><code>frontend/</code></td><td><code>npm run lint</code></td><td>Memeriksa standar kode dengan ESLint</td></tr>
    <tr><td><code>frontend/</code></td><td><code>npx prisma db push</code></td><td>Sinkronisasi skema Prisma ke Supabase (pakai port <code>5432</code>)</td></tr>
    <tr><td><code>frontend/</code></td><td><code>node --test src/lib/dslrBridge.test.mjs src/store/useAppStore.test.mjs src/lib/print4R.test.mjs</code></td><td>Menjalankan automated test DSLR bridge, alur sesi/retake, &amp; geometri cetak 4R</td></tr>
    <tr><td><code>root/</code></td><td><code>start-booth-local.bat</code></td><td>Menjalankan Web + DSLR + Auto-Print USB di Wi-Fi lokal (20–25 FPS tanpa delay)</td></tr>
    <tr><td><code>root/</code></td><td><code>start-dslr-bridge.bat</code></td><td>Menjalankan launcher Auto-Connect DSLR Bridge + HTTPS tunnel untuk web Vercel</td></tr>
    <tr><td><code>backend/</code></td><td><code>node prisma/seed.js</code></td><td>Mengisi ulang katalog frame &amp; slot ke database</td></tr>
    <tr><td><code>backend/</code></td><td><code>npm run photos:cleanup</code></td><td>Menghapus foto tamu yang melewati masa retensi</td></tr>
  </tbody>
</table>

---

## Troubleshooting Operasional

<table width="100%">
  <thead>
    <tr>
      <th align="left" width="34%">Kendala</th>
      <th align="left" width="66%">Solusi Cepat</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><code>prisma db push</code> gagal (<code>P1001: Can't reach database server</code>)</td>
      <td>Direct Connection Supabase (<code>db.*.supabase.co</code>) bersifat IPv6-only. Gunakan <strong>Session Pooler URL (port <code>5432</code>)</strong> yang mendukung IPv4 saat menjalankan migrasi/push dari lokal.</td>
    </tr>
    <tr>
      <td>Kamera tidak muncul / izin ditolak</td>
      <td>Pastikan aplikasi diakses melalui <strong>HTTPS</strong> (atau <code>localhost</code> saat development), aktifkan izin kamera di browser, dan tutup aplikasi lain yang sedang memakai webcam.</td>
    </tr>
    <tr>
      <td>Hasil cetak 4R terpotong atau ada margin putih</td>
      <td>Pada dialog cetak browser, pilih ukuran kertas <strong>4 &times; 6 inci / 4R</strong>, atur skala ke <strong>100%</strong>, <strong>Margin: None (0)</strong>, dan matikan opsi <em>Headers and Footers</em>.</td>
    </tr>
    <tr>
      <td>Frame baru tampil ikon gambar pecah (<code>404</code>)</td>
      <td>Pastikan file <code>.png</code> dan <code>-preview.webp</code> di <code>frontend/public/frames/</code> sudah di-push ke <code>main</code> dan status deployment terbaru di Vercel Dashboard sudah <strong>Ready</strong>, lalu lakukan hard-refresh (<code>Ctrl + Shift + R</code>).</td>
    </tr>
    <tr>
      <td>DSLR Bridge terputus atau laptop mati saat acara</td>
      <td>Pada mode default (<strong>Otomatis</strong>), iPad akan otomatis beralih kembali ke kamera bawaan perangkat. Pada mode <strong>Wajib DSLR</strong>, tekan tombol <em>Pakai Kamera Perangkat</em> di layar kamera atau jalankan ulang <code>start-dslr-bridge.bat</code> di laptop.</td>
    </tr>
  </tbody>
</table>

---

## Riwayat Pembaruan

<table width="100%">
  <thead>
    <tr>
      <th align="left" width="22%">Tanggal</th>
      <th align="left" width="78%">Ringkasan Perubahan</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td><strong>15 Des 2026</strong></td>
      <td>
        Penambahan <strong>4 frame baru HD 4R (<code>4800 × 7200</code>)</strong> — total <strong>28 frame aktif</strong>: <code>Strawberry Shortcake</code> (6 slot, Cute), <code>Pointer Vintage Postage</code> (8 slot, Vintage), <code>Pointer Tomato Gingham</code> (8 slot, Cute), dan <code>Pointer Retro Paint</code> (4 slot, Creative, dikonversi presisi ke rasio 4R <code>2:3</code>).
      </td>
    </tr>
    <tr>
      <td><strong>13 Des 2026</strong></td>
      <td>
        Penambahan <strong>Unified Booth Bridge Auto-Connect</strong> (iPad touchscreen + Laptop USB bridge terpadu untuk <strong>DSLR</strong> via <code>digiCamControl</code> / <code>gPhoto2</code> / <code>mock</code> sekaligus <strong>Auto-Print 4R</strong> ke Printer USB Windows/CUPS + arsip <code>prints/</code>) melalui endpoint <code>/api/bridge/*</code> dan launcher 1-klik <code>start-dslr-bridge.bat</code> (Cloudflare HTTPS Tunnel + auto-register + heartbeat), modal <strong>Pengaturan Kamera Operator</strong> ber-PIN, serta jaminan <strong>fallback otomatis</strong> ke kamera iPad &amp; Browser Print saat tanpa laptop.
      </td>
    </tr>
    <tr>
      <td><strong>1–7 Des 2026</strong></td>
      <td>
        Ekspansi katalog menjadi <strong>24 frame aktif</strong> (termasuk <code>Retro Teal Checker</code> &amp; <code>Movie Ticket Pointer</code> <code>4800 × 7200</code> 8 slot hasil redesain FigCraft); standarisasi 4R <code>Pointer Newspaper</code> (<code>2169 × 3254</code>); perbaikan <strong>Compositor 1:1 Native HD</strong> + unduhan <code>Blob</code> lossless; orientasi <strong>Printer Top-Down</strong> (foto keluar dari atas ke bawah); pembaruan screenshot &amp; dokumentasi.
      </td>
    </tr>
    <tr>
      <td><strong>30 Nov 2026</strong></td>
      <td>
        Penyatuan deploy menjadi <strong>1 project Vercel</strong> (<code>Root Directory: frontend</code>); migrasi database ke <strong>Supabase PostgreSQL</strong>; pembersihan 10 frame lama tanpa aset; penambahan <strong>timer sesi otomatis 6 menit</strong> di <code>BoothHeader</code>; penyederhanaan alur dengan menghapus dashboard <code>/admin</code> dan popup idle lama.
      </td>
    </tr>
    <tr>
      <td><strong>17 Nov 2026</strong></td>
      <td>
        Identitas antarmuka biru elektrik &amp; aksen lime; tahap pemeriksaan foto dengan retake per kolom; cetak tetap 4R (termasuk salinan &amp; strip kembar); penambahan tes regresi sesi dan geometri cetak.
      </td>
    </tr>
  </tbody>
</table>

---

## Hak Kekayaan Intelektual (HKI) & Lisensi

Karya perangkat lunak **POINTER PHOTOBOOTH** telah dicatatkan secara resmi pada **Kementerian Hukum Republik Indonesia — Direktorat Jenderal Kekayaan Intelektual (DJKI)** berdasarkan **Undang-Undang Nomor 28 Tahun 2014 tentang Hak Cipta**.

<table width="100%">
  <tbody>
    <tr>
      <th align="left" width="34%">Nomor Pencatatan</th>
      <td align="left" width="66%"><strong><code>001684039</code></strong></td>
    </tr>
    <tr>
      <th align="left">Nomor &amp; Tanggal Permohonan</th>
      <td align="left"><code>EC002026262450</code> &mdash; 8 Desember 2026</td>
    </tr>
    <tr>
      <th align="left">Jenis Ciptaan</th>
      <td align="left">Program Komputer</td>
    </tr>
    <tr>
      <th align="left">Judul Ciptaan</th>
      <td align="left"><em>POINTER PHOTOBOOTH: aplikasi photobooth berbasis web untuk event, dengan pilihan frame, foto ulang per slot, cetak 4R, dan berbagi hasil via QR code.</em></td>
    </tr>
    <tr>
      <th align="left">Pencipta &amp; Pemegang Hak Cipta</th>
      <td align="left"><strong>Tego Saputra</strong> (<a href="https://github.com/tegokkk">@tegokkk</a>) &mdash; Indonesia</td>
    </tr>
    <tr>
      <th align="left">Tanggal &amp; Tempat Diumumkan</th>
      <td align="left">8 Desember 2026, di Kota Bandar Lampung</td>
    </tr>
    <tr>
      <th align="left">Jangka Waktu Pelindungan</th>
      <td align="left">Berlaku selama <strong>50 (lima puluh) tahun</strong> sejak ciptaan pertama kali diumumkan</td>
    </tr>
    <tr>
      <th align="left">Dokumen Resmi</th>
      <td align="left"><a href="./docs/hki/surat-pencatatan-ciptaan-001684039.pdf"><strong>Surat Pencatatan Ciptaan — DJKI (PDF)</strong></a></td>
    </tr>
  </tbody>
</table>

- **Hak Cipta © 2026 Tego Saputra — All Rights Reserved.** Lihat berkas [LICENSE](./LICENSE) untuk ketentuan lengkap.
- Dilarang memperbanyak, memodifikasi, mendistribusikan, atau menggunakan kode sumber maupun aset proyek ini untuk keperluan komersial maupun non-komersial tanpa izin tertulis dari Pemegang Hak Cipta.
