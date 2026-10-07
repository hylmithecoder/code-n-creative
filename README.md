# TRPL Coding Camp

Platform coding camp **HMPS Teknologi Rekayasa Perangkat Lunak, Politeknik Negeri Medan**: learning path, jadwal & latihan, tim, kuis acak, review panitia, dan e-sertifikat — dengan pembaruan realtime lewat WebSocket.

Dideploy sebagai **satu binary** (Bun) berisi seluruh frontend, WebSocket, dan API. Pemakaian memori sekitar 50 MB.

## Fitur

**Peserta**
- Login dengan **NIM** (akun dibuat panitia; kata sandi awal = NIM, wajib diganti saat login pertama)
- Bentuk atau gabung **tim** (maks. 5 orang), chat tim, logo tim
- Ikuti **learning path**, lihat jadwal, kerjakan latihan:
  - **Tugas** — kirim tautan/teks, dinilai panitia (Lulus / Perlu revisi)
  - **Kuis** — soal diundi dari bank soal, urutan pilihan diacak per peserta, dinilai otomatis
  - **Coding** — editor + preview HTML/CSS/JS di browser, atau **PHP 8.5 / MySQL 8.4** yang dijalankan di VM sandbox pribadi
- **Lab PHP & MySQL** (`/lab`) — VM pribadi dengan **terminal** (shell, klien MySQL, `php -a`) dan database MySQL milik sendiri
- **Progres tim** per latihan (siapa yang sudah lulus) — realtime
- Klaim **e-sertifikat** setelah jumlah latihan lulus memenuhi syarat path; sertifikat bisa dicetak/PDF dan diverifikasi lewat tautan publik

**Panitia**
- Import peserta dari CSV/JSON pendaftaran
- Kelola learning path & syarat sertifikat
- Buat jadwal, tugas, dan kuis (bank soal + jumlah soal per peserta)
- Latihan coding dengan runtime Web, PHP (+ skrip `setup.sql` opsional), atau MySQL; review bisa menjalankan ulang kode peserta di VM
- Review tugas, lihat semua tim beserta struktur anggotanya, ringkasan statistik

## Arsitektur

```
Browser ── HTML/JS statis ─────────┐
   │                               │
   ├── WebSocket /ws  (data CRUD + event realtime)
   ├── POST /api/import, /api/upload
   │                               ▼
   │                ┌──────── Bun server (server/main.ts) ────────┐
   │                │  file statis (hasil `next build` export)     │
   │                │  RealtimeHub  ── query sebagai user (RLS) ──┼──► Supabase (PostgREST, Auth, Storage)
   │                │  change feed  ◄── LISTEN camp_changes ──────┼─── Postgres (trigger pg_notify)
   │                └──────────────────────────────────────────────┘
   └── Supabase Auth (login, refresh token) langsung dari browser
```

- **Frontend**: Next.js 16 (App Router) di-*export* statis — tidak ada server Next saat produksi.
- **Server**: Bun — menyajikan file statis, WebSocket, endpoint import & upload.
- **Data**: setiap operasi WebSocket dijalankan dengan token user, jadi **Row Level Security** tetap berlaku. Aturan bisnis (kapasitas tim, penilaian kuis, syarat sertifikat) ditegakkan di database lewat RPC `security definer`.
- **Realtime**: trigger Postgres mengirim `pg_notify`; server melakukan `LISTEN` dan meneruskan *nama tabel yang berubah* ke browser yang berhak, lalu browser memuat ulang datanya. Isi data tidak pernah ikut dalam event.
- **UI**: StyleX, font JetBrains Mono + Geist, ikon Material Symbols.
- **Sandbox PHP & MySQL**: lihat [bagian di bawah](#sandbox-php--mysql).

## Struktur folder

```
app/                 halaman (Next.js App Router, semua client-side)
  admin/             halaman panitia (peserta, tim, path, jadwal, review)
components/          komponen UI bersama
lib/
  realtime/          protokol & klien WebSocket
  hooks/             useAsync, useLive (reload otomatis saat data berubah)
  supabase/          klien browser, tipe skema, seeder
server/
  main.ts            entry server Bun
  realtime/          hub WebSocket, handler operasi (ops.ts), change feed
  http/              /api/import, /api/upload
  sandbox/           VM PHP & MySQL: image, manajer container, terminal PTY
scripts/
  build-binary.ts    build static export + compile binary
supabase/
  migrations/        skema database (jalankan berurutan)
  seed.sql           akun & data awal
```

## Persiapan

Butuh [Bun](https://bun.sh) ≥ 1.4 dan proyek Supabase.

```bash
bun install
```

### 1. Environment (`.env`)

| Variabel | Keterangan |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL proyek Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Publishable key (`sb_publishable_…`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key (`sb_secret_…`) — **hanya server**, untuk import peserta |
| `SUPABASE_DB_URL` | Connection string Postgres (**Session pooler**, bukan transaction) untuk change feed realtime |
| `SUPABASE_BUCKET_URL`, `SUPABASE_BUCKET_ID`, `SUPABASE_BUCKET_SECRET`, `SUPABASE_BUCKET_REG` | Kredensial S3 Supabase Storage untuk upload logo tim |
| `SEED_ADMIN_*`, `SEED_USER_*` | Akun awal untuk `bun run seed` |

Opsional:

| Variabel | Default | Keterangan |
|---|---|---|
| `PORT` | `3000` | Port server |
| `HOST` | `0.0.0.0` | Alamat bind |
| `STRICT_PORT` | — | `1` = gagal jika port terpakai (default: pindah ke port kosong berikutnya) |
| `SUPABASE_DB_CA_CERT` | — | Path sertifikat CA Supabase untuk verifikasi SSL change feed |
| `NEXT_PUBLIC_PARTICIPANT_EMAIL_DOMAIN` | `peserta.trpl.invalid` | Domain email sintetis untuk akun berbasis NIM |

> Variabel `NEXT_PUBLIC_*` ditanam ke JavaScript saat **build**. Jangan pernah memberi awalan `NEXT_PUBLIC_` pada service role key.

### 2. Database

Jalankan di Supabase **SQL Editor**, berurutan:

1. `supabase/migrations/20260929000000_hmps_trpl_initial_schema.sql`
2. `supabase/migrations/20260930000000_coding_camp.sql`
3. `supabase/migrations/20261001000000_realtime_notify.sql`
4. `supabase/migrations/20261001000001_team_chat_and_profile.sql`
5. `supabase/migrations/20261002000000_quiz_bank_team_progress.sql`
6. …dan seterusnya, semua file di `supabase/migrations/` sesuai urutan nama (terakhir: `20261004130000_runtime_lock_submissions_only.sql`)

Lalu buat akun awal:

```bash
bun run seed          # membuat akun admin & peserta contoh
```

Tanpa `SUPABASE_SERVICE_ROLE_KEY`, jalankan juga `supabase/seed.sql` di SQL Editor untuk mengonfirmasi email, memberi role admin, dan membuat event awal.

## Development

```bash
bun run dev
```

Membuka **satu port** (default 3000) berisi aplikasi, `/ws`, dan `/api`. Di belakangnya server menjalankan `next dev` (HMR tetap jalan). Next hanya mengizinkan satu dev server per folder — hentikan `bun run dev` lain sebelum menjalankan ulang.

| Perintah | Fungsi |
|---|---|
| `bun run dev` | Development (server Bun + `next dev`) |
| `bun run dev:web` | Hanya `next dev` (tanpa WebSocket/API; untuk kerja UI statis) |
| `bun run build` | Static export ke `out/` |
| `bun run start` | Jalankan server Bun yang menyajikan `out/` |
| `bun run build:bin` | Static export + compile ke `dist/codencreatif` |
| `bun run lint` | ESLint |

## Build & deploy (VPS)

```bash
bun run build:bin                                  # → dist/codencreatif (±80 MB)
BUN_TARGET=bun-linux-arm64 bun run build:bin       # untuk VPS ARM
```

Salin binary **dan `.env`** ke VPS, lalu jalankan dari folder yang berisi `.env` (Bun memuatnya otomatis):

```bash
mkdir -p ~/codencreatif && cd ~/codencreatif
./codencreatif
```

Contoh systemd (`/etc/systemd/system/codencreatif.service`):

```ini
[Unit]
Description=TRPL Coding Camp
After=network-online.target

[Service]
WorkingDirectory=/home/USER/codencreatif
ExecStart=/home/USER/codencreatif/codencreatif
Environment=PORT=3000
Environment=STRICT_PORT=1
Restart=on-failure
User=USER

[Install]
WantedBy=multi-user.target
```

Reverse proxy harus meneruskan WebSocket di `/ws` dan `/ws/terminal`. Contoh nginx:

```nginx
location / {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Upgrade $http_upgrade;
    proxy_set_header Connection "upgrade";
    proxy_set_header Host $host;
    proxy_read_timeout 300s;
}
```

Health check: `GET /healthz` → `ok`.

> Aplikasi ini **tidak bisa** dideploy ke Vercel/serverless: WebSocket dan change feed butuh proses yang terus berjalan.

## Sandbox PHP & MySQL

Kode PHP/SQL **tidak pernah** dijalankan di proses server. Setiap peserta mendapat VM sendiri saat pertama kali menekan *Jalankan* atau membuka terminal:

```
Browser ── WS /ws (sandbox.run) ───────┐
        └─ WS /ws/terminal (PTY, xterm) ┤
                                       ▼
                      Bun ── docker exec ──► codencreatif-vm-<id>   (PHP 8.5, klien MySQL; tanpa internet)
                                                   │  jaringan internal "codencreatif-sandbox"
                                                   ▼
                                            codencreatif-mysql      (MySQL 8.4; 1 database + 1 user per peserta)
```

- **VM**: image Alpine (±100 MB) dibangun otomatis dari `server/sandbox/image.ts` saat server start. Root filesystem read-only, `/workspace` & home di tmpfs, semua capability di-drop, user non-root, batas memori/CPU/PID, jaringan `--internal` (tidak bisa ke internet atau host).
- **Isolasi VM sungguhan**: set `SANDBOX_RUNTIME=kata-runtime` (Kata Containers, microVM KVM) atau `runsc` (gVisor) bila sudah terpasang di Docker. Tanpa itu, isolasi memakai container yang dikunci seperti di atas.
- **MySQL opsional**: bila server MySQL gagal start (mis. disk penuh), PHP tetap berjalan; runtime MySQL, `setup.sql`, dan terminal `mysql` menampilkan pesan bahwa MySQL belum tersedia. Server dicoba lagi tiap 5 menit.
- **MySQL**: satu server bersama; tiap peserta punya database `u_<hash>` dan user yang hanya bisa mengakses database itu. Database tetap tersimpan walau VM dimatikan; peserta bisa mengosongkannya sendiri.
- **Pengamanan MySQL** dari peserta yang iseng/pentest: root hanya bisa login lewat socket lokal (VM tidak bisa mencoba login root), hak peserta tanpa `EVENT`/`GRANT OPTION`/`FILE`, event scheduler dan binlog mati, hanya engine InnoDB (MEMORY/MyISAM dll. dinonaktifkan), file temp `ibtmp1` maks. 256 MB. Tiap 10 detik server mematikan query peserta yang berjalan lebih dari `SANDBOX_QUERY_SECONDS` (timeout klien tidak menghentikan query di server), dan database yang melebihi `SANDBOX_DB_QUOTA_MB` dibuat read-only sampai tabelnya di-`DROP` atau database di-reset. Saat flag server berubah, container MySQL dibuat ulang otomatis; data dan password root tetap.
- **Eksekusi**: batas 10 detik per run, keluaran maks. 200 KB, 20 run/menit per orang. Terminal maks. 3 per orang, 60 menit per sesi. VM idle dimatikan otomatis.
- PHP terhubung ke MySQL lewat `getenv('DB_HOST')`, `DB_NAME`, `DB_USER`, `DB_PASS`; di terminal cukup ketik `mysql`.

Butuh Docker di server, dan user yang menjalankan binary harus bisa mengakses Docker (grup `docker`). Variabel opsional:

| Variabel | Default | Keterangan |
|---|---|---|
| `SANDBOX_ENABLED` | `1` | `0` = matikan fitur PHP/MySQL |
| `SANDBOX_RUNTIME` | — | Runtime Docker untuk VM, mis. `kata-runtime` atau `runsc` |
| `SANDBOX_MYSQL_IMAGE` | `mysql:8.4` | Image server MySQL |
| `SANDBOX_MYSQL_DATA` | `codencreatif-mysql-data` | Volume Docker / path host untuk data MySQL; `tmpfs` = tidak persisten |
| `SANDBOX_MAX_VMS` | `30` | Jumlah VM aktif maksimal |
| `SANDBOX_IDLE_MINUTES` | `15` | VM tanpa aktivitas dimatikan setelah sekian menit |
| `SANDBOX_VM_MEMORY`, `SANDBOX_VM_CPUS` | `256m`, `0.5` | Batas resource per VM |
| `SANDBOX_DB_QUOTA_MB` | `50` | Ukuran maks. database per peserta; lebih dari itu jadi read-only |
| `SANDBOX_QUERY_SECONDS` | `15` | Query peserta yang lebih lama dari ini dimatikan di server |

Perkiraan resource: MySQL ±450 MB RAM, tiap VM aktif ±10–30 MB (maks. sesuai `SANDBOX_VM_MEMORY`).

MCP (scope `content`) mendapat tool `sandbox_run` dan `sandbox_reset_database` agar asisten AI bisa menguji kode awal/kunci jawaban latihan PHP/MySQL sebelum diterbitkan. Field `runtime` dan `starter_code.php` / `starter_code.sql` tersedia di `exercise_create` / `exercise_update`.

Uji integrasi (butuh Docker): `SANDBOX_TEST=1 SANDBOX_MYSQL_DATA=tmpfs bun test tests/sandbox.test.ts`. Test ini menghapus VM sandbox yang sedang jalan dan membuat ulang container `codencreatif-mysql` (volume data tidak disentuh), jadi matikan dev server dulu.

## Import peserta

Panitia → **Peserta** → unggah atau tempel data pendaftaran. Kolom (header tidak peka huruf besar/kecil, pemisah `,` atau `;`):

```csv
nama,nim,institusi
Budi Santoso,2205181001,Politeknik Negeri Medan
```

Atau JSON: `[{ "nama": "...", "nim": "...", "institusi": "..." }]`.

Setiap baris menjadi akun dengan email sintetis `NIM@peserta.trpl.invalid` dan kata sandi awal = NIM. NIM yang sudah terdaftar atau duplikat dilewati.

## Catatan keamanan

- Akses data dijaga **RLS** di database; pemeriksaan di UI hanya untuk tampilan.
- Bank soal dan kunci jawaban kuis tidak bisa dibaca peserta; soal diberikan lewat `start_quiz()` sesuai undian masing-masing.
- Peserta tidak bisa mengubah `role`, `nim`, atau `email` miliknya (trigger `protect_profile_columns`).
- Upload hanya menerima PNG/JPEG/WEBP/GIF (dicek dari isi file, bukan header), maks. 5 MB.
- Kode PHP/SQL peserta hanya berjalan di VM sandbox (lihat di atas); database MySQL antar peserta terpisah per user.
- Kata sandi awal = NIM bersifat lemah sampai peserta login dan menggantinya; panel Peserta menandai akun yang belum login.

## Troubleshooting

| Gejala | Penyebab / solusi |
|---|---|
| `SUPABASE_DB_URL kosong` saat start | Binary dijalankan dari folder tanpa `.env` |
| `change feed connected, but trigger notify_camp_change is missing` | Migration `20261001000000_realtime_notify.sql` belum dijalankan |
| Login: "Akun belum aktif" | Email belum terkonfirmasi — jalankan `supabase/seed.sql` atau matikan *Confirm email* di Supabase Auth |
| Import: "SUPABASE_SERVICE_ROLE_KEY belum diisi" | Isi secret key di `.env`, restart server |
| `Port 3000 sedang dipakai` | Server otomatis pindah port (lihat log), atau set `PORT` lain |
| Indikator navbar `offline` terus | Reverse proxy belum meneruskan WebSocket `/ws` |
| Lab/latihan PHP: "Docker daemon tidak bisa diakses" | Pasang Docker dan tambahkan user service ke grup `docker`, atau set `SANDBOX_ENABLED=0` |
| Terminal VM tidak tersambung | Reverse proxy belum meneruskan WebSocket `/ws/terminal` |
| Password di `SUPABASE_DB_URL` mengandung `@` | Didukung oleh server; untuk `psql` encode `@` menjadi `%40` |
