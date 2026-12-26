# Infernal Speedometer

Speedometer bertema neraka: tanduk batu, tengkorak bertanduk bermata bara, retakan lava, rune, api di zona merah, digit 7-segmen oranye, jarum bilah api, flask bahan bakar, dan pentagram untuk gigi. Mengikuti API `jgvrp-speedometer-template`.

## Struktur file
- `index.html`, `styles.css`, `script.js` — halaman utama (path relatif, jalan di GitHub Pages maupun Cloudflare Pages)
- `_headers` — konfigurasi Cloudflare Pages (tidak diubah dari template)
- `fonts/` — font Orbitron (lisensi OFL) yang disajikan lokal, karena CSP hanya mengizinkan `font-src 'self'`

Semua gambar dibuat dengan SVG dan CSS (tanpa file gambar atau dependensi eksternal).

## Fungsi (sama dengan template)
| Fungsi | Parameter | Tampilan |
|---|---|---|
| `setEngine(state)` | boolean | HUD hidup/mati, mata tengkorak, api, tulisan ENGINE OFF |
| `setSpeed(speed)` | number, **m/s** | digit 7-segmen |
| `setRPM(rpm)` | number **0–1** | jarum dan bara di busur, api makin besar |
| `setFuel(fuel)` | number 0–1 | isi flask (merah berkedip di bawah 15%) |
| `setHealth(health)` | number 0–1 | lencana HP + ikon mesin (kuning di bawah 60%, merah berkedip di bawah 30%) |
| `setGear(gear)` | string/number, `0` = netral/mundur | di dalam pentagram (`N/R` untuk 0) |
| `setHeadlights(state)` | 0 mati, 1 nyala, 2 lampu jauh | ikon trisula |
| `setLeftIndicator(state)` / `setRightIndicator(state)` | boolean | panah di samping KM/H |
| `setSeatbelts(state)` | boolean | ikon sabuk (`false` = merah berkedip) |
| `setSpeedMode(mode)` | 0 KMH, 1 MPH, 2 Knots | satuan di bawah digit |
| `setOdometer(distance)` | number, **mil** | tampil sebagai KM/MI/NM sesuai mode |

Fungsi aman dipanggil sebelum DOM siap; nilainya disimpan lalu dirender setelah halaman siap.

## Pengaturan
Ubah `CONFIG` di bagian atas `script.js`:
- `scale` — ukuran HUD (default `0.45`, sekitar 340×350 px di pojok kanan bawah). Bisa juga lewat URL, misalnya `index.html?scale=0.4`.
- `margin` — jarak HUD dari tepi layar (default `5` px).
- `rpmFull` — RPM saat `setRPM(1)` (skala 0–9), `redline` — awal zona merah dan api penuh.
- `engineAnim`, `bootMs` — animasi mesin mati/hidup.

HUD otomatis mengecil jika area tampil (iframe) lebih kecil dari ukurannya.

## Animasi mesin
- `setEngine(false)`: HUD berkedip lalu meredup, jarum turun pelan ke 0, api padam, mata tengkorak dan ikon status (lampu, gear, sabuk, bensin, HP) meredup, muncul **ENGINE OFF**.
- `setEngine(true)` setelah mati: HUD berkedip dan jarum menyapu ke ujung lalu kembali (self-test).
- Panggilan pertama `setEngine(...)` langsung menampilkan keadaan akhir tanpa animasi.

## Contoh
```javascript
setEngine(true);
setSpeed(25);          // 25 m/s
setRPM(0.6);
setFuel(0.75);
setHealth(0.9);
setGear(3);
setHeadlights(1);
setLeftIndicator(true);
setSeatbelts(true);
setSpeedMode(0);       // KMH
setOdometer(123.4);    // 123.4 mil
```
