<div align="center">

<img src="./src/public/icon/128.png" alt="SakuMagang" height="96" />

# SakuMagang

**Favorite, Catatan, dan Status Lamar yang tersimpan lokal untuk [MagangHub](https://maganghub.kemnaker.go.id), tanpa pernah menyentuh kredensial SiapKerja.**

[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![Svelte](https://img.shields.io/badge/Svelte_5-FF3E00?style=flat-square&logo=svelte&logoColor=white)](https://svelte.dev)
[![WXT](https://img.shields.io/badge/WXT-MV3-0ea5e9?style=flat-square)](https://wxt.dev)
[![Node.js](https://img.shields.io/badge/Node.js->=20-3c873a?style=flat-square&logo=node.js&logoColor=white)](https://nodejs.org)
[![Chrome Web Store](https://img.shields.io/chrome-web-store/v/innmoppneghgcciphiddhlgaakoenppf?style=flat-square&logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/sakumagang/innmoppneghgcciphiddhlgaakoenppf)
[![License](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](LICENSE)

[Fitur](#fitur) · [Instalasi](#instalasi) · [Pengembangan](#pengembangan) · [Keamanan](#mengapa-ini-aman) · [Arsitektur](#arsitektur) · [Dokumentasi](#dokumentasi)

</div>

> [!IMPORTANT]
> **SakuMagang adalah proyek pihak ketiga independen.** **Tidak** berafiliasi,
> didukung, atau dibuat oleh **Kemnaker** maupun program MagangHub. Nama produk
> sengaja tidak diawali "MagangHub …" (bisa terbaca seperti produk
> Kemnaker; lihat ADR-0009).

Ekstensi browser yang menambahkan fitur shortlist dan pantauan yang tidak
ada di MagangHub. Bintangi Lowongan sambil browsing, tulis Catatan kenapa
Lowongan itu disimpan, lacak Status Lamar secara manual, dan refresh Kuota/Pelamar
secara live. Semuanya local-first, tanpa kredensial.

Proyek ini ada karena muncul situs "bantuan" pihak ketiga yang meminta password
SiapKerja asli. Situs itu menyerahkan kredensial pemerintah ke server tidak resmi.
Ekstensi ini adalah alternatif aman **by construction**, bukan sekadar janji.

## Fitur

- **Bintangi Lowongan** dari halaman daftar atau detail, disimpan lokal sebagai Favorite
- **Catatan**: catatan teks bebas per Favorite (alasan menyimpan); juga tampil di tooltip bintang
- **Status Lamar**: pelacak tahap manual dengan tahap Belum dilamar → Dilamar → Interview → Diterima / Ditolak  
  Selalu diisi pengguna; ekstensi tidak pernah mendeteksi status lamaran secara otomatis. Bisa diedit di popup dan lewat kartu tahap ("Lamaranku · catatan pribadi") di sidebar halaman detail
- **Status Kuota**: refresh Kuota/Pelamar live dari halaman detail publik, untuk satu Favorite atau sekaligus semua (dibatasi throttle, lewat offscreen document). Kuota penuh tetap bisa didaftarkan selama jendela pendaftaran Kemnaker terbuka. Perubahan ditandai badge di popup
- **Daftar Favorite di popup**: cari (termasuk Catatan), filter per Tahap (`Status Lamar`), urutkan (`Terbaru disimpan`, `Urgensi`, `Penyelenggara`, `Lokasi`, diingat per sesi), kelompokkan per Penyelenggara saat urutan kompatibel (bisa dilipat)
- **Arsip**: sembunyikan sementara Favorite di tab `Arsip` tanpa menghapus data (bisa dipulihkan lewat `Pulihkan` atau dihapus lewat `Hapus permanen`). Bintang di halaman MagangHub tetap terisi selama data masih tersimpan, dan Favorite terarsip dilewati oleh badge perubahan maupun refresh
- **Preset Filter Lowongan**: simpan pencarian/filter URL MagangHub (termasuk pencarian kata kunci) langsung dari tombol `Simpan filter` di halaman Lowongan atau dari tab `Filter` di popup, lalu terapkan/buka, ubah nama, perbarui dari tab aktif, atau hapus secara lokal tanpa menambah permission
- **Ekspor / impor** Favorite sebagai JSON, dengan migrasi skema
- **Indikator kesehatan injeksi**: saat markup MagangHub berubah dan injeksi gagal, popup memberi tahu, bukan gagal diam-diam

## Instalasi

Cara termudah: pasang langsung dari
[Chrome Web Store](https://chromewebstore.google.com/detail/sakumagang/innmoppneghgcciphiddhlgaakoenppf).
Update berikutnya masuk otomatis lewat Chrome. Sideload dan build dari sumber
tetap tersedia kalau kamu mau memverifikasi sendiri isi package.

### Opsi A: Chrome Web Store (disarankan)

1. Buka [listing SakuMagang di Chrome Web Store](https://chromewebstore.google.com/detail/sakumagang/innmoppneghgcciphiddhlgaakoenppf)
2. Klik **Add to Chrome** lalu konfirmasi **Add extension**
3. Kunjungi [`https://maganghub.kemnaker.go.id/magang-nasional/lowongan`](https://maganghub.kemnaker.go.id/magang-nasional/lowongan) lalu bintangi Lowongan, atau buka popup untuk mengelola Favorite

### Opsi B: Sideload rilis siap pakai

1. Buka [GitHub Release](https://github.com/ramaaudra/maganghub-extension/releases/latest) terbaru
2. Unduh `sakumagang-<version>-chrome.zip` (atau aset zip Chrome yang terlampir)
3. Ekstrak ke folder permanen (Chrome memuat dari folder itu; jangan dihapus setelah pasang)
4. Buka `chrome://extensions`
5. Aktifkan **Developer mode** (pojok kanan atas)
6. Klik **Load unpacked** dan pilih **folder hasil ekstrak** (yang berisi `manifest.json`)
7. Kunjungi [`https://maganghub.kemnaker.go.id/magang-nasional/lowongan`](https://maganghub.kemnaker.go.id/magang-nasional/lowongan) lalu bintangi Lowongan, atau buka popup untuk mengelola Favorite

Untuk update: unduh zip yang lebih baru, ganti isi folder ekstrak, lalu klik **Reload** pada kartu ekstensi.

### Opsi C: Build dari sumber

#### Prasyarat

- [Node.js](https://nodejs.org) LTS (20+)
- Browser berbasis Chromium (Chrome sebagai target utama)

#### Langkah

```sh
npm install
npm run build          # output unpacked → .output/chrome-mv3
# zip opsional:
npm run zip            # → .output/maganghub-extension-<version>-chrome.zip
```

1. Buka `chrome://extensions`
2. Aktifkan **Developer mode** (pojok kanan atas)
3. Klik **Load unpacked** dan pilih `.output/chrome-mv3`
4. Buka halaman Lowongan MagangHub lalu bintangi satu Lowongan, atau buka popup

Untuk update: tarik sumber terbaru, jalankan ulang `npm run build`, lalu **Reload** kartu ekstensi.

> [!NOTE]
> Target build Firefox tersedia (`npm run build:firefox` / `npm run zip:firefox`) tetapi **bukan** kanal rilis yang dikonfirmasi.

Rilis baru ke Chrome Web Store dipublish otomatis melalui tag `vX.Y.Z`. CI
menjalankan test, build, dan verifikasi ZIP sebelum mengirim package untuk
review. Detail setup ada di [`CHROMEWEBSTORE.md`](CHROMEWEBSTORE.md).

## Pengembangan

```sh
npm install
npm run dev          # WXT dev: membuka Chrome dengan ekstensi termuat, hot-reload
npm run typecheck    # tsc + svelte-check
npm run test:unit    # vitest
npm run test:e2e     # wxt build && playwright (fixture HTML, bukan MagangHub live)
npm run lint         # biome lint
npm run format       # biome format
```

| Permukaan | Stack |
|---|---|
| Popup | Svelte 5 + Tailwind + shadcn-svelte |
| Content script | DOM biasa di dalam closed Shadow DOM (tanpa runtime framework di MagangHub) |
| Background / refresh | Service worker MV3 + offscreen document |

E2E (`e2e/`) dijalankan terhadap fixture HTML MagangHub yang direkam di `test/fixtures/`, bukan situs live.

## Mengapa ini aman

SakuMagang tidak pernah membaca, menyimpan, atau mengirim password SiapKerja
maupun sesi login MagangHub. Tidak ada akun, tidak ada server, tidak ada telemetry.

Ini bisa diverifikasi dari prompt permission saat instalasi:

| Permission | Kegunaan |
|---|---|
| `storage` | Menyimpan Favorite, Catatan, Status Lamar, Arsip, dan preset filter di `chrome.storage.local` (serta preferensi urutkan per sesi di `chrome.storage.session`) |
| `offscreen` | Mem-parse HTML detail publik untuk refresh Status Kuota |
| `https://maganghub.kemnaker.go.id/*` | Membaca halaman daftar/detail publik yang memang kamu buka |

**Yang sengaja tidak diminta:** `cookies`, `identity`, `tabs`, `<all_urls>`, backend, analytics.

Situs pencuri kredensial tidak bisa meniru postur ini secara jujur. Mendeteksi
otomatis "sudah dilamar" berarti harus membaca sesi login, permukaan serangan yang
justru dihindari produk ini. Itulah kenapa **Status Lamar sengaja manual**.
Dasar keputusan lengkap: [`docs/adr/0001`](docs/adr/0001-credential-free-local-first.md).

## Arsitektur

Tiga permukaan:

| Permukaan | Peran |
|---|---|
| **Halaman daftar** (`/magang-nasional/lowongan`) | Toggle bintang di setiap kartu Lowongan + tombol `Simpan filter` di samping "Reset Filter" saat filter aktif; injeksi ulang saat DOM SPA berubah |
| **Halaman detail** (`/magang-nasional/lowongan/<slug>-<uuid>`) | Toggle Favorite di samping kontrol "Bagikan", kartu tahap Status Lamar di sidebar untuk Favorite tersimpan, dan bintang di kartu "Lowongan Serupa" |
| **Popup** (lebar tetap 360px) | UI milik sendiri dengan tab `Aktif`, `Arsip`, dan `Filter`: daftar Favorite, Catatan, Status Lamar, refresh, cari/filter tahap/urut, preset filter, ekspor/impor |

```
src/
├── entrypoints/
│   ├── background.ts           # service worker, messaging, lifecycle offscreen, queue mutasi preset filter
│   ├── maganghub.content.ts    # injeksi bintang, Simpan filter, toggle detail, kartu tahap (closed Shadow DOM)
│   ├── offscreen/              # fetch tanpa kredensial + DOMParser untuk refresh Status Kuota
│   └── popup/                  # aplikasi popup Svelte (tab Aktif, Arsip, Filter)
├── lib/                        # storage favorite, preset filter, refresh, parse, migrasi skema
└── public/icon/                # Route mark toolbar assets (blue on Paper)
```

Keputusan utama ada di `docs/adr/`:

- **0001**: tidak pernah menyentuh kredensial SiapKerja
- **0002**: snapshot Favorite imutabel + liveStatus yang bisa berubah
- **0004**: closed Shadow DOM untuk UI yang diinjeksi
- **0005**: offscreen document untuk refresh HTML publik
- **0009**: nama produk adalah SakuMagang
- **0010**: Arsip sebagai soft-hide tanpa menghapus data
- **0013**: Status Kuota mengikuti jendela pendaftaran Kemnaker
- **0014**: Preset Filter menyimpan URL pencarian Lowongan MagangHub

## Dokumentasi

| Dokumen | Isi |
|---|---|
| [`CONTEXT.md`](CONTEXT.md) | Glosarium domain (`Lowongan`, `Favorite`, `Status Lamar`, `Status Kuota`, `Arsip`, `Preset Filter`, …) |
| [`PRODUCT.md`](PRODUCT.md) | Postur produk, fitur yang sudah dirilis, prinsip, dan batasan |
| [`DESIGN.md`](DESIGN.md) | Sistem visual popup ("The Field Notebook") |
| [`docs/adr/`](docs/adr/) | Architecture Decision Records (`0001`–`0014`) |
| [`CHROMEWEBSTORE.md`](CHROMEWEBSTORE.md) | Listing, disclosure privasi, dan alur rilis Chrome Web Store |
| [`CHANGELOG.md`](CHANGELOG.md) | Catatan perubahan per rilis |
| [`AGENTS.md`](AGENTS.md) | Kesepakatan kerja agent/kontributor |

Sumber: [github.com/ramaaudra/maganghub-extension](https://github.com/ramaaudra/maganghub-extension)

## FAQ

**Apakah ekstensi ini men-login-kan saya ke MagangHub?**  
Tidak. Sesi SiapKerja tidak pernah disentuh. Fitur bintang dan refresh tetap jalan meski kamu belum login.

**Apakah Favorite tersinkron antar perangkat?**  
Belum. Semua local-first di `chrome.storage.local`. Jalur cadangan: ekspor/impor. Sinkron antar perangkat butuh backend; garis "tidak menyentuh kredensial" tetap permanen.

**Apa yang terjadi jika MagangHub mengubah markup-nya?**  
Injeksi di halaman gagal secara senyap. Popup menampilkan peringatan kesehatan ("extension mungkin butuh update") alih-alih gagal tanpa kabar selamanya.

**Bisakah Status Lamar update otomatis saat saya melamar?**  
Tidak, by design. Mendeteksi status lamaran membutuhkan pembacaan sesi login. Atur tahap sendiri; kontrolnya dibuat cepat dan jelas.
