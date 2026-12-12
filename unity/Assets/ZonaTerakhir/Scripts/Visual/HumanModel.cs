// Model manusia bersendi (pengganti sementara dari bentuk dasar) + animasi prosedural:
// jalan, lari, jongkok, tiarap, duduk menyetir, mati, membidik, memukul.
// Untuk model realistis: ganti isi Build() dengan prefab ber-Animator (mis. dari Mixamo / Asset Store),
// lalu atur parameter Animator di Sync() (lihat PANDUAN.md).
using System.Collections.Generic;
using UnityEngine;

namespace ZonaTerakhir
{
    public class HumanModel : MonoBehaviour
    {
        Transform backGun; string backShown = ""; bool helmetAlways;
        Transform body, hips, spine, head, helmet, vest, armL, armR, foreL, foreR, thighL, thighR, shinL, shinR, gunHolder;
        readonly Dictionary<string, Transform> guns = new Dictionary<string, Transform>();
        Transform scopeT; int scopeShown = -1; string gunShown = "";
        float visYaw = float.NaN;
        bool headHidden, allHidden;

        static Material Metal => Mats.Get(new Color(0.13f, 0.13f, 0.14f), 0.55f, 0.6f);
        static Material WoodM => Mats.Get(new Color(0.42f, 0.26f, 0.14f), 0.3f, 0, Mats.TexBark);

        public static Look RandomLook()
        {
            return new Look
            {
                skin = U.Hex(U.Pick(Settings.SKINS)),
                shirt = U.Hex(U.Pick(Settings.SHIRTS)),
                pants = U.Hex(U.Pick(Settings.PANTS)),
                hair = Random.value < 0.8f ? U.Hex("#1a1410") : U.Hex("#5a3a20"),
                scarf = U.Hex(U.Pick(Settings.SCARVES)),
                gloves = Random.value < 0.5f,
            };
        }

        public static HumanModel Build(Look look, Transform parent)
        {
            var go = new GameObject("Orang");
            go.transform.SetParent(parent, false);
            var h = go.AddComponent<HumanModel>();
            h.Create(look);
            return h;
        }

        // Gaya "penyintas" orisinal: helm dengan visor, kemeja lengan digulung, syal, tali bahu,
        // sabuk kulit + holster paha, sarung tangan tanpa jari, jeans, sepatu bot, senapan di punggung.
        void Create(Look look)
        {
            var skin = Mats.Get(look.skin, 0.35f);
            var shirt = Mats.Get(look.shirt, 0.06f, 0, Mats.TexFabric, new Vector2(3, 3));
            var shirtDark = Mats.Get(look.shirt * 0.85f, 0.06f, 0, Mats.TexFabric, new Vector2(3, 3));
            var pants = Mats.Get(look.pants, 0.1f, 0, Mats.TexFabric, new Vector2(4, 4));
            var boot = Mats.Get(new Color(0.2f, 0.14f, 0.09f), 0.35f);
            var sole = Mats.Get(new Color(0.06f, 0.05f, 0.05f), 0.2f);
            var hairM = Mats.Get(look.hair, 0.1f);
            var leather = Mats.Get(new Color(0.33f, 0.22f, 0.14f), 0.35f);
            var leatherDark = Mats.Get(new Color(0.2f, 0.14f, 0.09f), 0.35f);
            var buckle = Mats.Get(new Color(0.7f, 0.68f, 0.62f), 0.8f, 1f);
            var scarf = Mats.Get(look.scarf, 0.05f, 0, Mats.TexFabric);
            var vestM = Mats.Get(new Color(0.33f, 0.37f, 0.27f), 0.1f, 0, Mats.TexFabric);
            var helmM = Mats.Get(new Color(0.24f, 0.27f, 0.22f), 0.4f, 0.15f);
            var visor = Mats.Get(new Color(0.05f, 0.06f, 0.07f), 0.95f, 0.6f);
            var packM = Mats.Get(new Color(0.4f, 0.36f, 0.25f), 0.08f, 0, Mats.TexFabric);
            var glove = Mats.Get(new Color(0.12f, 0.11f, 0.1f), 0.25f);
            Transform Bx(Material m, Transform p, float x, float y, float z, float w, float h, float d, float rx = 0, float ry = 0, float rz = 0)
                => Part.Make(Mats.Cube, m, p, new Vector3(x, y, z), new Vector3(w, h, d), new Vector3(rx, ry, rz));

            body = Part.Group("badan", transform, Vector3.zero);
            hips = Part.Group("pinggul", body, new Vector3(0, 0.95f, 0));
            Part.Make(Mats.Capsule, pants, hips, new Vector3(0, -0.03f, 0), new Vector3(0.2f, 0.17f, 0.21f), new Vector3(0, 0, 90));
            // sabuk kulit lebar + gesper, sabuk kedua miring dengan holster di paha kanan
            Bx(leather, hips, 0, 0.07f, 0, 0.345f, 0.055f, 0.225f);
            Bx(buckle, hips, 0, 0.07f, 0.115f, 0.06f, 0.045f, 0.012f);
            Bx(leatherDark, hips, 0, 0.0f, 0, 0.35f, 0.04f, 0.23f, 0, 0, -9);
            Bx(leatherDark, hips, 0.19f, -0.17f, 0.0f, 0.06f, 0.2f, 0.11f);            // holster
            Bx(leatherDark, hips, 0.19f, -0.27f, 0.0f, 0.065f, 0.025f, 0.12f);         // tali paha
            Bx(leather, hips, -0.13f, 0.03f, 0.1f, 0.07f, 0.08f, 0.05f);               // kantong
            spine = Part.Group("tulang_belakang", hips, new Vector3(0, 0.08f, 0));
            Part.Make(Mats.Capsule, shirt, spine, new Vector3(0, 0.22f, 0), new Vector3(0.35f, 0.26f, 0.21f));
            Part.Make(Mats.Capsule, shirt, spine, new Vector3(0, 0.36f, 0), new Vector3(0.17f, 0.23f, 0.22f), new Vector3(0, 0, 90));
            // saku dada dengan tutup
            foreach (float sx in new[] { -0.085f, 0.085f })
            {
                Bx(shirtDark, spine, sx, 0.33f, 0.108f, 0.085f, 0.085f, 0.012f);
                Bx(shirtDark, spine, sx, 0.375f, 0.112f, 0.09f, 0.025f, 0.014f);
            }
            for (int i = 0; i < 4; i++) Bx(buckle, spine, 0, 0.14f + i * 0.09f, 0.107f, 0.012f, 0.012f, 0.006f);   // kancing
            // kerah & syal
            Bx(shirt, spine, -0.05f, 0.5f, 0.06f, 0.06f, 0.045f, 0.03f, -25, 0, 25);
            Bx(shirt, spine, 0.05f, 0.5f, 0.06f, 0.06f, 0.045f, 0.03f, -25, 0, -25);
            Part.Make(Mats.Cyl, scarf, spine, new Vector3(0, 0.49f, 0.0f), new Vector3(0.15f, 0.03f, 0.14f));
            Bx(scarf, spine, 0.02f, 0.42f, 0.1f, 0.07f, 0.11f, 0.02f, 5, 0, 12);
            // tali bahu (depan & belakang), dipasang ke sabuk
            foreach (float sx in new[] { -0.11f, 0.11f })
            {
                Bx(leather, spine, sx, 0.27f, 0.112f, 0.035f, 0.42f, 0.012f, 0, 0, sx * -20);
                Bx(leather, spine, sx, 0.27f, -0.11f, 0.035f, 0.42f, 0.012f);
                Bx(leather, spine, sx * 1.15f, 0.47f, 0.0f, 0.04f, 0.012f, 0.22f);
            }
            vest = Part.Group("rompi", spine, Vector3.zero);
            Bx(vestM, vest, 0, 0.25f, 0, 0.4f, 0.36f, 0.26f);
            for (int i = -1; i <= 1; i++) Bx(vestM, vest, i * 0.1f, 0.15f, 0.14f, 0.08f, 0.1f, 0.05f);
            var pack = Part.Group("tas", spine, Vector3.zero);
            Bx(packM, pack, 0, 0.27f, -0.18f, 0.28f, 0.34f, 0.12f);
            Bx(leatherDark, pack, 0, 0.36f, -0.245f, 0.22f, 0.02f, 0.01f);
            backGun = Part.Group("senapan_punggung", spine, new Vector3(0.02f, 0.3f, -0.26f));
            backGun.localRotation = Quaternion.Euler(-90, 0, 35);
            Part.Make(Mats.Cyl, skin, spine, new Vector3(0, 0.53f, 0), new Vector3(0.1f, 0.05f, 0.1f));
            head = Part.Group("kepala", spine, new Vector3(0, 0.65f, 0.01f));
            Part.Make(Mats.Sphere, skin, head, Vector3.zero, new Vector3(0.19f, 0.235f, 0.215f));
            Part.Make(Mats.Sphere, skin, head, new Vector3(0, -0.07f, 0.03f), new Vector3(0.15f, 0.1f, 0.15f));     // rahang
            Part.Make(Mats.Sphere, hairM, head, new Vector3(0, 0.045f, -0.02f), new Vector3(0.2f, 0.19f, 0.21f));
            Bx(skin, head, 0, -0.005f, 0.105f, 0.03f, 0.05f, 0.04f, -10);                                              // hidung
            Part.Make(Mats.Sphere, skin, head, new Vector3(-0.098f, 0, 0), new Vector3(0.025f, 0.05f, 0.035f));       // telinga
            Part.Make(Mats.Sphere, skin, head, new Vector3(0.098f, 0, 0), new Vector3(0.025f, 0.05f, 0.035f));
            var eye = Mats.Get(new Color(0.1f, 0.08f, 0.06f), 0.6f);
            Part.Make(Mats.Sphere, eye, head, new Vector3(-0.038f, 0.02f, 0.094f), Vector3.one * 0.022f, null, false);
            Part.Make(Mats.Sphere, eye, head, new Vector3(0.038f, 0.02f, 0.094f), Vector3.one * 0.022f, null, false);
            Bx(hairM, head, -0.038f, 0.045f, 0.1f, 0.04f, 0.008f, 0.01f); Bx(hairM, head, 0.038f, 0.045f, 0.1f, 0.04f, 0.008f, 0.01f); // alis
            Bx(Mats.Get(look.skin * 0.75f, 0.4f), head, 0, -0.06f, 0.1f, 0.04f, 0.008f, 0.01f);                       // bibir
            // helm militer dengan visor gelap diturunkan, tali dagu, dan dudukan samping
            helmet = Part.Group("helm", head, Vector3.zero);
            Part.Make(Mats.Sphere, helmM, helmet, new Vector3(0, 0.045f, -0.01f), new Vector3(0.265f, 0.23f, 0.28f));
            Part.Make(Mats.Cyl, helmM, helmet, new Vector3(0, -0.005f, -0.01f), new Vector3(0.27f, 0.035f, 0.285f));  // tepi
            Bx(visor, helmet, 0, 0.005f, 0.125f, 0.2f, 0.07f, 0.03f, -8);
            Bx(helmM, helmet, 0, 0.048f, 0.12f, 0.21f, 0.025f, 0.04f, -8);                                           // engsel visor
            foreach (float sx in new[] { -0.13f, 0.13f })
            {
                Bx(helmM, helmet, sx, 0.02f, 0.06f, 0.025f, 0.06f, 0.07f);                                           // dudukan
                Bx(leatherDark, helmet, sx * 0.72f, -0.09f, 0.03f, 0.012f, 0.13f, 0.015f, 0, 0, sx > 0 ? 12 : -12); // tali dagu
            }
            Bx(helmM, helmet, 0, 0.11f, -0.05f, 0.05f, 0.03f, 0.12f);                                                // rusuk atas
            helmetAlways = look.helmetAlways;

            // lengan: kemeja digulung sampai siku, lengan bawah kulit, sarung tangan tanpa jari
            Transform Arm(float sx, out Transform fore)
            {
                var up = Part.Group(sx < 0 ? "lengan_kiri" : "lengan_kanan", spine, new Vector3(sx * 0.22f, 0.43f, 0));
                Part.Make(Mats.Capsule, shirt, up, new Vector3(0, -0.13f, 0), new Vector3(0.105f, 0.16f, 0.105f));
                Part.Make(Mats.Cyl, shirtDark, up, new Vector3(0, -0.26f, 0), new Vector3(0.11f, 0.03f, 0.11f));      // gulungan
                fore = Part.Group("siku", up, new Vector3(0, -0.29f, 0));
                Part.Make(Mats.Capsule, skin, fore, new Vector3(0, -0.12f, 0), new Vector3(0.075f, 0.14f, 0.075f));
                Part.Make(Mats.Cyl, glove, fore, new Vector3(0, -0.235f, 0), new Vector3(0.078f, 0.03f, 0.078f));     // pergelangan
                Part.Make(Mats.Cube, glove, fore, new Vector3(0, -0.29f, 0.0f), new Vector3(0.075f, 0.08f, 0.04f));
                Part.Make(Mats.Cube, skin, fore, new Vector3(0, -0.345f, 0.005f), new Vector3(0.07f, 0.04f, 0.035f), new Vector3(10, 0, 0)); // jari
                Part.Make(Mats.Cube, skin, fore, new Vector3(-sx * 0.04f, -0.29f, 0.02f), new Vector3(0.02f, 0.05f, 0.022f), new Vector3(0, 0, -sx * 30)); // jempol
                return up;
            }
            armL = Arm(-1, out foreL); armR = Arm(1, out foreR);
            // kaki: jeans dengan lipatan bawah, sepatu bot bertali
            Transform Leg(float sx, out Transform shin)
            {
                var th = Part.Group(sx < 0 ? "paha_kiri" : "paha_kanan", hips, new Vector3(sx * 0.1f, -0.05f, 0));
                Part.Make(Mats.Capsule, pants, th, new Vector3(0, -0.22f, 0), new Vector3(0.145f, 0.25f, 0.15f));
                shin = Part.Group("lutut", th, new Vector3(0, -0.44f, 0));
                Part.Make(Mats.Capsule, pants, shin, new Vector3(0, -0.18f, 0), new Vector3(0.125f, 0.21f, 0.125f));
                Part.Make(Mats.Cyl, boot, shin, new Vector3(0, -0.35f, 0), new Vector3(0.12f, 0.06f, 0.12f));
                Part.Make(Mats.Cube, boot, shin, new Vector3(0, -0.42f, 0.045f), new Vector3(0.115f, 0.09f, 0.25f));
                Part.Make(Mats.Cube, sole, shin, new Vector3(0, -0.47f, 0.045f), new Vector3(0.12f, 0.025f, 0.26f));
                return th;
            }
            thighL = Leg(-1, out shinL); thighR = Leg(1, out shinR);
            gunHolder = Part.Group("senjata", spine, new Vector3(0.08f, 0.36f, 0.3f));
        }

        // ---------- model senjata ----------
        Transform GetGun(string id)
        {
            if (guns.TryGetValue(id, out var g)) return g;
            g = BuildGun(id, gunHolder);
            guns[id] = g;
            return g;
        }
        public static Transform BuildGun(string id, Transform parent)
        {
            var D = Data.WEAPONS[id];
            var g = Part.Group(D.name, parent, Vector3.zero);
            var furn = D.wood ? WoodM : Mats.Get(new Color(0.09f, 0.09f, 0.1f), 0.25f);   // popor & pegangan (kayu atau polimer)
            var metal = Metal;
            var dark = Mats.Get(new Color(0.05f, 0.05f, 0.055f), 0.4f, 0.5f);
            Transform Box(Material m, float x, float y, float z, float w, float h, float l, float rx = 0) => Part.Make(Mats.Cube, m, g, new Vector3(x, y, z), new Vector3(w, h, l), new Vector3(rx, 0, 0));
            Transform Tube(Material m, float y, float z, float r, float l) => Part.Make(Mats.Cyl, m, g, new Vector3(0, y, z), new Vector3(r, l / 2, r), new Vector3(90, 0, 0));
            switch (D.kind)
            {
                case "pistol":
                    Box(metal, 0, 0.02f, 0.08f, 0.032f, 0.035f, 0.19f);        // slide
                    Box(dark, 0, -0.005f, 0.07f, 0.03f, 0.02f, 0.16f);         // rangka
                    Box(furn, 0, -0.06f, 0.0f, 0.03f, 0.1f, 0.045f, -12);      // pegangan
                    Box(dark, 0, -0.03f, 0.05f, 0.006f, 0.03f, 0.04f);         // pelindung pelatuk
                    Box(dark, 0, 0.042f, 0.16f, 0.006f, 0.008f, 0.008f);       // pejera
                    break;
                case "smg":
                    Box(metal, 0, 0, 0.12f, 0.045f, 0.065f, 0.3f);
                    Tube(dark, 0.01f, 0.33f, 0.022f, 0.12f);
                    Box(furn, 0, -0.07f, 0.05f, 0.035f, 0.09f, 0.04f, -15);
                    Box(dark, 0, -0.11f, 0.15f, 0.028f, 0.16f, 0.035f, 5);    // magasin panjang
                    Box(dark, 0, 0.0f, -0.12f, 0.02f, 0.02f, 0.2f);             // popor rangka
                    Box(dark, 0, -0.03f, -0.22f, 0.03f, 0.08f, 0.02f);
                    Box(dark, 0, 0.042f, 0.12f, 0.02f, 0.012f, 0.22f);          // rel
                    break;
                case "shotgun":
                    Tube(metal, 0.02f, 0.38f, 0.03f, 0.6f);                      // laras
                    Tube(dark, -0.015f, 0.32f, 0.028f, 0.45f);                   // tabung peluru
                    Box(furn, 0, -0.012f, 0.3f, 0.05f, 0.045f, 0.18f);          // pompa
                    Box(metal, 0, 0, 0.02f, 0.05f, 0.07f, 0.22f);               // receiver
                    Box(furn, 0, -0.04f, -0.2f, 0.045f, 0.08f, 0.28f, 8);       // popor
                    Box(furn, 0, -0.07f, -0.04f, 0.035f, 0.08f, 0.04f, -20);
                    break;
                case "sniper":
                    Tube(metal, 0.02f, 0.55f, 0.026f, 0.7f);
                    Box(furn, 0, -0.005f, 0.18f, 0.06f, 0.07f, 0.5f);           // badan kayu panjang
                    Box(metal, 0, 0.03f, 0.04f, 0.04f, 0.05f, 0.2f);            // receiver
                    Part.Make(Mats.Cyl, metal, g, new Vector3(0.035f, 0.045f, 0.02f), new Vector3(0.012f, 0.03f, 0.012f), new Vector3(0, 0, 90)); // baut
                    Box(furn, 0, -0.04f, -0.22f, 0.05f, 0.1f, 0.3f, 6);
                    Box(furn, 0, -0.08f, -0.04f, 0.035f, 0.07f, 0.04f, -20);
                    Box(dark, 0, -0.05f, 0.62f, 0.01f, 0.07f, 0.01f, 30);       // bipod
                    break;
                default: // rifle & dmr
                    float L = D.kind == "dmr" ? 0.95f : 0.8f;
                    Box(metal, 0, 0, 0.08f, 0.05f, 0.075f, 0.3f);               // receiver
                    Box(furn, 0, -0.005f, 0.33f, 0.058f, 0.06f, 0.22f);        // handguard
                    Tube(dark, 0.01f, 0.44f + (L - 0.8f) / 2, 0.02f, L * 0.45f);
                    Tube(dark, 0.01f, 0.5f + L * 0.22f, 0.03f, 0.06f);          // peredam nyala
                    Box(furn, 0, -0.075f, 0.0f, 0.035f, 0.09f, 0.04f, -18);    // pegangan
                    Box(dark, 0, -0.11f, 0.11f, 0.03f, 0.15f, 0.06f, id == "rk7" ? 22 : 10); // magasin
                    Box(furn, 0, -0.015f, -0.2f, 0.045f, 0.085f, 0.24f, 4);   // popor
                    Box(dark, 0, 0.045f, 0.12f, 0.022f, 0.012f, 0.34f);         // rel atas
                    if (id == "rk7") Part.Make(Mats.Cyl, dark, g, new Vector3(0, 0.05f, 0.34f), new Vector3(0.02f, 0.11f, 0.02f), new Vector3(90, 0, 0)); // tabung gas
                    break;
            }
            return g;
        }

        void ShowScope(int level, Transform gun)
        {
            if (scopeShown == level && scopeT && scopeT.parent == gun) return;
            if (scopeT) Destroy(scopeT.gameObject);
            scopeT = null; scopeShown = level;
            if (level <= 0) return;
            scopeT = Part.Group("scope", gun, new Vector3(0, 0.065f, 0.12f));
            float l = level == 1 ? 0.07f : 0.1f + level * 0.015f;
            Part.Make(Mats.Cyl, Metal, scopeT, Vector3.zero, new Vector3(level == 1 ? 0.04f : 0.045f, l, level == 1 ? 0.04f : 0.045f), new Vector3(90, 0, 0));
        }

        // ---------- sinkron & pose per frame ----------
        public void Sync(Fighter e, float dt, bool hideHead, bool hideAll)
        {
            transform.position = new Vector3(e.x, World.GH(e), e.y);
            float want = e.vehicle != null ? e.vehicle.angle : e.angle;
            if (float.IsNaN(visYaw)) visYaw = want;
            visYaw += U.AngDiff(visYaw, want) * (e.isPlayer ? 1 : Mathf.Min(1, dt * 12));
            transform.rotation = Quaternion.Euler(0, U.YawDeg(visYaw), 0);
            if (hideAll != allHidden) { allHidden = hideAll; body.gameObject.SetActive(!hideAll); }
            if (hideHead != headHidden) { headHidden = hideHead; head.gameObject.SetActive(!hideHead); }
            helmet.gameObject.SetActive(e.helmet > 0 || helmetAlways);
            // senapan cadangan tersampir di punggung
            string back = "";
            for (int i = 0; i < 2; i++) if (e.weapons[i] != null && i != e.slot) { back = e.weapons[i].id; break; }
            if (back != backShown)
            {
                for (int i = backGun.childCount - 1; i >= 0; i--) Destroy(backGun.GetChild(i).gameObject);
                if (back != "") BuildGun(back, backGun);
                backShown = back;
            }
            vest.gameObject.SetActive(e.vest > 0);

            var w = e.Cur;
            string gid = w != null ? w.id : "";
            if (gid != gunShown)
            {
                foreach (var kv in guns) kv.Value.gameObject.SetActive(false);
                if (w != null) GetGun(gid).gameObject.SetActive(true);
                gunShown = gid; scopeShown = -1;
            }
            if (w != null && w.D.kind != "pistol" && w.D.kind != "shotgun") ShowScope(e.scope, GetGun(gid));
            else ShowScope(0, null);
            Pose(e, w);
        }

        static Quaternion X(float deg) => Quaternion.Euler(deg, 0, 0);

        void Pose(Fighter e, WeaponInst w)
        {
            float ph = e.walkPh;
            float move = Mathf.Clamp01(e.spd / 4.7f);
            float pitchDeg = e.pitch * Mathf.Rad2Deg;
            bool armed = w != null;
            bool pistol = armed && w.D.kind == "pistol";
            body.localPosition = Vector3.zero;
            hips.localPosition = new Vector3(0, 0.95f, 0);
            float legSwing = Mathf.Sin(ph) * (e.sprinting ? 45 : 32) * move;
            float kneeA = Mathf.Max(0, Mathf.Sin(ph)) * 50 * move, kneeB = Mathf.Max(0, -Mathf.Sin(ph)) * 50 * move;
            Quaternion tl = X(-legSwing), tr = X(legSwing), sl = X(kneeB + 4), sr = X(kneeA + 4);
            Quaternion al, ar, fl, fr;
            float bodyX = 0, spineX = 0;
            {
                float sw = Mathf.Sin(ph) * 35 * move;
                al = X(sw); ar = X(-sw); fl = X(-15 * move); fr = X(-15 * move);
                if (e.punchT > 0) { ar = X(-90); fr = X(0); }
            }
            switch (e.posture)
            {
                case Posture.Crouch:
                    hips.localPosition = new Vector3(0, 0.6f, 0);
                    tl = X(-65 - legSwing * 0.4f); tr = X(-65 + legSwing * 0.4f); sl = sr = X(110);
                    spineX = 12;
                    break;
                case Posture.Prone:
                    bodyX = 90; body.localPosition = new Vector3(0, 0.18f, -0.9f);
                    tl = X(Mathf.Sin(ph) * 15 * move); tr = X(-Mathf.Sin(ph) * 15 * move); sl = sr = X(5);
                    spineX = -35;
                    if (!armed) { al = X(-160); ar = X(-160); }
                    break;
                case Posture.Sit:
                    hips.localPosition = new Vector3(0, 0.45f, 0);
                    tl = tr = X(-85); sl = sr = X(85);
                    al = Quaternion.Euler(-60, 15, 0); ar = Quaternion.Euler(-60, -15, 0); fl = fr = X(-30);
                    break;
                case Posture.Dead:
                    bodyX = -90; body.localPosition = new Vector3(0, 0.12f, 0.85f);
                    tl = X(-5); tr = X(8); sl = sr = X(3);
                    al = Quaternion.Euler(0, 0, -70); ar = Quaternion.Euler(0, 0, 70); fl = fr = X(-10);
                    break;
                default:
                    if (e.jy > 0.05f) { tl = X(-30); tr = X(-10); sl = X(50); sr = X(30); }
                    spineX = e.sprinting && !armed ? 10 : 0;
                    break;
            }
            body.localRotation = X(bodyX);
            spine.localRotation = X(spineX);
            // senjata & lengan selalu mengarah ke bidikan, apa pun posisi badan
            if (armed && e.posture != Posture.Sit && e.posture != Posture.Dead)
            {
                float comp = bodyX + spineX;
                float a = -80 - pitchDeg * 0.9f - comp;
                ar = Quaternion.Euler(a, -8, 0); fr = X(pistol ? -5 : -35);
                al = Quaternion.Euler(a - 5, pistol ? 25 : 32, 0); fl = X(pistol ? -10 : -20);
                gunHolder.localRotation = X(-pitchDeg * 0.9f - comp);
                gunHolder.localPosition = pistol ? new Vector3(0.02f, 0.38f, 0.42f) : new Vector3(0.08f, 0.36f, 0.3f);
                if (e.reloadT > 0) { al = Quaternion.Euler(-40 - comp, 40, 0); fl = X(-60); }
            }
            if (e.healT > 0) { al = Quaternion.Euler(-50, 30, 0); ar = Quaternion.Euler(-50, -30, 0); fl = X(-70); fr = X(-70); }
            float k = Mathf.Min(1, Time.deltaTime * 14);
            thighL.localRotation = Quaternion.Slerp(thighL.localRotation, tl, k);
            thighR.localRotation = Quaternion.Slerp(thighR.localRotation, tr, k);
            shinL.localRotation = Quaternion.Slerp(shinL.localRotation, sl, k);
            shinR.localRotation = Quaternion.Slerp(shinR.localRotation, sr, k);
            armL.localRotation = Quaternion.Slerp(armL.localRotation, al, k);
            armR.localRotation = Quaternion.Slerp(armR.localRotation, ar, k);
            foreL.localRotation = Quaternion.Slerp(foreL.localRotation, fl, k);
            foreR.localRotation = Quaternion.Slerp(foreR.localRotation, fr, k);
            head.localRotation = X(e.posture == Posture.Prone ? -50 : -pitchDeg * 0.4f);
        }
    }
}
