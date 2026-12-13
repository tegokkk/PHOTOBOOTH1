# Panduan Unified Booth Bridge (DSLR + Auto-Print 4R)

Website Pointer Booth mendukung **semua kombinasi setup** secara otomatis lewat **1 launcher di laptop (`start-dslr-bridge.bat`)**:

1. **iPad Saja (Laptop mati):** Kamera pakai iPad, cetak pakai AirPrint/Browser Print.
2. **iPad + DSLR + Printer USB (Full Komersial):** Klik 2x `start-dslr-bridge.bat` → pilih `1` (DSLR Asli) + `1` (Printer Default Windows) → **iPad otomatis terhubung ke DSLR & cetak otomatis 4R tanpa popup & tanpa copas link!**
3. **iPad (Kamera iPad) + Printer USB di Laptop:** Klik 2x `start-dslr-bridge.bat` → pilih `3` (Tanpa DSLR) + `1` (Printer Default Windows) → foto pakai kamera iPad, cetak langsung otomatis ke printer USB di laptop!
4. **Mode Simulasi (Tes Hari Ini Tanpa DSLR & Printer):** Pilih `2` (Simulasi DSLR) + `2` (Simulasi Print) → hasil cetak 4R otomatis tersimpan ke folder `prints/` di laptop.

---

## Alur Harian Operator (Super Simpel)

1. Sambungkan **DSLR** (buka **digiCamControl** → aktifkan Webserver & Live View) dan **Printer Foto 4R** (jadikan *Default Printer* di Windows) ke laptop via USB.
2. Di **Windows File Explorer**, masuk ke folder project lalu klik 2x **`start-dslr-bridge.bat`**.
3. Pilih mode kamera & printer → tunggu 3–5 detik sampai muncul:
   `SIAP DIPAKAI! iPad OTOMATIS TERHUBUNG KE LAPTOP BOOTH`
4. Di **iPad**, cukup buka `https://photobooth1-swart.vercel.app` seperti biasa!
   - Layar kamera otomatis menampilkan *Live View* & jepret DSLR.
   - Dialog **Pratinjau & Cetak** otomatis menampilkan badge hijau **Auto-Print Laptop Aktif** — klik **Cetak 4R** langsung tercetak di printer laptop tanpa popup!
   - Setiap cetakan juga otomatis diarsipkan di folder `prints/` di laptop sebagai cadangan.

---

## Catatan Pengaturan Printer Windows
- Pastikan printer foto (DNP / HiTi / Epson / Canon Selphy) sudah di-set sebagai **Default Printer** di Windows (atau isi env `PRINTER_NAME="Nama Printer"` jika ingin memilih printer tertentu).
- Atur *Printing Preferences* printer ke kertas **4×6 inch / 4R** dan aktifkan **Borderless** jika didukung.
- Jika saat cetak terjadi error (kertas habis / printer offline), dialog di iPad menampilkan tombol **Coba Cetak Lagi** (aman dari cetak ganda berkat *idempotency* `jobId`) dan tombol darurat **Cetak via Browser**.
