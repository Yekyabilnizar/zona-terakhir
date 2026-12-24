# Zona Terakhir

## Main sekarang

- **Laptop / PC / HP (browser):** https://yekyabilnizar.github.io/zona-terakhir/
- **Pasang di HP Android:**
  - Cara 1: buka link di atas pakai Chrome, ketuk tombol "Pasang di HP / laptop" (atau menu ⋮ > "Tambahkan ke layar utama"). Game terbuka layar penuh dan landscape seperti aplikasi.
  - Cara 2 (APK): unduh `ZonaTerakhir.apk` dari [Releases > android-terbaru](https://github.com/Yekyabilnizar/zona-terakhir/releases/tag/android-terbaru), lalu buka file-nya di HP untuk memasang.
- Laptop pakai keyboard dan mouse, HP pakai tombol sentuh (bisa diatur posisinya di Opsi).

Game dan APK dibangun otomatis oleh GitHub Actions setiap ada perubahan di `main` (`.github/workflows/web.yml` dan `.github/workflows/android.yml`). Folder `unity/` adalah percobaan lama dan tidak dipakai lagi; build Unity-nya sudah dimatikan.

Game **battle royale 3D orang ketiga** yang bisa langsung dimainkan di browser. Dibuat dengan [Three.js](https://threejs.org) (sudah disertakan di `vendor/`), tanpa proses build.

Kamu diterjunkan ke sebuah pulau bersama 34 sampai 60 bot. Cari senjata, peluru, helm, rompi, scope, dan obat, lalu naik mobil untuk mengejar zona. Zona aman terus menyusut, dan di luar zona HP-mu berkurang. Jadilah yang terakhir bertahan!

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
| Shift | Lari |
| Spasi | Lompat |
| C / Z | Jongkok / tiarap |
| Mouse | Melihat / membidik |
| Klik kiri | Tembak (tahan untuk otomatis) |
| Klik kanan | Bidik / scope (klik = tetap, tahan = sementara) |
| R | Isi peluru |
| B | Ganti mode tembak (otomatis / tunggal) |
| F | Ambil barang / naik-turun mobil / naik-lepas zipline |
| 1 / 2 / 3, scroll | Ganti senjata |
| X | Simpan senjata (tangan kosong) |
| 7 / 8 / 9 / 0 | Perban / P3K / Medkit / Minuman energi |
| Tab | Tas |
| M | Peta |
| V | Orang pertama / orang ketiga |
| N | Suara on/off |
| Mobil | W/S gas-rem, A/D belok, Spasi rem tangan, F turun |

### HP / Tablet (mode landscape)
Joystick kiri untuk gerak (dorong jauh ke atas untuk lari), geser layar kanan untuk melihat. Tombol TEMBAK ada di kanan dan kiri. Tombol lainnya: BIDIK, Lompat, Jongkok, Tiarap, Isi, Obat, Lari, Tas, FPP/TPP, dan Naik mobil / Zipline (muncul saat dekat mobil atau tiang zipline). Saat menyetir: tombol ◀ ▶ di kiri untuk belok (joystick juga bisa), tombol GAS dan REM/MUNDUR di kanan. Kamera otomatis kembali ke belakang mobil. Ketuk minimap untuk membuka peta besar.

## Fitur
- Pulau berbentuk alami (garis pantai berkelok, pantai pasir, air dangkal) yang diacak tiap ronde: jalan raya, kota dengan rumah berjendela dan beratap, kontainer, peti, pohon, batu, semak
- Karakter manusia bersendi (kepala, badan, lengan, kaki) dengan helm, rompi, tas, dan animasi jalan, lari, jongkok, tiarap, mengemudi
- 7 senjata dengan 5 jenis peluru: Pistol P9, SMG Kilat, Shotgun S12, Senapan AR-5, Senapan RK-7, DMR Garuda, Sniper Elang
- Peluru 3D dengan bullet drop, recoil, headshot, damage berkurang di jarak jauh, mode tembak otomatis/tunggal
- Red dot dan scope 2x / 3x / 4x / 6x / 8x
- Helm dan rompi level 1–3 dengan ketahanan, obat (perban, P3K, medkit), minuman energi (boost)
- Mobil sedan, pikap, dan jip yang semuanya bisa dikendarai, ditabrakkan, ditembak, dan meledak; mobil ikut miring di tanjakan
- Peta berkontur: bukit, lembah, jalan dan rumah di tanah rata, minimap dengan garis kontur
- Suara langkah kaki (rumput, aspal, lantai), mesin mobil bergigi, decit ban, pintu mobil
- Layar masuk dan lobby: karakter 3D, statistik, level/XP, ganti baju, pilih tingkat kesulitan
- Menu Opsi: sensitivitas kamera dan bidik, volume, kualitas grafis, ukuran dan transparansi tombol, atur posisi tombol HP dengan cara digeser
- Suara tembakan musuh tampil di minimap, peta besar, dan kompas (panah di tepi minimap kalau jauh)
- Grafis: atap rumah miring dengan cerobong, kusen jendela, pohon rimbun, rumput dan bunga, laut bergerak yang memantulkan langit, bahu jalan dan marka tepi
- Zona menyusut 6 fase, minimap, peta besar, kompas, kill feed, mode menonton
- Bot AI: menjarah, bertarung sambil jongkok/tiarap, memakai scope, lari ke zona, mengobati diri
- 3 tingkat kesulitan (Klasik: Mudah 34, Normal 48, Sulit 60 bot)
- Peta futuristik: jalan berkelok dan jalan lingkar mengelilingi pulau, kereta layang yang berkeliling dan berhenti di 2 stasiun, menara kaca dengan lampu neon, rumah modern beratap panel surya, lampu jalan
- Semua benda padat (kecuali tumbuhan): bisa mendarat dan berdiri di atap rumah, menara, kontainer, peti, batu, rel layang, peron dan atap stasiun, atap kereta (ikut terbawa); bisa memanjat peti/tembok rendah dengan lompat; jatuh dari tempat tinggi melukai
- Menembak nyaman: bantuan bidik (Mati/Ringan/Kuat, bawaan Kuat di HP), recoil naik halus lalu kembali sendiri, crosshair bergaris tepi yang memerah saat di atas musuh, tanda kena / headshot / eliminasi, angka damage
- Awal pertandingan naik pesawat: pilih tempat terjun, terjun bebas, parasut terbuka otomatis, jalur pesawat tampil di peta
- Lobby bersuasana senja di landasan pesawat, musik lobby, misi harian, hadiah harian, tips, dan tutorial untuk pemain baru
- Layar hasil: peringkat, eliminasi, headshot, waktu, XP, dan misi yang selesai
- Sungai berkelok dari pantai ke pantai (bisa diseberangi dengan berjalan kaki pelan) dengan jembatan di setiap persimpangan jalan: lantai rata, pagar berlampu neon, tiang penyangga; orang, bot, dan mobil bisa lewat
- Tata letak jalan baru: jalan lingkar pantai, lingkar dalam di pusat kota, 4 jalan raya melengkung dari pusat ke pantai, 1 jalan panjang menyilang, lampu neon cyan di tepi jalan
- Detail pulau: area bernama (Pusat Kota, bukit, stasiun, pelabuhan kontainer, mercusuar, muara) tampil di peta dan muncul saat dimasuki; rambu jalan, bangku, pagar rumah, ladang panel surya, kincir angin, menara air, pohon kelapa dan payung di pantai, alang-alang di tepi sungai
- Peta diperluas (580 m) dan ada Pelabuhan Sungai futuristik: sungai melebar dan lebih dalam di area pelabuhan (air beranimasi halus), dermaga beton dengan strip neon, kapal kargo 44 m (lambung, haluan, anjungan, cerobong, tumpukan kontainer) dan kapal tunda, derek gantri putih dengan kontainer menggantung, gudang bertenaga surya, menara kontrol, tiang lampu; jalan di depannya menjadi jembatan layang dengan tanjakan panjang dan tiang penyangga sehingga kapal bisa lewat di bawahnya
- Peta 1000 m dengan jumlah objek dan bot disesuaikan. Dermaga pelabuhan berupa tepian beton rata di tepi sungai. Semua jembatan menjadi jembatan layang bertiang (jika tanjakannya tidak menabrak jalan lain). Jalan bervariasi: dua jalan tol lebar 15 m (satu melintang berkelok, satu busur sabuk dengan jalan keluar) selain cincin, jalan dalam dan jalan radial
- Peta tetap (seed tetap, sama setiap main). Semua jembatan layang. Mobil hanya 17, semuanya di jalan dengan ruang kosong dan sudah dites bisa dikendarai. Jalan akses ke Pelabuhan Sungai. Tangga stasiun baru: anak tangga nyata, pagar neon, landai dan mulus
- Feel menembak baru: suara tembakan berlapis per senjata (retak, badan, dentum rendah, gema), suara isi ulang dan tanda kena (kepala beda), pantulan senjata dan recoil lebih terasa, scope memudar halus dengan sedikit goyangan napas
- Komplek Perumahan "Permata": rumah modern rapi menghadap jalan, jalan dalam, trotoar, taman, air mancur, pagar, gerbang, bangku, dan jalan akses ke jalan utama
- Kota lebih padat: 18 menara kaca dan blok bangunan rapat di pusat kota
- Stasiun layang baru berupa gedung besar (lobi bisa dimasuki, atrium kaca, kanopi, plaza, papan nama) dengan jalan akses langsung ke kaki tangga stasiun
- Pelabuhan: gedung terminal bisa dimasuki, kapal kargo 56 m dengan dek utama yang bisa dijalani lewat tangga/dermaga, rumah dek (anjungan) bisa dimasuki, tumpukan kontainer solid. Seed peta tetap sekarang 9
- Tidak ada simpang 4 datar: jalan yang bersilang dipotong menjadi simpang 3 (termasuk di komplek). Semua rumah, gedung, dan stasiun berlantai 2 dengan tangga di dalam. Lantai 2 stasiun punya jembatan layang langsung ke tangga peron. Trotoar di semua jalan biasa, jalan akses stasiun/pelabuhan dirapikan agar tidak menyilang jalan lain
- Persilangan bertingkat: di setiap persilangan jalan, satu jalan naik jadi jembatan layang dan jalan lain lewat underpass di bawahnya (orang dan mobil bisa di atas dek maupun di kolong). Jalan tol punya viaduct panjang (sekitar 800 m jalan melayang). Area stasiun diratakan dan dibersihkan, pintu kaca, jembatan kaca tertutup dari lantai 2 ke tangga peron
- Rel kereta layang dinaikkan: minimal 7 m di atas dek jembatan layang dan sekitar 9 m di atas jalan, jadi mobil dan pemain lewat di bawahnya tanpa nyangkut. Gedung stasiun besar kini 3 lantai (dua tangga di dalam) dan jembatan kaca ke peron keluar dari lantai 3. Lantai plaza stasiun tidak berkedip lagi
- Perbaikan stasiun dan jembatan layang: jembatan kaca dari lantai 3 kini mendarat langsung di peron. Lantai plaza tidak lagi menumpuk dengan lantai gedung, dan pelat antar lantai memakai beton polos. Di jembatan layang, aspal mengikuti profil dek sehingga tidak ada lagi pita putih yang menembus jalan, dan trotoar tidak memotong simpang
- Mobil di jembatan layang: pengemudi tidak lagi melayang di atas mobil dan kamera tidak jatuh ke kolong dek. Naik atau turun mobil di atas dek tetap di dek, dan mobil di dek tidak bisa diambil dari kolong. Jembatan kaca stasiun kini bening (samping dan atap) tetapi padat: dinding kaca, atap, dan lantainya tidak bisa ditembus
- Kunci mouse: kalau browser menolak kunci kursor (misalnya klik terlalu cepat setelah menekan Esc), game tidak lagi menyerah selamanya. Klik berikutnya atau menutup tas akan mengunci kursor lagi, jadi putaran kamera kembali tanpa batas
- Pagar jembatan padat: tiang pagar lebih rapat dan selalu berdiri di dek (juga di tanjakan), mobil cepat dihitung bertahap sehingga tidak bisa menembus pagar, dan tepi luar dek di tikungan tidak lagi dianggap lubang
- Rel kereta kini berkelok-kelok (sekitar 10% lebih panjang) dan naik turun 7 sampai 13 m, tetap rendah dan datar di dekat stasiun, dan menghindari komplek perumahan, pelabuhan, serta jalan layang. Gerbong pertama dan terakhir punya kursi panorama di balik kaca depan/belakang: tekan F untuk duduk dan ikut berkeliling, F atau Spasi untuk berdiri
- Rel dan kereta: tiang penyangga rel tidak lagi menembus gerbong (dulu pemain bisa terlempar keluar di ujung kereta), pinggir rel punya dinding kaca dan pegangan yang padat (peron tetap terbuka untuk naik kereta), dan jalan menuju Stasiun Selatan kini tanjakan landai sepanjang 110 m yang rata, bukan lereng curam yang miring
- Tampilan lebih modern: karakter memakai helm dengan visor dan lampu neon (biru untuk pemain, merah untuk bot), rompi pelat, ransel tipis, dan pelindung lutut. Senjata dua warna dengan garis lampu. Pesawat diganti jet angkut dua mesin dengan ekor T, pintu belakang terbuka, garis neon, dan lampu kedip. Saat terjun bebas karakter tengkurap dengan pose lengan dan kaki terbuka, lalu parasut sayap modern mengembang dengan animasi dan karakter memegang tali kemudi. Parasut langsung hilang begitu mendarat
- Stasiun dan detail: stasiun kini dipilih di posisi yang tangganya tidak tertimpa rel yang menikung, bawah atap peron punya plafon terang dengan lampu LED (dulu terlihat seperti bidang gelap), dan tulisan kunci mouse hanya muncul 4 detik. Kaki saat berparasut tidak lagi menyilang, pesawat tidak terlihat bolong dari belakang, dan berlari di gerbong saat kereta menurun tidak membuat pemain terlepas
- Grafis lebih tajam di HP: resolusi render dinaikkan (Sedang 1,5x, Tinggi 2x, opsi baru Ultra memakai resolusi penuh layar), HP kini memakai Tinggi secara bawaan, penurunan resolusi otomatis saat FPS turun dibatasi dan naik lagi begitu lancar, dan tekstur tanah lebih tajam dari sudut miring
- Lobby baru: hangar modern dengan lantai beton mengkilap, panel dinding dan lampu LED, pintu besar ke apron tempat jet angkut menunggu, sedan pajangan, dan tas perlengkapan. Karakter memakai perlengkapan lengkap di lobby. Tombol lobby didesain ulang dengan ikon garis, panel kaca gelap, satu warna aksen biru muda, dan animasi halus; tata letak HP dirapikan supaya tidak ada yang terpotong
- HUD HP: semua tombol in-game sekarang ikon (tembak, bidik, lompat, jongkok, tiarap, isi, obat, lari, tas, kamera, mobil, terjun, setir, gas, rem), tata letak baru yang tidak saling tumpuk, crosshair kembali di tengah layar. Performa HP: objek peta dibagi per petak supaya yang tidak terlihat tidak digambar, bot di belakang kamera tidak dianimasikan, jarak pandang HP dipangkas di balik kabut, dan resolusi turun lebih cepat saat lag
- Persiapan rilis offline: suara tembakan baru per senjata (ledakan tajam, dentum, suara mekanik, gema berlapis; versi dekat dan jauh) dan suara mesin mobil 4 silinder dengan perpindahan gigi, ban di aspal/rumput dan decit. Lobby: pilihan mode Klasik / Cepat / Sniper, Loker (8 seragam dan 8 skin senjata yang terbuka per level), Gudang senjata dengan statistik, Karier (11 pencapaian dan riwayat 20 pertandingan). Tampilan: seragam karakter bervariasi, tekstur logam/polimer/kayu pada senjata, pickup kabin ganda, ban membulat. Feel: senjata FPP dengan tangan (bidik, recoil, goyang saat jalan, lari, isi peluru), selongsong peluru terlempar, percikan bulat
- HD dan performa: tekstur HD baru (rumput, aspal, dinding, panel surya, lantai, peti, daun) 1024 px di HP dan 2048 px di PC/Ultra, normal map untuk tanah dan jalan, dibuat ulang dengan `python3 tools/gen_textures.py` (`TEX_SCALE=2` untuk set 2048). Draw call turun sekitar 40% dan segitiga sekitar 65%: benda statis digabung per petak peta, benda kecil berhenti digambar jauh di balik kabut, pohon jauh memakai versi ringan. Tidak ada fitur yang dihapus
- Lebih responsif dan peta lebih detail: kamera orang ketiga langsung ikut gerakan jari/mouse (hanya goyangan langkah yang dihaluskan), di HP bayangan diperbarui selang-seling, anti-aliasing dimatikan di layar tajam, dan resolusi otomatis turun lebih cepat saat berat. Jalanan kini punya bangku, tong sampah, hidran, rambu, halte bus, pot tanaman, tiang pembatas dan pembatas proyek; gedung punya AC dinding, kanopi toko, tandon air, kipas AC atap, parabola dan pagar atap. Semua detail digabung per petak 60 m (satu draw call per petak) dan disembunyikan di kejauhan.
- Siap Play Store: tombol kembali Android menutup tas/peta/panel atau membuka menu Jeda (match berhenti selama menu terbuka), game otomatis dijeda dan suara dimatikan saat aplikasi ditinggal, ikon baru (biasa, bulat, adaptif) dan layar pembuka Zona Terakhir, gambar toko di `store/`, nomor versi naik tiap build, dan AAB bertanda tangan untuk Play Console dibuat otomatis bila secret `ZT_KEYSTORE` dan `ZT_KEY_PASS` diisi di pengaturan repo.
- Fitur lobby baru: koin (dari pertandingan, misi harian, latihan dan hadiah login), hadiah login 7 hari beruntun (50 sampai 400 koin), seragam dan skin terkunci bisa dibeli langsung dengan koin di Loker, mode Latihan menembak 90 detik (sasaran diam dan berjalan pada 12–110 m, skor, akurasi, rekor), dan penghitung FPS di Opsi.
- Main lebih mulus: resolusi otomatis tidak lagi naik-turun (tiap perubahan bikin tersendat), geser kamera sentuh diterapkan rata per frame, bayangan di HP kembali diperbarui tiap frame, shader dikompilasi sebelum match dimulai, bantuan bidik tidak menahan geseran menjauh dari musuh, dan lapangan Latihan selalu bebas halangan.
- Granat dan granat asap, peredam, pegangan, dan magasin besar (tahan G untuk membidik lemparan, H ganti granat)
- Bot mengejar zona, berlindung, bereaksi ke suara tembakan, dan mengemudi
- Misi mingguan, koin tiap naik level, 13 seragam dan 13 skin senjata
- Waktu dan cuaca berganti tiap pertandingan: siang, senja, malam, hujan (bisa dikunci ke siang di Opsi)
- Cadangan progres lewat kode, kirim masukan, dan kebijakan privasi (`privasi.html`) di Opsi
- Rel kereta layang terlihat solid dari bawah (rusuk penyangga dan lampu neon)
- Bot berbaju merah supaya mudah dibedakan, dan tidak terlalu jago (bidikan meleset lebih sering, reaksi lebih lambat, damage ke pemain lebih kecil)
- Kereta bisa dimasuki: pintu geser terbuka di sisi peron saat berhenti, kursi panjang, tiang pegangan, lampu kabin, lorong antar gerbong; penumpang ikut terbawa
- Zipline dari puncak menara ke tanah dan antar bukit: dekati tiangnya lalu tekan F (atau tombol Zipline), lepas dengan F/Spasi
- Mobil sedan fastback modern: lampu LED tipis, lampu belakang menyambung, velg alloy (desain sendiri, tanpa logo merek)
- Lebih lancar: model mobil, kereta, dan barang digabung (draw call turun sekitar 4x), mobil jauh disembunyikan, resolusi menyesuaikan otomatis kalau HP berat
- Grafis lebih nyaman di mata: warna kalem, cahaya dan bayangan lembut, kabut jarak jauh, anti-gerigi di HP, pohon dan semak halus

## Struktur
- `index.html`: halaman dan menu
- `style.css`: tampilan menu, HUD, dan tombol sentuh
- `js/core.js`: renderer, data senjata/peluru/obat, langit, tekstur
- `js/details.js`: area bernama dan detail lingkungan
- `js/zipline.js`: zipline (kabel, tiang, meluncur)
- `js/models.js`: model senjata, mobil, item, dan model manusia cadangan buatan kode
- `js/rig.js`: karakter 3D realistis dengan kerangka (skeleton): animasi diam/jalan/lari, IK tangan untuk memegang dan membidik senjata, jongkok, tiarap, reload, heal, duduk di mobil
- `js/roads.js`: jalan berkelok, jalan lingkar, rel kereta layang
- `js/world.js`: pembuatan peta, gedung, tabrakan, loot
- `js/train.js`: kereta dan stasiun
- `js/solid.js`: permukaan yang bisa diinjak, gravitasi, tabrakan bertinggi
- `js/aim.js`: recoil, bantuan bidik, crosshair, tanda kena
- `js/entities.js`: pemain, bot AI, zona, pertarungan
- `js/vehicles.js`: mobil
- `js/fx.js`: peluru, efek, suara
- `js/hud.js`: HUD, peta, tas
- `js/lobby.js`: login, lobby, opsi, pengaturan tombol
- `js/missions.js`: misi harian dan hadiah harian
- `js/music.js`: musik lobby buatan kode (Web Audio)
- `js/drop.js`: pesawat, terjun bebas, dan parasut
- `js/main.js`: kamera, loop utama, kontrol PC dan HP
- `js/weather.js`: waktu dan cuaca
- `js/gear.js`: granat dan aksesori senjata
- `js/nav.js`: pencarian jalan bot
- `js/guide.js`, `js/log.js`: petunjuk pemain baru, masukan, catatan error
- `js/save.js`: kode cadangan progres
- `js/pwa.js`, `sw.js`, `manifest.webmanifest`, `icons/`: supaya bisa dipasang di HP sebagai aplikasi dan jalan tanpa internet
- `vendor/three.min.js`: Three.js r158 (lisensi MIT, lihat `vendor/three-LICENSE`)
- `vendor/gltf-bundle.js`: GLTFLoader, SkeletonUtils, BufferGeometryUtils dari three.js r158 (MIT), dibungkus jadi script biasa
- `assets/soldier.json`: model prajurit contoh dari repositori three.js (`examples/models/gltf/Soldier.glb`, dikonversi ke glTF JSON; karakter dan animasi dari Mixamo)
