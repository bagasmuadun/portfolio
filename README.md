# Bagas Muadun — Portfolio

Website statis (GitHub Pages) + dashboard untuk mengelola case study, plugin/workflow, dan media GIF/video loop.

## Struktur

```
index.html            Halaman utama (Showreel → Works → Hub → Workflow → About → Contact)
work.html             Halaman case study  (work.html?slug=nama-project)
admin/                Dashboard  (bagasmuadun.github.io/portfolio/admin/)
data/site.json        Media showreel + 4 kartu Portfolio Hub
data/works.json       Daftar case study (teks Markdown + media)
data/tools.json       Creative Workflow: plugin, script, AI workflow
assets/css, assets/js Style & script bersama
assets/media/         Semua file upload (GIF, MP4, gambar)
tools/make-loop.sh    Konversi video → MP4/WebM/GIF loop yang ringan
```

## Memakai dashboard

1. Buka `https://bagasmuadun.github.io/portfolio/admin/`
2. Buat token sekali saja: https://github.com/settings/personal-access-tokens/new
   - Repository access: **Only select repositories → portfolio**
   - Permissions → **Contents: Read and write**
3. Tempel token di halaman Pengaturan → **Hubungkan**.
4. Edit / tambah case study, tool, atau GIF → klik **Publish**.
   Semua perubahan dikirim sebagai 1 commit, website ter-update ±1–2 menit kemudian.

Token hanya disimpan di browser kamu (localStorage).

## Menulis case study

Tab **Cerita** memakai Markdown:

```md
## The Challenge
Teks biasa, **tebal**, _miring_.

> Kutipan / insight penting

![Styleframe](assets/media/works/slug/styleframe.gif)
![Loop](assets/media/works/slug/breakdown.mp4)   ← .mp4 otomatis jadi video loop

https://www.youtube.com/watch?v=xxxxxxxxxxx      ← link sendirian di 1 baris = player
```

## Media GIF / loop

- **MP4 loop lebih baik dari GIF**: tampil identik (autoplay, tanpa suara, berulang) tapi 5–10x lebih kecil.
- Target: thumbnail/hub < 3 MB, showreel loop < 8 MB, lebar 1280 px.
- Konversi:
  ```bash
  ./tools/make-loop.sh showreel.mov 0:12 8      # mulai 0:12, durasi 8 detik
  ```
- Video panjang → YouTube/Vimeo, tempel link-nya (GitHub maks ±100 MB per file).

## Preview lokal

```bash
python3 -m http.server 8000
# buka http://localhost:8000
```
(Harus lewat server lokal, bukan klik dua kali file HTML, karena data dimuat via `fetch`.)
