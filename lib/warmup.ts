import { emptyCode } from './learning'

export const warmupLessons = [
  {
    title: 'Pemanasan 1 — Struktur HTML', coding_mode: 'guided',
    instructions: 'Buat halaman perkenalan dengan judul, paragraf, daftar keterampilan, dan tautan. Gunakan struktur HTML yang bermakna.',
    material: '## Apa yang dibuat HTML?\nHTML memberi struktur pada halaman. Tag `<h1>` untuk judul utama, `<p>` untuk paragraf, dan `<ul>` bersama `<li>` untuk daftar.\n\n```html\n<h1>Halo, saya Budi</h1>\n<p>Saya belajar web.</p>\n```\n\n### Coba sendiri\n1. Ubah judul menjadi namamu.\n2. Tambahkan dua kalimat perkenalan.\n3. Buat daftar tiga hal yang ingin kamu pelajari.\n4. Tambahkan tautan dengan teks yang menjelaskan tujuannya.\n\nPetunjuk: letakkan konten utama di dalam `<main>`. Tekan Jalankan setelah mengedit.',
    starter_code: { ...emptyCode, html: '<main>\n  <h1>Namamu</h1>\n  <!-- Tambahkan perkenalan dan daftar di sini -->\n</main>' },
    checklist: ['Satu judul utama yang jelas', 'Paragraf perkenalan dan daftar tiga keterampilan', 'Tautan memakai teks yang bermakna'],
  },
  {
    title: 'Pemanasan 2 — Kartu profil dengan CSS', coding_mode: 'debugging',
    instructions: 'Perbaiki styling kartu agar teks terbaca, ada jarak antarelemen, dan tetap muat pada layar kecil.',
    material: '## CSS mengatur tampilan\nSelector memilih elemen; deklarasi mengubah tampilannya. `padding` memberi jarak di dalam kotak, `margin` memberi jarak di luarnya.\n\n```css\n.card {\n  padding: 24px;\n  max-width: 420px;\n}\n```\n\n### Temukan masalahnya\nKode awal memiliki lebar tetap terlalu besar dan warna teks sama dengan latar. Perbaiki warna, gunakan lebar yang menyesuaikan layar, lalu tambahkan spasi serta sudut membulat.\n\nPetunjuk: coba `width: 100%`, `max-width`, dan `box-sizing: border-box`.',
    starter_code: { html: '<main class="card">\n<h1>Profil peserta</h1>\n<p>Calon pengembang web.</p>\n<button>Kenalan</button>\n</main>', css: 'body { margin: 16px; font-family: sans-serif; }\n.card { width: 1200px; background: #202040; color: #202040; }', js: '' },
    checklist: ['Teks memiliki kontras yang jelas', 'Kartu tidak melebar keluar layar', 'Jarak dan tampilan tombol nyaman dibaca'],
  },
  {
    title: 'Pemanasan 3 — Interaksi JavaScript', coding_mode: 'guided',
    instructions: 'Buat tombol yang menambah angka setiap kali diklik. Tampilkan hasil di halaman dan console.',
    material: '## DOM dan event\nDOM adalah representasi elemen halaman. `document.querySelector` memilih elemen. `addEventListener` menjalankan fungsi ketika pengguna berinteraksi.\n\n```js\nconst button = document.querySelector("button");\nbutton.addEventListener("click", () => {\n  console.log("Tombol diklik");\n});\n```\n\nBuat variabel penghitung mulai dari 0. Setiap klik menambah nilainya satu. Perbarui `textContent` elemen angka.\n\nPetunjuk: angka disimpan sebagai number, bukan string. Tambahkan tombol Reset jika sudah selesai.',
    starter_code: { html: '<h1>Penghitung klik</h1>\n<p id="count">0</p>\n<button id="add">Tambah</button>', css: 'body { font-family: sans-serif; padding: 24px; }\nbutton { padding: 12px 20px; }', js: 'let count = 0;\nconst button = document.querySelector("#add");\n// Tambahkan event listener di sini\n' },
    checklist: ['Angka awal adalah nol', 'Klik tombol menambah angka tepat satu', 'Perubahan terlihat pada halaman dan console'],
  },
  {
    title: 'Pemanasan 4 — Mini proyek profil interaktif', coding_mode: 'project',
    instructions: 'Gabungkan HTML, CSS, dan JavaScript untuk membuat halaman profil pribadi dengan tombol pengubah tema.',
    material: '## Gabungkan yang sudah dipelajari\nBangun halaman yang memperkenalkan dirimu. Tampilkan nama, deskripsi singkat, daftar minat, dan tombol tema.\n\n### Tahapan\n1. Susun konten HTML terlebih dahulu.\n2. Buat kartu responsif dengan CSS.\n3. Gunakan JavaScript untuk mengganti class pada `document.body`.\n4. Jalankan, klik tombol, dan periksa console.\n\nPetunjuk: `document.body.classList.toggle("light")` dapat mengganti tema. Buat aturan CSS untuk `.light`.\n\nSebelum mengumpulkan, pastikan tombol bisa digunakan dengan keyboard dan teks tetap terbaca pada kedua tema.',
    starter_code: { html: '<main>\n  <!-- Bangun profilmu di sini -->\n</main>', css: 'body { font-family: sans-serif; margin: 0; padding: 24px; }', js: '// Buat interaksi pergantian tema\n' },
    checklist: ['Profil memiliki struktur HTML yang jelas', 'Layout muat di layar kecil', 'Tombol mengganti tema tanpa error', 'Teks terbaca dan tombol dapat difokuskan dengan keyboard'],
  },
] as const
