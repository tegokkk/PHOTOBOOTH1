# Panduan Unified Booth Bridge (DSLR + Auto-Print 4R)

Website Pointer Booth mendukung **semua kombinasi setup** secara otomatis lewat **1 launcher di laptop (`start-dslr-bridge.bat`)**:

1. **iPad Saja (Laptop mati):** Kamera pakai iPad, cetak pakai AirPrint/Browser Print.
2. **iPad + DSLR + Printer USB (Full Komersial):** Klik 2x `start-dslr-bridge.bat` → pilih `1` (DSLR Asli) + `1` (Printer Default Windows) → **iPad otomatis terhubung ke DSLR & cetak otomatis 4R tanpa popup & tanpa copas link!**
3. **iPad (Kamera iPad) + Printer USB di Laptop:** Klik 2x `start-dslr-bridge.bat` → pilih `3` (Tanpa DSLR) + `1` (Printer Default Windows) → foto pakai kamera iPad, cetak langsung otomatis ke printer USB di laptop!
4. **Mode Simulasi (Tes Hari Ini Tanpa DSLR & Printer):** Pilih `2` (Simulasi DSLR) + `2` (Simulasi Print) → hasil cetak 4R otomatis tersimpan ke folder `prints/` di laptop.

---

## Alur Harian Operator (Pilih 1 dari 2 Launcher di Laptop)

### A. Mode LAN Lokal — **PALING DIREKOMENDASIKAN (20–25 FPS, Tanpa Delay!)**
Ideal untuk acara dengan **Canon EOS R100 + Printer USB EPSON L3210 + iPad** pada Wi-Fi lokal yang sama (video Live View tidak memutar ke tunnel luar negeri, langsung lewat Wi-Fi 30 cm!):
1. Sambungkan **Canon EOS R100** (buka **Canon EOS Utility 3** → *Remote Shooting* → *Live View shoot.*) dan **Printer USB** (*Default Printer* Windows) ke laptop.
2. Di **Windows File Explorer**, klik 2x **`start-booth-local.bat`** → tekan Enter (`1` Canon EOS Utility 3) → tekan Enter (`1` Printer Default Windows).
3. Di **Safari iPad**, buka alamat LAN yang tampil di layar laptop (misalnya **`http://192.168.18.12:3000`**).
4. Live View langsung **20–25 FPS mulus tanpa delay**, foto 24 MP asli R100, Auto-Print 4R ke EPSON USB otomatis, dan QR Download tetap upload ke cloud!

### B. Mode Vercel + Tunnel (`start-dslr-bridge.bat`)
Jika tetap ingin membuka alamat `https://photobooth1-swart.vercel.app` di iPad:
1. Buka **Canon EOS Utility 3** → *Remote Shooting* → *Live View shoot.*.
2. Klik 2x **`start-dslr-bridge.bat`** → pilih kamera & printer → buka `https://photobooth1-swart.vercel.app` di iPad.
   - Layar kamera otomatis menampilkan *Live View* & jepret DSLR.
   - Dialog **Pratinjau & Cetak** otomatis menampilkan badge hijau **Auto-Print Laptop Aktif** — klik **Cetak 4R** langsung tercetak di printer laptop tanpa popup!
   - Setiap cetakan juga otomatis diarsipkan di folder `prints/` di laptop sebagai cadangan.

---

## Catatan Pengaturan Printer Windows
- Pastikan printer foto (DNP / HiTi / Epson / Canon Selphy) sudah di-set sebagai **Default Printer** di Windows (atau isi env `PRINTER_NAME="Nama Printer"` jika ingin memilih printer tertentu).
- Atur *Printing Preferences* printer ke kertas **4×6 inch / 4R** dan aktifkan **Borderless** jika didukung.
- Jika saat cetak terjadi error (kertas habis / printer offline), dialog di iPad menampilkan tombol **Coba Cetak Lagi** (aman dari cetak ganda berkat *idempotency* `jobId`) dan tombol darurat **Cetak via Browser**.
