# Panduan Mode DSLR Bridge (iPad + DSLR + Laptop)

Website Pointer Booth mendukung **2 sumber kamera** secara fleksibel:
1. **Tanpa DSLR (Default):** Langsung memakai kamera bawaan iPad/laptop seperti biasa — **tidak perlu pengaturan apa pun**.
2. **Dengan DSLR Bridge:** iPad menjadi layar sentuh pelanggan, sedangkan Laptop menjadi jembatan USB ke kamera DSLR (+ Printer).

---

## Arsitektur

```text
[ iPad Gen 11 (Safari / PWA) ]
            ↕ Wi-Fi Lokal
[ Laptop (dslr-bridge-server.mjs) ]
   ├── Kabel USB ──► Kamera DSLR (Live View + Shutter + Foto Full-Res)
   └── Kabel USB ──► Printer Foto (opsional via Print Bridge)
```

---

## Cara Mengaktifkan di iPad (Tanpa Edit Kode)

1. Di layar awal (*Landing Screen*), tekan **Mulai Sesi Foto**.
2. Masukkan **PIN Operator** seperti biasa.
3. Setelah PIN benar, akan muncul tombol **Pengaturan Kamera & DSLR Bridge** di bawah tombol *Buka Sesi*.
4. Di dalam modal pengaturan:
   - **Mode Sumber Kamera:**
     - **Otomatis (Direkomendasikan):** Memakai DSLR jika laptop bridge aktif; jika mati/tidak dicolok, otomatis kembali memakai kamera iPad.
     - **Kamera Perangkat (iPad / Webcam):** Selalu memakai kamera bawaan iPad.
     - **Wajib DSLR Bridge:** Selalu menghubungkan ke DSLR (tetap menyediakan tombol cadangan *Pakai Kamera Perangkat* jika kabel terputus).
   - **Alamat DSLR Bridge (Laptop):** Masukkan alamat LAN yang tampil saat menjalankan bridge di laptop, misalnya `http://192.168.1.50:4123`.
   - Tekan **Tes Koneksi** untuk memastikan DSLR terdeteksi, lalu klik **Simpan Pengaturan**.

> **Tips:** Jika ingin kembali memakai kamera iPad saja tanpa DSLR, cukup pilih **Kamera Perangkat** atau tekan **Reset Default** di modal pengaturan.

---

## Cara Menjalankan Bridge di Laptop

### Cara Termudah (Klik 2x — Tanpa Ketik Perintah)
Klik 2x file **`start-dslr-bridge.bat`** di folder utama project pada laptop Windows:
1. Pilih `1` (DSLR Asli via digiCamControl) atau `2` (Mode Simulasi/Tes).
2. Jika diminta install `cloudflared` (untuk membuat link `https://` agar bisa tersambung dari web Vercel di iPad), ketik `Y` lalu Enter.
3. Salin alamat **`https://xxxx.trycloudflare.com`** yang muncul di layar, lalu masukkan ke menu **Pengaturan Kamera & DSLR Bridge** di iPad.

### 1. Mode Simulasi (Manual via Terminal)
Jalankan di terminal laptop (PowerShell):
```powershell
$env:DSLR_DRIVER="mock"; node scripts/dslr-bridge-server.mjs
```
Server akan menampilkan alamat LAN (contoh: `http://192.168.1.50:4123`). Masukkan alamat tersebut di pengaturan kamera pada iPad (pastikan iPad & laptop di Wi-Fi yang sama).

### 2. Mode DSLR Asli di Windows (via digiCamControl — Gratis)
Mendukung Canon, Nikon, Sony, dan berbagai DSLR USB Tethering:
1. Install **digiCamControl** di laptop Windows.
2. Sambungkan DSLR ke laptop via kabel USB data dan nyalakan DSLR.
3. Di digiCamControl, buka **File → Settings → Webserver** → centang **Use Webserver** (default port `5513`) → restart digiCamControl.
4. Aktifkan jendela **Live View** di digiCamControl.
5. Jalankan bridge di PowerShell:
```powershell
$env:DSLR_DRIVER="digicamcontrol"
$env:DIGICAM_OUTPUT_DIR="C:\Users\NAMA_USER\Pictures\digiCamControl\Session1"
node scripts/dslr-bridge-server.mjs
```
*(Ganti `DIGICAM_OUTPUT_DIR` sesuai folder penyimpanan sesi digiCamControl agar foto yang dikirim ke iPad beresolusi penuh).*

### 3. Mode DSLR di Linux / macOS / Raspberry Pi (via gPhoto2)
```bash
DSLR_DRIVER=gphoto2 node scripts/dslr-bridge-server.mjs
```

---

## Catatan Penting HTTPS vs HTTP di Safari iPad
- Jika website dibuka lewat **jaringan lokal (`http://...`)**, iPad bisa langsung terhubung ke `http://<IP-LAPTOP>:4123`.
- Jika website dibuka lewat **domain produksi (`https://...` seperti Vercel)**, Safari iPad akan memblokir koneksi ke alamat `http://` biasa (*Mixed Content*). Solusinya:
  - Jalankan website & bridge di jaringan lokal saat event, **atau**
  - Bungkus port `4123` laptop dengan tunnel HTTPS lokal (misalnya Cloudflare Quick Tunnel `cloudflared tunnel --url http://localhost:4123` atau sertifikat lokal).
