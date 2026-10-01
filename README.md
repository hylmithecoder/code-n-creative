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
- **Progres tim** per latihan (siapa yang sudah lulus) — realtime
- Klaim **e-sertifikat** setelah jumlah latihan lulus memenuhi syarat path; sertifikat bisa dicetak/PDF dan diverifikasi lewat tautan publik

**Panitia**
- Import peserta dari CSV/JSON pendaftaran
- Kelola learning path & syarat sertifikat
- Buat jadwal, tugas, dan kuis (bank soal + jumlah soal per peserta)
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

Reverse proxy harus meneruskan WebSocket di `/ws`. Contoh nginx:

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
| Password di `SUPABASE_DB_URL` mengandung `@` | Didukung oleh server; untuk `psql` encode `@` menjadi `%40` |
