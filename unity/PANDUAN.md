# Zona Terakhir: versi Unity (C#)

Folder ini berisi port game **Zona Terakhir** dari JavaScript/Three.js ke **Unity (C#)**. Versi web di folder utama repo tetap ada dan tidak diubah.

> **Status:** sudah dicoba jalan di Unity 6.7 (6000.7.0f1). Kalau muncul bar merah di bawah layar game atau error di **Console**, kirim screenshot-nya.

> **Tidak mau memasang Unity?** Folder `unity/` ini adalah proyek Unity lengkap, dan GitHub bisa membuat game-nya (Android, Web, Windows) secara otomatis. Lihat bagian **0. Build di GitHub** di bawah.

## 0. Build di GitHub (tanpa Unity di laptop)

Setiap ada perubahan di folder `unity/` pada branch `main`, GitHub Actions (workflow **Build game**) otomatis membuat:

| Hasil | Untuk | Tempat mengunduh |
|---|---|---|
| `ZonaTerakhir.apk` | HP Android | **Releases > Zona Terakhir (build terbaru)** |
| `ZonaTerakhir-Windows.zip` | Laptop Windows | **Releases > Zona Terakhir (build terbaru)** |
| Versi Web | Laptop & HP lewat browser | GitHub Pages, alamat `https://<akun>.github.io/zona-terakhir/unity/` (hanya jika repo publik) |

### Sekali saja: isi 3 secret lisensi Unity

Unity butuh lisensi (Personal gratis) untuk build. Isi di repo GitHub: **Settings > Secrets and variables > Actions > New repository secret**.

1. **UNITY_EMAIL**: email akun Unity kamu.
2. **UNITY_PASSWORD**: password akun Unity kamu.
3. **UNITY_LICENSE**: isi file lisensi Unity dari laptop yang pernah membuka Unity:
   - Windows: buka `C:\ProgramData\Unity\Unity_lic.ulf` dengan Notepad (folder `ProgramData` tersembunyi, ketik saja alamatnya di File Explorer).
   - Mac: `/Library/Application Support/Unity/Unity_lic.ulf`
   - Salin **seluruh** isinya (dari `<?xml` sampai akhir) ke kolom secret.

### Menjalankan build

- Otomatis setiap ada perubahan di `unity/` pada `main`, atau
- Manual: tab **Actions > Build game > Run workflow**.

Build makan waktu sekitar 30–60 menit. Kalau gagal, buka run-nya di tab **Actions** dan kirim screenshot langkah yang merah.

### Versi Web (link untuk dimainkan)

GitHub Pages gratis hanya untuk repo **publik**. Jika repo dijadikan publik (**Settings > General > Danger Zone > Change visibility**), aktifkan **Settings > Pages > Source: GitHub Actions**, lalu jalankan ulang workflow. Halaman utama Pages berisi versi JS, dan versi Unity ada di `/unity/`.

### Pengaturan yang dibuat otomatis

Skrip `Scripts/Editor/ZonaBuild.cs` menyiapkan URP, material, scene, kabut, nama aplikasi `com.zonaterakhir.game`, Android 64-bit (IL2CPP), dan kompresi Web. Menu yang sama juga ada di Unity: **Zona Terakhir > Build Android / Web / Windows**.

## Isi

Semua gameplay versi web sudah dipindahkan ke C#:

- Pulau 500×500 m yang diacak tiap ronde: 4 jalan raya, kota, bukit, kontainer, peti, pohon, batu, semak, tiang listrik
- 25 / 35 / 45 pemain (Mudah / Normal / Sulit), bot AI yang menjarah, bertarung, jongkok/tiarap, pakai scope, lari ke zona, dan mengobati diri
- 7 senjata dan 5 jenis peluru, bullet drop, recoil, headshot, damage berkurang di jarak jauh, mode otomatis/tunggal
- Red dot dan scope 2x–8x, helm dan rompi level 1–3, perban, P3K, medkit, minuman energi
- 16 mobil (sedan, pikap, jip) yang bisa dikendarai, ditabrak, ditembak, dan meledak
- Zona menyusut 6 fase, minimap, peta besar, kompas, tanda tembakan musuh di minimap, peta, dan kompas
- Layar masuk (nama), lobi (level/XP, statistik, ganti baju, tingkat kesulitan), menu Opsi, dan pengatur posisi tombol HP
- Kontrol PC (mouse + keyboard) dan HP (joystick, tombol sentuh, GAS/REM/◀ ▶ saat menyetir)
- Suara tembakan, langkah, mesin, decit ban, pintu, ledakan (dibuat dari kode, tanpa file audio)

Semua grafis dibuat langsung dari kode C#, tanpa perlu mengimpor aset:

- **Karakter penyintas**: helm militer dengan visor gelap dan tali dagu, kemeja lengan digulung dengan saku dada, syal, tali bahu kulit, sabuk + holster paha, sarung tangan tanpa jari, jeans, sepatu bot, dan senapan cadangan tersampir di punggung. Warna baju, celana, syal, dan kulit bisa diganti di lobi, dan karakternya tampil 3D di lobi.
- **Mobil** berbentuk asli: kap dan bagasi miring, kabin kaca, atap, garis pintu, spion, pelat nomor, spakbor.
- **Senjata** dengan bentuk berbeda per jenis (pistol, SMG, shotgun, senapan, DMR, sniper).
- **Alam**: rumput dan bunga di seluruh pulau, pohon rindang bercabang, cemara bertingkat, semak dan batu tidak beraturan.
- **Kamera sinematik (URP)**: langit prosedural, tonemapping ACES, bloom, koreksi warna, vignette (memerah saat HP rendah), anti-aliasing, bayangan bertingkat. Semuanya mengikuti **Opsi > Kualitas grafis**.

Kalau nanti ingin lebih realistis lagi (model hasil scan, animasi motion capture), bagian "Membuat grafis realistis" di bawah menjelaskan cara menggantinya dengan aset.

## 1. Yang perlu dipasang

1. **Unity Hub**: https://unity.com/download
2. Lewat Unity Hub > **Installs** > **Install Editor**, pilih **Unity 6.3 LTS** (atau Unity 6 LTS yang terbaru).
3. Saat memilih modul, centang **Android Build Support** beserta **OpenJDK** dan **Android SDK & NDK Tools**. Untuk iPhone, centang **iOS Build Support** (build iOS butuh Mac dengan Xcode).

## 2. Membuat proyek dan memasukkan game

1. Di Unity Hub klik **New project**, pilih template **Universal 3D** (URP), beri nama, lalu **Create project**.
2. Tutup dulu Unity Editor-nya (atau biarkan terbuka, sama saja).
3. Salin folder **`unity/Assets/ZonaTerakhir`** dari repo ini ke folder **`Assets`** di proyek baru. Hasilnya: `NamaProyek/Assets/ZonaTerakhir/Scripts/...`
4. Buka proyeknya di Unity. Tunggu sampai selesai mengimpor dan tidak ada error di **Console**.
5. Di menu atas klik **Zona Terakhir > Siapkan Scene**. Ini akan:
   - membuat material URP di `Assets/ZonaTerakhir/Resources` (supaya ikut ter-build),
   - membuat scene `Assets/ZonaTerakhir/Scenes/ZonaTerakhir.unity` dan menjadikannya scene pertama di build,
   - mengunci HP ke mode landscape.
6. Tekan **Play** (▶) di atas. Masukkan nama, pilih kesulitan, lalu **MAIN**.

Catatan: kalau kamu menekan Play di scene lain tanpa langkah 5, game tetap otomatis berjalan (GameManager dibuat sendiri), tetapi untuk build HP sebaiknya pakai langkah 5.

## 3. Kontrol

**PC** (klik layar untuk mengunci mouse, Esc untuk melepas)

| Tombol | Aksi |
|---|---|
| WASD | Gerak |
| Shift | Lari |
| Spasi | Lompat |
| C / Z | Jongkok / tiarap |
| Klik kiri | Tembak (tahan untuk otomatis) |
| Klik kanan | Bidik (klik = tetap, tahan = sementara) |
| R | Isi peluru |
| B | Mode tembak otomatis/tunggal |
| F | Ambil barang / naik-turun mobil |
| 1 / 2 / 3, scroll | Ganti senjata, X simpan senjata |
| 7 / 8 / 9 / 0 | Perban / P3K / Medkit / Minuman energi |
| Tab | Tas |
| M | Peta |
| V | Orang pertama / orang ketiga |
| N | Suara on/off |
| Mobil | W/S gas-rem, A/D belok, Spasi rem tangan, F turun |

**HP (landscape):** sentuh sisi kiri layar untuk joystick (dorong jauh ke atas untuk lari), geser sisi kanan untuk melihat. Tombol TEMBAK ada di kanan dan kiri (bisa digeser sambil menembak untuk membidik). Ketuk minimap untuk peta besar, ketuk slot senjata di bawah untuk ganti senjata. Saat menyetir: ◀ ▶ untuk belok, GAS dan REM di kanan. Posisi dan ukuran tombol bisa diatur di **Opsi > Atur posisi tombol HP**.

## 4. Build ke Android

1. Sambungkan HP ke komputer dengan kabel USB, lalu aktifkan **Opsi pengembang > USB debugging** di HP.
2. Di Unity buka **File > Build Profiles**, pilih **Android**, klik **Switch Platform** (sekali saja, agak lama).
3. Klik **Player Settings** dan periksa:
   - **Company Name** dan **Product Name** (nama aplikasi di HP)
   - **Other Settings > Scripting Backend: IL2CPP** dan **Target Architectures: ARM64** (wajib untuk Play Store)
   - **Minimum API Level**: biarkan bawaan
4. Pastikan scene `ZonaTerakhir` tercentang di daftar scene.
5. Klik **Build And Run** untuk langsung memasang ke HP, atau **Build** untuk membuat file `.apk`.
6. Untuk Play Store: centang **Build App Bundle (Google Play)** supaya menghasilkan `.aab`, lalu buat keystore di **Player Settings > Publishing Settings**.

Kalau game terasa berat di HP: **Opsi > Kualitas grafis > Rendah** mematikan bayangan.

## 5. Membuat grafis realistis

Semua tampilan dibuat dari kode, jadi setiap bagian bisa diganti satu per satu tanpa mengubah gameplay. Logika game memakai posisi `x, y` di tanah dan tinggi `h`. Di Unity itu menjadi `Vector3(x, h, y)`.

| Yang diganti | File | Caranya |
|---|---|---|
| Karakter | `Scripts/Visual/HumanModel.cs` | Impor karakter ber-rig (mis. dari Mixamo atau Asset Store), buat prefab dengan Animator. Di `Build()` buat prefab itu, lalu di `Sync()` isi parameter Animator: kecepatan (`e.spd`), `e.posture` (berdiri/jongkok/tiarap/duduk/mati), `e.ads`, `e.pitch`. |
| Senjata | `HumanModel.BuildGun()` | Ganti bentuk kotak dengan prefab senjata. Laras menghadap sumbu +Z. |
| Mobil | `Scripts/Visual/CarModel.cs` | Di `Create()` buat prefab mobil, lalu masukkan 4 roda ke daftar `wheels` dan 2 roda depan ke `frontPivots` agar roda tetap berputar dan berbelok. |
| Tanah, pohon, rumah | `Scripts/Visual/WorldBuilder.cs` | Ganti tekstur warna tanah, pakai model pohon/batu/rumah dari Asset Store di `BuildProps()` dan `BuildBuildings()`. Posisi tabrakan tetap diatur oleh `World.cs`. |
| Suara | `Scripts/Core/Sfx.cs` | Isi `Sfx.Clips["shot_rifle"]` dan seterusnya dengan AudioClip dari file .wav/.ogg. |
| Langit & cahaya | Scene | Ganti Skybox di **Window > Rendering > Lighting**, tambahkan **Global Volume** dengan Bloom, Tonemapping (ACES), dan Color Adjustments untuk tampilan sinematik. |
| Antarmuka | `Scripts/UI/Hud.cs` | HUD memakai IMGUI (tanpa aset). Bisa diganti uGUI atau UI Toolkit dengan font dan ikon sendiri. |

Aset gratis yang cocok untuk mulai: **Starter Assets - Third Person** (Unity), karakter dan animasi dari **Mixamo**, serta paket kendaraan dan lingkungan gratis di **Unity Asset Store**.

## 6. Struktur kode

| File C# | Asal di versi web | Isi |
|---|---|---|
| `Core/Data.cs` | `js/core.js` | Data senjata, peluru, obat, armor, zona, kesulitan |
| `Core/Types.cs` | `js/entities.js` | Kelas pemain/bot, loot, mobil, peluru, rintangan |
| `Core/GameManager.cs` | `js/main.js` | Alur lobi > main > selesai, loop update |
| `Core/InputWrap.cs` | `js/main.js` | Input keyboard/mouse/sentuh (Input System baru maupun lama) |
| `Core/Settings.cs` | `js/lobby.js` | Opsi, statistik, nama, posisi tombol (PlayerPrefs) |
| `Core/Sfx.cs` | `js/fx.js`, `js/vehicles.js` | Suara |
| `World/World.cs` | `js/world.js` | Pembuatan peta, tinggi tanah, tabrakan |
| `Gameplay/GameManager.Combat.cs` | `js/entities.js` | Zona, tembak, damage, loot, gerakan |
| `Gameplay/GameManager.Bots.cs` | `js/entities.js` | AI bot |
| `Gameplay/GameManager.Cars.cs` | `js/vehicles.js`, `js/fx.js` | Mobil dan peluru |
| `Gameplay/PlayerControl.cs` | `js/main.js` | Kontrol pemain dan kamera |
| `Visual/*.cs` | `js/models.js`, `js/world.js`, `js/fx.js` | Model, tampilan peta, efek, dinding zona |
| `UI/Hud.cs`, `UI/TouchUI.cs` | `js/hud.js`, `js/lobby.js`, `js/main.js` | HUD, menu, tombol sentuh |
| `Editor/ZonaSetup.cs` | baru | Menu **Zona Terakhir > Siapkan Scene** |

## 7. Bedanya dengan versi web

- Tabrakan dan peluru masih memakai sistem sendiri (sama persis dengan versi web), belum memakai Physics Unity. Ini sengaja supaya perilaku game sama. Nanti bisa dipindah ke Rigidbody/Collider kalau dibutuhkan.
- Karakter pemain selalu memakai helm sebagai gaya. Perlindungan kepala tetap berasal dari helm Lv.1–3 yang dipungut.
- Mobil: pengemudi duduk di kanan (seperti mobil di Indonesia).
