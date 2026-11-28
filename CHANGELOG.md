# Changelog

## [0.4.3] (2026-11-28)

### Popup

- Menjaga tautan atribusi dan dukungan tetap berada di dalam popup saat ukuran teks diperbesar.

### Packaging

- Menaikkan versi extension ke `0.4.3`.

## [0.4.2] (2026-11-28)

### Popup

- Menambahkan tautan dukungan Trakteer pada footer popup.
- Memperjelas penjelasan keamanan dan penyimpanan data dalam bahasa Indonesia.

### Packaging

- Menaikkan versi extension ke `0.4.2`.

## [0.4.1] (2026-11-28)

### Popup

- Memperbaiki deteksi tab Lowongan aktif saat Chrome tidak memberikan URL pada
  tab yang sedang aktif, agar konteks filter tetap terbaca di popup.

### Packaging

- Menaikkan versi extension ke `0.4.1`.

## [0.4.0] (2026-11-28)

### Filter Lowongan

- Menyimpan pencarian Lowongan MagangHub sebagai preset bernama, termasuk
  pencarian dengan kata kunci, langsung dari halaman Lowongan atau tab Filter
  di popup.
- Mengelola preset dari popup: menerapkan atau membuka filter, mengganti nama,
  memperbarui URL dari filter aktif, dan menghapus dengan konfirmasi.
- Menampilkan ringkasan filter dalam bahasa Indonesia dan menyinkronkan
  perubahan preset antara halaman MagangHub dan popup.
- Menjaga preset tersimpan lokal tanpa menambah izin extension.

### Keamanan dan aksesibilitas

- Memvalidasi URL detail MagangHub saat refresh dan import agar tautan dari
  domain lain dilewati.
- Memperbaiki fokus keyboard pada konfirmasi hapus dan membuat mockup dekoratif
  di showcase tidak masuk ke navigasi assistive technology.

### Packaging

- Menaikkan versi extension ke `0.4.0`.

## [0.3.4] (2026-11-01)

### Kartu Lowongan

- Memindahkan bintang Favorite ke kanan bawah agar tidak tertutup badge
  Ramah Disabilitas, tanpa menambah ukuran kartu.
- Menghapus chip Status Lamar pada kartu Lowongan. Status Lamar tetap tersedia
  di popup dan halaman detail.
- Menambahkan pengujian ukuran kartu, posisi bintang, dan akses keyboard pada
  tampilan desktop dan mobile.

## [0.3.3] (2026-09-24)

### Popup

- Menjaga kontrol tetap terlihat saat refresh serta merapikan kartu Favorite
  yang diperluas dan jarak daftar.
- Menambahkan atribusi pembuat dan disclosure kepercayaan pada popup.

### Status Lowongan

- Menyelaraskan Status Kuota dengan jendela pendaftaran: Kuota penuh tetap
  dapat didaftarkan selama periode pendaftaran Kemnaker masih terbuka.

### Packaging

- Menaikkan versi extension ke `0.3.3`.

## [0.3.2] (2026-08-27)

### Popup dan listing

- Memperjelas penjelasan bahwa password SiapKerja hanya digunakan melalui
  alur resmi MagangHub dan SiapKerja.
- Menyelaraskan copy listing Chrome Web Store dengan fitur dan batasan
  SakuMagang.

### Packaging

- Menetapkan ringkasan manifest dalam bahasa Indonesia dengan panjang 119
  karakter.
- Menaikkan versi extension ke `0.3.2`.

## [0.3.1] — 2026-08-21

### Popup

- Menyamakan tinggi region empty state pada tab Aktif dan Arsip agar pergantian
  tab tidak mengubah ukuran popup.
- Menyatukan icon empty state dan menambahkan state khusus Arsip serta pencarian.
- Membatasi refresh popup pada perubahan storage yang memang memengaruhi daftar.

### Verifikasi dan rilis

- Menambahkan gate unit test, Svelte check, E2E, build, dan verifikasi package
  sebelum rilis bertag.
- Menyiapkan publish otomatis ke Chrome Web Store API v2 melalui GitHub Actions.

## [0.3.0] — 2026-08-10

Release ini merapikan identitas visual SakuMagang sekaligus mematangkan
pengalaman popup sejak `v0.2.0`.

### Identitas brand dan asset production

- Menambahkan Route mark sebagai identitas production SakuMagang: jalur biru
  kontinu dengan marker persegi di atas surface Paper.
- Menetapkan `src/public/icon/route.svg` sebagai satu-satunya source canonical
  untuk brand mark.
- Menjaga inset visual konsisten di semua sisi agar icon tidak terlihat turun
  atau bergeser ketika dipakai di toolbar, popup, dan ukuran PNG.
- Meregenerasi icon manifest Chrome pada ukuran 16, 32, 48, dan 128px dari
  source SVG yang sama.
- Memasang Route mark di header popup di samping nama SakuMagang.
- Menghapus prototype icon lama dan referensi monogram Geist.

### Popup dan icon system

- Menyatukan icon popup dan content script pada Hugeicons agar stroke,
  rendering, dan affordance lebih konsisten.
- Menambahkan filter Tahap dan label Urgensi pada daftar Favorite.
- Menambahkan pengurutan berbasis Status Lamar dan sisa kursi, dengan memori
  pilihan sort selama sesi popup.
- Memperjelas empty state, pencarian, focus ring Field Blue, dan token aksi
  destructive pada popup.

### Keamanan dan perilaku produk

- Tidak ada perubahan pada postur local-first, permission, atau alur
  kredensial; extension tetap tidak menyentuh password maupun sesi SiapKerja.
- Dokumentasi design system, product contract, README, dan ADR-0009
  diperbarui agar identitas SakuMagang dan source asset tidak dapat drift.

### Packaging dan verifikasi

- Versi extension dinaikkan ke `0.3.0`.
- Rilis menyediakan `sakumagang-0.3.0-chrome.zip` untuk sideload Chrome.
- `pnpm build` berhasil.
- `pnpm check` berhasil tanpa error atau warning.
- Unit test: 239 test berhasil.
- E2E: 80 test berhasil.
