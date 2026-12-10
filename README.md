# Zona Terakhir

Game **battle royale 2D** top-down yang bisa langsung dimainkan di browser (HTML5 Canvas + JavaScript murni, tanpa library dan tanpa proses build).

Kamu diterjunkan bersama 20–40 bot. Cari senjata, peluru, medkit, dan rompi. Zona aman (lingkaran) terus menyusut; di luar zona HP berkurang. Jadilah yang terakhir bertahan!

## Cara main

Buka `index.html` di browser (klik dua kali file-nya), atau jalankan server lokal:

```bash
python3 -m http.server 8000
# lalu buka http://localhost:8000
```

### Kontrol PC
| Tombol | Aksi |
|---|---|
| WASD / panah | Gerak |
| Shift (tahan) | Lari (menguras stamina) |
| Mouse | Membidik |
| Klik kiri (tahan) | Tembak |
| Klik kanan (tahan) | Bidik / scope: pandangan lebih jauh, tembakan lebih akurat, gerak lebih lambat |
| R | Isi peluru |
| E | Ambil / tukar senjata |
| Q | Pakai medkit (+50 HP) |
| 1 / 2 / scroll | Ganti senjata |
| M | Suara on/off |

### HP / Tablet
Joystick kiri untuk gerak, joystick kanan untuk membidik (tarik jauh untuk menembak). Tombol Lari, Scope, Ambil, Isi, Obat, Tukar ada di kanan layar (Lari dan Scope bisa dinyalakan/dimatikan).

## Fitur
- Peta 4000×4000 acak tiap ronde: bangunan, peti, batu, pohon, semak (bersembunyi di semak membuatmu sulit terlihat)
- 5 senjata: Pistol, SMG, Shotgun, Senapan Serbu, Sniper
- Lari dengan stamina, bidik (ADS) dengan scope 2x / 4x / 8x untuk mengintai musuh dari jauh
- Loot: peluru, medkit, rompi pelindung (menyerap 60% damage), scope
- Zona menyusut 6 fase dengan damage yang makin besar
- Bot AI: menjarah, bertarung sambil bergerak menyamping, kabur saat sekarat, masuk ke zona aman
- 3 tingkat kesulitan (Mudah 20, Normal 30, Sulit 40 pemain)
- Minimap, kill feed, mode menonton setelah tersingkir, efek suara sintetis

## Struktur
- `index.html` — halaman dan menu
- `style.css` — tampilan menu/overlay
- `game.js` — seluruh logika game
