# PRD · Portofolio Foto & Film Reyhan Abelard

**Status** · Prototipe motion dengan galeri foto Porsenigama  
**Tanggal** · 7 Desember 2026

## 1. Tujuan

Pengunjung bisa memilih karya berdasarkan **proyek** atau **kategori** langsung dari beranda. Beranda memakai tipografi dan motion, sedangkan foto dan video ditempatkan di katalog detail.

## 2. Urutan halaman

| Urutan | Bagian | Isi dan interaksi |
| --- | --- | --- |
| 1 | Navigasi | Nama Reyhan Abelard, tautan Experience, Category, dan Contact. |
| 2 | Pembuka tipografi | Nama Reyhan Abelard sebagai judul utama, Photography & Film, lokasi Yogyakarta, dan tautan Explore work. Efek grafis bergerak mengikuti scroll. |
| 3 | Experience | Empat tautan tipografi berisi nama proyek dan jenis pekerjaan. |
| 4 | Category | Enam tautan tipografi berisi nama kategori, dengan keterangan durasi pada Postcards dan Film. |
| 5 | Contact | Tautan Instagram untuk pemesanan dan kolaborasi. |

### Experience · Berdasarkan proyek

| Urutan | Proyek | Keterangan | Tautan |
| --- | --- | --- | --- |
| 1 | Pionir 2026 | Event documentation | `work.html?p=pionir` |
| 2 | Porsenigama 2026 | Sports photography | `work.html?p=porsenigama` |
| 3 | Farmasi Cup 2026 | Photo & film | `work.html?p=farmasi` |
| 4 | Gamaband | Concert photography | `work.html?p=gamaband` |

### Category · Berdasarkan jenis karya

| Urutan | Kategori | Jenis media | Tautan |
| --- | --- | --- | --- |
| 1 | Events | Foto dokumentasi acara | `work.html?n=event` |
| 2 | Stage | Foto panggung dan konser | `work.html?n=concert` |
| 3 | Sports | Foto olahraga | `work.html?n=sports` |
| 4 | Portrait | Foto potret | `work.html?n=portrait` |
| 5 | Postcards | Video sampai dengan 50 detik | `work.html?n=postcards` |
| 6 | Film | Video lebih dari 50 detik | `work.html?n=film` |

Experience memiliki judul dan grid sendiri. Category memiliki judul dan daftar sendiri. Satu kartu Experience membuka proyek, sementara satu kartu Category membuka koleksi. Katalog detail menyediakan tautan kembali ke bagian asal.

## 3. Recap foto dan penampil media

- Recap hanya tampil sebelum galeri foto di halaman detail. Maksimal empat bingkai dimainkan sekitar 1,7 detik. Kontrol **Skip recap** menghentikan animasi dan berubah menjadi **Replay recap**. Pengunjung dengan *reduced motion* bisa pindah bingkai secara manual.
- Porsenigama 2026 menampilkan 11 foto chapter Closing Ceremony dari SORTED. Thumbnail memakai salinan 760 piksel pada sisi terpanjang. Penampil foto memakai salinan 1.800 piksel, dengan rasio asli.
- Proyek dan koleksi yang belum punya aset pilihan memakai placeholder. Foto dan video punya tanda visual tersendiri. Penampil dapat dibuka dari strip atau grid, dinavigasi dengan tombol panah, dan ditutup dengan Escape.

## 4. Arahan visual dan responsif

Gunakan latar grafit dengan aksen ungu dan hijau pucat. Beranda memakai judul besar, animasi masuk tipografi, pola cahaya radial, dan indikator scroll. Experience dan Category tampil sebagai indeks teks. Untuk galeri, gunakan referensi [portofolio Piven Ilya](https://pivenilya.com/portfolio) untuk prinsip Strip dan Grid serta aksen chromatic. Galeri Reyhan memakai strip rata kiri dengan bingkai foto yang terlihat dari samping, serta palet dan pola visualnya sendiri.

Saat Strip digeser, bingkai di luar fokus mengalami sedikit perubahan skala dan perspektif. Lapisan RGB memperkuat pinggiran warna selama gerak dan saat frame disorot. Scroll halaman tetap alami, sementara tipografi pembuka dan pola cahaya bergerak pada kecepatan berbeda. Mode *reduced motion* mematikan gerak dekoratif dan efek RGB.

| Tampilan | Experience | Category | Katalog detail |
| --- | --- | --- | --- |
| Desktop | Dua kolom, dua baris | Tiga kolom, dua baris | Strip horizontal atau Grid tiga kolom |
| HP | Dua kolom | Dua kolom | Grid dua kolom atau Strip horizontal |

## 5. Kriteria penerimaan prototipe

- Beranda menampilkan tepat empat kartu Experience dan enam kartu Category, dengan susunan sesuai tabel. Navigasi Experience dan Category menuju judul masing-masing.
- Setiap kartu membuka halaman detail yang tepat. Farmasi Cup menampilkan placeholder foto dan video. Postcards serta Film menampilkan placeholder video saja.
- Beranda memakai tipografi dan CSS untuk efek pembuka serta indeks. Beranda tidak memuat foto, video, thumbnail, atau poster.
- Recap berjalan sekali saat halaman detail foto dibuka, dan dapat dilewati atau diputar ulang. Mode *reduced motion* menggunakan perubahan frame manual.
- Katalog bawaan memakai Strip dengan gulir horizontal alami, tombol panah, dan indikator posisi. Grid tersedia untuk menelusuri semua bingkai. Pengunjung bisa menutup penampil dengan Escape.
- Usahakan seluruh indeks tetap ringkas. Tempatkan foto dan video koleksi di halaman detail, sehingga pengunjung tidak perlu menggulir deretan aset di beranda.

## 6. Tahap setelah prototipe · Sambungkan SORTED

Sumber aset pilihan adalah `D:\A CURRENT TASK\Gallery\00_REYVORIA !!\SORTED`.

Folder `CATEGORY` berisi koleksi berdasarkan jenis karya. Folder `EXPERIENCE` berisi karya berdasarkan proyek. Pemetaan aset mengikuti cabang tempat file disimpan.

| Folder relatif terhadap SORTED | Tujuan |
| --- | --- |
| `CATEGORY/1_Events` | Category → Events |
| `CATEGORY/2_Stage` | Category → Stage |
| `CATEGORY/3_Sports` | Category → Sports |
| `CATEGORY/4_Portrait` | Category → Portrait |
| `CATEGORY/5_Postcards` | Category → Postcards untuk video sampai 50 detik |
| `CATEGORY/6_Film` | Category → Film untuk video lebih dari 50 detik |
| `EXPERIENCE/PORSENIGAMA` | Experience → Porsenigama 2026 |
| `EXPERIENCE/PORSENIGAMA/CLOSING CEREMONY` | Chapter Closing Ceremony di katalog Porsenigama 2026 |

Struktur yang teramati saat pembaruan ini memuat 11 JPG di chapter Closing Ceremony. Keenam folder Category masih kosong. Pionir 2026, Farmasi Cup 2026, dan Gamaband sudah memiliki kartu dan katalog placeholder. Hubungkan folder masing-masing ke kartu proyek ketika foldernya tersedia di `EXPERIENCE`.

Pada cabang `EXPERIENCE`, folder tingkat pertama dipetakan ke proyek dan subfolder di dalamnya menjadi chapter. Pada cabang `CATEGORY`, subfolder boleh dipakai untuk mengelompokkan isi koleksi. Pengimpor membaca durasi MP4/M4V untuk mengelompokkan video Category berdasarkan batas 50 detik. Sampul opsional dapat memakai nama dasar yang sama. Mode produksi memakai salinan web dari file asli.

Katalog detail membaca pilihan foto dari `site/assets/portfolio-media.js`. Salinan web Closing Ceremony tersedia di `site/media/sorted/porsenigama/closing-ceremony/`. Impor ini berupa snapshot 11 foto. Sinkronisasi otomatis terhadap perubahan baru di SORTED tetap merupakan tahap lanjutan.
