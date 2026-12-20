# Napas Jakarta

Dashboard interaktif untuk menjelajahi kualitas udara harian dari lima stasiun pemantau di DKI Jakarta.

## Isi dashboard

- **Empat panel layar penuh.** Gulir, usap, atau gunakan tombol panah dan Page Up/Page Down. Jika isi panel melebihi layar, gulir isi panel dulu sebelum pindah ke bagian berikutnya.
- **Diorama Monas 3D.** Satu model bergeser dan berubah ukuran saat panel berganti. Kamera mengorbit dan naik-turun, dengan skyline Jakarta sebagai latar tetap. Perpindahan mengikuti pengaturan pengurangan gerakan pada perangkat. Perangkat tanpa WebGL menampilkan ilustrasi Monas.
- **Tren ISPU.** Grafik garis menampilkan rata-rata bulanan untuk seluruh periode atau ISPU maksimum harian pada stasiun dan bulan terpilih.
- **Hari tidak sehat per stasiun.** Batang dan angka membandingkan lima stasiun pada periode yang sama. Pilih satu baris untuk melihat komposisinya.
- **Komposisi kategori.** Grafik donat dan daftar menunjukkan jumlah serta persentase hari per kategori selama periode terpilih.
- **Kalender kualitas udara.** Pilih satu tanggal untuk melihat kategori dan ISPU. Kalender mendukung navigasi dengan tombol panah.
- **Filter dan unduhan.** Pilih stasiun dan bulan di Ringkasan. Pilihan digunakan di semua panel dan saat mengunduh CSV. Tombol unduh ada di Beranda dan tampil di sebelah navigasi saat panel data dibuka. Grafik memiliki tooltip Chart.js.

## Sumber data

Dataset resmi dari Dinas Lingkungan Hidup Provinsi DKI Jakarta berisi **1.825 pengamatan** dari **1 Desember 2022 hingga 30 November 2023**. [Data Indeks Standar Pencemar Udara (ISPU) di Provinsi DKI Jakarta 2023](https://satudata.jakarta.go.id/dataset/data-indeks-standar-pencemar-udara-ispu-di-provinsi-dki-jakarta-2023)

CSV asli tersimpan di `data/ispu_jakarta_2023.csv`. Dashboard membaca salinan JSON di folder yang sama. Nilai ISPU dari baris berkategori valid digunakan pada tren dan rata-rata. Label “Tidak ada data” tetap tampil di kalender dan komposisi kategori.

## Jalankan secara lokal

Jalankan perintah berikut di folder `web/`, lalu buka [http://localhost:8000](http://localhost:8000).

```sh
python -m http.server 8000
```

Jika CSV diganti, buat ulang JSON dengan `python scripts/prepare_data.py`.

## Teknologi dan deployment

HTML, CSS, JavaScript, Chart.js 4.5.1, dan Three.js r183. Kamera dan model GLB dirender dari file lokal. [Kredit model 3D](assets/3d/README.md). Python dipakai untuk menyiapkan data dan menjalankan server lokal.

Untuk deployment permanen melalui Vercel, impor repo GitHub sebagai proyek dengan preset **Other**. Jika repo berisi seluruh proyek tugas, pilih `web` sebagai **Root Directory**. Lewati langkah build. [Panduan deployment Vercel](https://vercel.com/docs/deployments)

## Anggota kelompok

Nama dan NIM diisi sesuai susunan kelompok.
