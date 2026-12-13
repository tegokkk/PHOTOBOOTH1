# Panduan Mode DSLR Bridge Auto-Connect (iPad + DSLR + Laptop)

Website Pointer Booth mendukung **2 mode kamera otomatis**:
1. **Tanpa DSLR (Laptop mati):** Buka web seperti biasa di iPad → langsung memakai kamera bawaan iPad.
2. **Dengan DSLR (Laptop menyala):** Klik 2x `start-dslr-bridge.bat` di laptop → **iPad otomatis terhubung ke DSLR tanpa perlu copas link apa pun!**

---

## Alur Harian Operator (Super Simpel)

### A. Pakai DSLR + Laptop + iPad
1. Sambungkan kamera DSLR ke laptop via kabel USB (+ buka **digiCamControl** & nyalakan Webserver jika pakai DSLR asli).
2. Di laptop Windows, buka folder project lewat **File Explorer** lalu klik 2x **`start-dslr-bridge.bat`**.
3. Pilih **`1`** (DSLR Asli) atau **`2`** (Mode Simulasi/Tes).
4. Tunggu 3–5 detik sampai muncul tulisan:
   `SIAP DIPAKAI! iPad OTOMATIS TERHUBUNG KE DSLR LAPTOP`
5. Di **iPad**, cukup buka `https://photobooth1-swart.vercel.app` seperti biasa — pelanggan tinggal foto tanpa setting apa-apa!

### B. Pakai iPad Saja (Tanpa DSLR)
- Tidak perlu menjalankan `start-dslr-bridge.bat`.
- Buka `https://photobooth1-swart.vercel.app` di iPad → otomatis langsung memakai kamera bawaan iPad.

---

## Pengaturan Kamera Lanjutan (Opsional)
Jika suatu saat operator ingin memaksa pakai kamera iPad saja atau mengubah pengaturan *mirror* DSLR:
1. Di layar awal (*Landing Screen*), tekan **Mulai Sesi Foto**.
2. Masukkan **PIN Operator**.
3. Tekan tombol biru **Pengaturan Kamera & DSLR Bridge** di bawah tombol *Buka Sesi*.
