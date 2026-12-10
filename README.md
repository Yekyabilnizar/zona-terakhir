# Zona Terakhir

Game **battle royale 3D orang ketiga** yang bisa langsung dimainkan di browser. Dibuat dengan [Three.js](https://threejs.org) (sudah disertakan di `vendor/`), tanpa proses build.

Kamu diterjunkan ke sebuah pulau bersama 20–40 bot. Cari senjata, scope, peluru, medkit, dan rompi. Zona aman terus menyusut, dan di luar zona HP-mu berkurang. Jadilah yang terakhir bertahan!

## Cara main

Buka `index.html` di browser (klik dua kali file-nya), atau jalankan server lokal:

```bash
python3 -m http.server 8000
# lalu buka http://localhost:8000
```

### Kontrol PC (klik layar untuk mengunci mouse)
| Tombol | Aksi |
|---|---|
| WASD | Gerak |
| Mouse | Melihat / membidik |
| Klik kiri (tahan) | Tembak |
| Klik kanan (tahan) | Bidik (ADS). Kalau punya scope 2x/4x/8x, masuk ke tampilan scope orang pertama |
| Shift (tahan) | Lari (menguras stamina) |
| Spasi | Lompat |
| R | Isi peluru |
| E | Ambil / tukar senjata |
| Q | Pakai medkit (+50 HP) |
| 1 / 2 / scroll | Ganti senjata |
| M | Suara on/off |
| Esc | Lepas mouse |

### HP / Tablet
Joystick kiri untuk gerak, geser di layar kanan untuk melihat. Tombol TEMBAK (bisa digeser sambil menembak untuk membidik), Scope, Lari, Lompat, Ambil, Isi, Obat, Tukar.

## Fitur
- Pulau 400×400 m yang diacak setiap ronde: bangunan, peti, dinding perlindungan, batu, pohon, dan semak untuk bersembunyi
- Kamera orang ketiga di atas bahu, dan scope orang pertama dengan zoom 2x / 4x / 8x
- 5 senjata: Pistol, SMG, Shotgun, Senapan Serbu, Sniper. Peluru bergerak dalam 3D, dan headshot memberi damage 1,8×
- Lari dengan stamina, lompat, akurasi lebih baik saat membidik dan diam
- Loot: peluru, medkit, rompi pelindung, scope
- Zona menyusut dalam 6 fase dengan damage yang makin besar
- Bot AI: menjarah, bertarung sambil bergerak ke samping, memakai scope, lari ke zona, kabur saat sekarat
- 3 tingkat kesulitan (Mudah 20, Normal 30, Sulit 40 pemain)
- Minimap, kompas, kill feed, dan mode menonton setelah tersingkir

## Struktur
- `index.html`: halaman dan menu
- `style.css`: tampilan menu dan tombol sentuh
- `game.js`: seluruh logika game dan grafis 3D
- `vendor/three.min.js`: Three.js r158 (lisensi MIT, lihat `vendor/three-LICENSE`)
