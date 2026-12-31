# Membuat ulang model warga

Skrip ini membuat `assets/people_{male,female}.json` dan `.webp` dari data MakeHuman.

- `MH_DATA`: folder `data` dari paket Ubuntu `makehuman-data` 1.1.1 (`usr/share/makehuman/data`)
- `MPFB_DATA`: folder `anny/data/mpfb2` dari paket PyPI `anny`

```
export MH_DATA=... MPFB_DATA=...
python3 build.py          # butuh numpy, scipy, pillow; hasil: male.png, male_raw.json, dst.
npm i meshoptimizer && node pack.mjs ../../assets
python3 -c "from PIL import Image; [Image.open(s+'.png').save(f'../../assets/people_{s}.webp', quality=86, method=4, alpha_quality=80, exact=True) for s in ('male','female')]"
```

Lisensi: berkas di paket Ubuntu tahun 2016 masih memuat catatan AGPL. Sejak September 2020 tim MakeHuman merilis semua aset intinya sebagai CC0, lihat
https://static.makehumancommunity.org/about/license.html dan https://static.makehumancommunity.org/oldsite/faq/what_changed_regarding_the_license_in_2020.html
