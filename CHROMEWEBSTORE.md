# Chrome Web Store Listing — SakuMagang

> Last Updated: 2026-11-28

Dokumen ini adalah sumber kebenaran untuk listing, disclosure, dan alur rilis
SakuMagang ke Chrome Web Store
([`innmoppneghgcciphiddhlgaakoenppf`](https://chromewebstore.google.com/detail/sakumagang/innmoppneghgcciphiddhlgaakoenppf)).

## Store Listing

**Extension Name**

`SakuMagang`

**Short Description**

`Simpan Favorite, Catatan, dan Status Lamar di MagangHub. Semuanya tersimpan lokal tanpa mengakses kredensial SiapKerja.`

**Detailed Description**

```text
SakuMagang membantu kamu menyimpan dan memantau Lowongan di MagangHub. Bintangi Lowongan saat browsing, tambahkan Catatan, atur Status Lamar, simpan Preset Filter Lowongan, dan periksa ulang Status Kuota dari halaman detail publik.

Fitur utama
• Bintangi Lowongan dari halaman daftar atau detail sebagai Favorite.
• Tulis Catatan tentang alasan menyimpan sebuah Lowongan.
• Atur Status Lamar secara manual: Belum dilamar, Dilamar, Interview, Diterima, atau Ditolak.
• Periksa ulang Kuota, Pelamar, dan Status Kuota dari halaman detail publik. Kuota penuh tetap bisa didaftarkan selama jendela pendaftaran Kemnaker terbuka.
• Cari (termasuk Catatan), filter per Tahap, urutkan, dan kelompokkan Favorite.
• Arsipkan Favorite tanpa menghapus data, lalu pulihkan kapan saja.
• Simpan pencarian dan filter Lowongan MagangHub sebagai Preset Filter lokal untuk dibuka kembali kapan saja.
• Ekspor dan impor Favorite sebagai cadangan JSON.

Cara menggunakan
1. Buka halaman Lowongan di MagangHub.
2. Klik ikon bintang pada Lowongan yang ingin kamu simpan, atau klik "Simpan filter" untuk menyimpan pencarian berfilter.
3. Buka popup SakuMagang untuk menulis Catatan, mengatur Status Lamar, mengarsipkan Favorite, atau mengelola tab Filter.
4. Untuk melamar, klik "Buka di MagangHub" pada Favorite. Lanjutkan lamaran di situs resmi MagangHub.

Privasi
SakuMagang adalah ekstensi pihak ketiga yang tidak berafiliasi dengan Kemnaker atau MagangHub. SakuMagang tidak membaca, menyimpan, atau mengirim password SiapKerja maupun sesi login MagangHub. Favorite, Catatan, Status Lamar, dan Preset Filter hanya tersimpan di perangkatmu dan tidak dikirim ke server SakuMagang.

SakuMagang menyimpan URL Lowongan dan URL pencarian Lowongan yang kamu pilih secara sadar, serta membaca konten publik halaman MagangHub yang didukung untuk menampilkan Kuota, Pelamar, dan Status Kuota. Ekstensi ini tidak memerlukan akun dan tidak mengumpulkan data penggunaan untuk analitik atau telemetri.

Kenapa SakuMagang tidak meminta password?
Situs pihak ketiga yang meminta kamu login ke SiapKerja dapat mencatat password yang kamu masukkan. Gunakan hanya alur resmi MagangHub dan SiapKerja untuk login atau melamar.

Status Lamar kamu isi sendiri. Mendeteksi Status Lamar secara otomatis memerlukan akses ke sesi login, sedangkan SakuMagang tidak mengambil akses tersebut.

Permission yang diminta adalah storage, offscreen, dan akses ke halaman MagangHub yang didukung. SakuMagang tidak meminta izin cookies, identity, tabs, atau akses ke semua situs.

Sumber kode tersedia dan dapat diverifikasi:
https://github.com/ramaaudra/maganghub-extension

SUPPORT
Laporkan masalah atau kirim saran melalui GitHub Issues: https://github.com/ramaaudra/maganghub-extension/issues
```

> Catatan otomasi: `scripts/publish-chrome-web-store.mjs` hanya mengunggah ZIP dan mengirim item untuk review. Chrome Web Store API v2 belum menyediakan endpoint untuk memperbarui metadata listing seperti deskripsi. `CHROMEWEBSTORE.md` menjadi sumber kebenaran, sedangkan `store-assets/cws-listing-copy.md` adalah salinan siap tempel ke tab Store listing di Developer Dashboard.

**Category**

`Productivity`

**Single Purpose**

`Menyimpan dan memantau Lowongan MagangHub sebagai Favorite lokal.`

**Primary Language**

`Indonesian`

## Graphics & Assets

| Asset | Dimensions | Status | Filename |
|---|---:|---|---|
| Store Icon | 128×128 PNG | ✅ Ready | `src/public/icon/128.png` |
| Screenshot 1 | 1280×800 atau 640×400 | 🟡 Needs update | Capture popup Aktif dengan Favorite nyata |
| Screenshot 2 | 1280×800 atau 640×400 | 🟡 Needs update | Capture popup Arsip dan alur pemulihan |
| Screenshot 3 | 1280×800 atau 640×400 | ⬜ Not created | Capture bintang pada halaman Lowongan |
| Small Promo Tile | 440×280 | ⬜ Not created | `store-assets/sakumagang-promo.html` masih berupa sumber HTML |
| Marquee Promo Tile | 1400×560 | ⬜ Not created | — |

Screenshot harus menggambarkan UI versi yang akan disubmit. Jangan membuat
angka, review, install count, atau status Lowongan yang tidak berasal dari
produk nyata.

## Permissions Justification

| Permission | Type | Justification |
|---|---|---|
| `storage` | permissions | Menyimpan Favorite, Catatan, Status Lamar, status Arsip, Preset Filter Lowongan, dan sinyal kesehatan injeksi secara lokal agar data tetap tersedia saat popup dibuka kembali. |
| `offscreen` | permissions | Memproses HTML halaman detail publik ketika pengguna meminta refresh Kuota, Pelamar, atau Status Kuota. |
| `https://maganghub.kemnaker.go.id/*` | host_permissions | Menampilkan kontrol bintang, kartu Status Lamar, dan tombol `Simpan filter` pada halaman daftar/detail MagangHub serta membaca data publik yang dibutuhkan untuk menyimpan atau menyegarkan Favorite. |

## Privacy & Data Use

### Data Collection

**Apakah ekstensi menangani data pengguna?** Ya, tetapi hanya secara lokal di
perangkat pengguna. Tidak ada data yang dikirim ke server SakuMagang atau pihak
ketiga.

| Data Type | Collected? | Transmitted Off-Device? | Purpose | Shared with Third Parties? |
|---|---|---|---|---|
| Web history | Yes | No | Menyimpan URL Lowongan yang sengaja dipilih pengguna sebagai Favorite dan membuka kembali halaman tersebut. | No |
| Website content | Yes | No | Membaca judul, Penyelenggara, lokasi, Batch, Kuota, Pelamar, dan status dari halaman publik MagangHub untuk ditampilkan pada Favorite. | No |
| Authentication info | No | No | Ekstensi tidak membaca password, cookie, atau sesi login SiapKerja. | No |
| User activity | No | No | Status Lamar dan Catatan adalah data yang pengguna tulis sendiri dan tetap tersimpan lokal; tidak dikirim atau dianalisis. | No |

### Data Use Certification

- [x] Data is NOT sold to third parties
- [x] Data is NOT used for purposes unrelated to the extension's core functionality
- [x] Data is NOT used for creditworthiness or lending purposes

### Privacy Policy

**Privacy Policy URL**

`https://ramaaudra.github.io/sakumagang-site/privacy/`

URL ini merespons HTTP 200 saat diaudit pada 2026-08-21. Jika kebijakan
berubah, URL dan disclosure CWS harus diperbarui bersama.

## Distribution

**Visibility**: Public

**Regions**: All regions

## Developer Info

**Publisher Name**: `Rama Audra`

**Contact Email**: Dikelola di Chrome Web Store Developer Dashboard (tidak dicantumkan di repositori publik)

**Support URL**: `https://github.com/ramaaudra/maganghub-extension/issues`

**Homepage URL**: `https://github.com/ramaaudra/maganghub-extension`

## Version History

| Version | Date | Changes | Status |
|---|---|---|---|
| 0.4.3 | 2026-11-28 | Menjaga tautan atribusi dan dukungan di footer popup tetap membungkus rapi saat ukuran teks diperbesar. | Released (`v0.4.3`) |
| 0.4.2 | 2026-11-28 | Menambahkan tautan dukungan Trakteer pada footer popup dan memperjelas copy keamanan/penyimpanan lokal. | Released (`v0.4.2`) |
| 0.4.1 | 2026-11-28 | Memperbaiki deteksi tab Lowongan aktif untuk preset filter saat Chrome tidak memberikan URL pada tab aktif. | Released (`v0.4.1`) |
| 0.4.0 | 2026-11-28 | Preset Filter Lowongan (tombol `Simpan filter` di halaman Lowongan + tab `Filter` di popup) dan validasi URL MagangHub saat refresh/impor. | Released (`v0.4.0`) |
| 0.3.4 | 2026-11-01 | Bintang Favorite berada di kanan bawah tanpa menambah ukuran kartu atau tertutup badge; chip Status Lamar pada kartu dihapus. | Released (`v0.3.4`) |
| 0.3.3 | 2026-09-24 | UI popup dirapikan dan kontrol tidak terpotong saat refresh; atribusi pembuat serta disclosure kepercayaan ditambahkan; Status Kuota mengikuti jendela pendaftaran. | Released (`v0.3.3`) |
| 0.3.2 | 2026-08-27 | Copy trust popup, ringkasan manifest, dan listing diselaraskan dengan batasan kredensial serta penyimpanan lokal. | Released (`v0.3.2`) |
| 0.3.1 | 2026-08-21 | Empty state Aktif dan Arsip memakai region layout yang sama; refresh popup lebih terarah; CI release tag disiapkan. | Released (`v0.3.1`) |
| 0.3.0 | 2026-08-10 | Route mark, konsistensi icon, filter/sort popup, dan Favorite archive. | Released (`v0.3.0`) |

## Review Notes

### Release via GitHub Actions

Workflow [`publish.yml`](.github/workflows/publish.yml) hanya berjalan ketika tag
semver `vX.Y.Z` didorong. Workflow akan:

1. Memastikan tag sama dengan versi di `package.json`.
2. Menjalankan unit test, `svelte-check`, dan E2E.
3. Build Manifest V3 dan membuat ZIP bersih dengan `manifest.json` di root.
4. Mengupload package dan mengirimkannya untuk review melalui Chrome Web Store API v2.

Set repository secrets berikut di GitHub. Jangan commit nilainya ke repository:

| Secret | Sumber |
|---|---|
| `CHROME_PUBLISHER_ID` | Publisher > Settings pada Developer Dashboard |
| `CHROME_EXTENSION_ID` | ID item extension pada Developer Dashboard |
| `CHROME_CLIENT_ID` | OAuth client pada Google Cloud |
| `CHROME_CLIENT_SECRET` | OAuth client pada Google Cloud |
| `CHROME_REFRESH_TOKEN` | OAuth Playground dengan scope Chrome Web Store |

Setup pertama tetap membutuhkan Developer Dashboard: buat item, lengkapi tab
Store listing dan Privacy, lalu siapkan OAuth dengan scope
`https://www.googleapis.com/auth/chromewebstore`. Setelah secrets tersedia,
rilis berikutnya:

```sh
npm run version:bump patch
# perbarui CHANGELOG.md dan bagian Version History di dokumen ini
git add package.json package-lock.json wxt.config.ts CHANGELOG.md CHROMEWEBSTORE.md
git commit -m "chore(release): vX.Y.Z"
git tag vX.Y.Z
git push origin main --tags
```

Tag hanya dipush setelah semua perubahan yang ingin dikirim sudah masuk ke
commit. API memakai `DEFAULT_PUBLISH`: package dikirim untuk review dan akan
dipublikasikan setelah lolos review sesuai pengaturan item.

### Known Issues / Limitations

- Listing sudah live di Chrome Web Store (`https://chromewebstore.google.com/detail/sakumagang/innmoppneghgcciphiddhlgaakoenppf`), tetapi metadata listing (deskripsi, screenshot, promo tile) tetap harus disalin/diunggah manual di Developer Dashboard karena Chrome Web Store API v2 hanya mengunggah ZIP dan mengirim item untuk review.
- Sumber promo/showcase di `store-assets/` masih berupa HTML (`sakumagang-promo.html`, `sakumagang-showcase.html`) dan screenshot perlu disinkronkan manual saat UI berubah.
- Update tetap tunduk pada review Chrome Web Store; CI tidak dapat melewati proses review.

### Rejection History

Belum ada rejection yang tercatat.
