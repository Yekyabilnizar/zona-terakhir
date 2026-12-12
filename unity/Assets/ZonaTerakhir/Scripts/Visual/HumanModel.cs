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

        void Create(Look look)
        {
            var skin = Mats.Get(look.skin, 0.35f);
            var shirt = Mats.Get(look.shirt, 0.08f, 0, Mats.TexFabric, new Vector2(3, 3));
            var pants = Mats.Get(look.pants, 0.08f, 0, Mats.TexFabric, new Vector2(3, 3));
            var boot = Mats.Get(new Color(0.16f, 0.12f, 0.09f), 0.3f);
            var hairM = Mats.Get(look.hair, 0.1f);
            var vestM = Mats.Get(new Color(0.35f, 0.39f, 0.28f), 0.1f, 0, Mats.TexFabric);
            var helmM = Mats.Get(new Color(0.3f, 0.33f, 0.23f), 0.45f, 0.1f);
            var packM = Mats.Get(new Color(0.43f, 0.39f, 0.27f), 0.08f, 0, Mats.TexFabric);
            var glove = look.gloves ? Mats.Get(new Color(0.15f, 0.14f, 0.12f), 0.2f) : skin;
            var strap = Mats.Get(new Color(0.17f, 0.18f, 0.15f), 0.1f);

            body = Part.Group("badan", transform, Vector3.zero);
            hips = Part.Group("pinggul", body, new Vector3(0, 0.95f, 0));
            Part.Make(Mats.Cube, pants, hips, new Vector3(0, -0.02f, 0), new Vector3(0.32f, 0.2f, 0.2f));
            Part.Make(Mats.Cube, strap, hips, new Vector3(0, 0.07f, 0), new Vector3(0.33f, 0.05f, 0.21f));
            spine = Part.Group("tulang_belakang", hips, new Vector3(0, 0.08f, 0));
            Part.Make(Mats.Capsule, shirt, spine, new Vector3(0, 0.24f, 0), new Vector3(0.36f, 0.27f, 0.22f));
            Part.Make(Mats.Cube, shirt, spine, new Vector3(0, 0.33f, 0), new Vector3(0.4f, 0.2f, 0.21f));
            vest = Part.Group("rompi", spine, Vector3.zero);
            Part.Make(Mats.Cube, vestM, vest, new Vector3(0, 0.25f, 0), new Vector3(0.4f, 0.36f, 0.26f));
            for (int i = -1; i <= 1; i++) Part.Make(Mats.Cube, vestM, vest, new Vector3(i * 0.1f, 0.17f, 0.14f), new Vector3(0.08f, 0.1f, 0.05f));
            var pack = Part.Group("tas", spine, Vector3.zero);
            Part.Make(Mats.Cube, packM, pack, new Vector3(0, 0.27f, -0.17f), new Vector3(0.3f, 0.38f, 0.14f));
            Part.Make(Mats.Cyl, strap, pack, new Vector3(0, 0.49f, -0.17f), new Vector3(0.12f, 0.15f, 0.12f), new Vector3(0, 0, 90));
            Part.Make(Mats.Cyl, skin, spine, new Vector3(0, 0.5f, 0), new Vector3(0.11f, 0.05f, 0.11f));
            head = Part.Group("kepala", spine, new Vector3(0, 0.64f, 0.01f));
            Part.Make(Mats.Sphere, skin, head, Vector3.zero, new Vector3(0.2f, 0.24f, 0.22f));
            Part.Make(Mats.Sphere, hairM, head, new Vector3(0, 0.04f, -0.015f), new Vector3(0.21f, 0.2f, 0.22f));
            Part.Make(Mats.Cube, skin, head, new Vector3(0, -0.01f, 0.105f), new Vector3(0.035f, 0.05f, 0.04f));   // hidung
            var eye = Mats.Get(new Color(0.1f, 0.08f, 0.06f), 0.6f);
            Part.Make(Mats.Sphere, eye, head, new Vector3(-0.04f, 0.02f, 0.095f), Vector3.one * 0.025f, null, false);
            Part.Make(Mats.Sphere, eye, head, new Vector3(0.04f, 0.02f, 0.095f), Vector3.one * 0.025f, null, false);
            helmet = Part.Group("helm", head, Vector3.zero);
            Part.Make(Mats.Sphere, helmM, helmet, new Vector3(0, 0.05f, -0.005f), new Vector3(0.26f, 0.22f, 0.27f));
            Part.Make(Mats.Cube, helmM, helmet, new Vector3(0, 0.0f, 0.0f), new Vector3(0.27f, 0.03f, 0.28f));

            // lengan: pangkal di bahu, menggantung ke bawah (-y)
            Transform Arm(float sx, out Transform fore)
            {
                var up = Part.Group(sx < 0 ? "lengan_kiri" : "lengan_kanan", spine, new Vector3(sx * 0.22f, 0.43f, 0));
                Part.Make(Mats.Capsule, shirt, up, new Vector3(0, -0.14f, 0), new Vector3(0.1f, 0.16f, 0.1f));
                fore = Part.Group("siku", up, new Vector3(0, -0.29f, 0));
                Part.Make(Mats.Capsule, shirt, fore, new Vector3(0, -0.12f, 0), new Vector3(0.085f, 0.14f, 0.085f));
                Part.Make(Mats.Sphere, glove, fore, new Vector3(0, -0.27f, 0), new Vector3(0.08f, 0.1f, 0.06f));
                return up;
            }
            armL = Arm(-1, out foreL); armR = Arm(1, out foreR);
            Transform Leg(float sx, out Transform shin)
            {
                var th = Part.Group(sx < 0 ? "paha_kiri" : "paha_kanan", hips, new Vector3(sx * 0.1f, -0.05f, 0));
                Part.Make(Mats.Capsule, pants, th, new Vector3(0, -0.22f, 0), new Vector3(0.14f, 0.24f, 0.14f));
                shin = Part.Group("lutut", th, new Vector3(0, -0.44f, 0));
                Part.Make(Mats.Capsule, pants, shin, new Vector3(0, -0.2f, 0), new Vector3(0.12f, 0.22f, 0.12f));
                Part.Make(Mats.Cube, boot, shin, new Vector3(0, -0.42f, 0.05f), new Vector3(0.12f, 0.1f, 0.26f));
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
            var body = D.wood ? WoodM : Metal;
            float len = D.kind == "pistol" ? 0.2f : D.kind == "smg" ? 0.45f : D.kind == "shotgun" ? 0.85f : D.kind == "sniper" ? 1.1f : 0.8f;
            Part.Make(Mats.Cube, Metal, g, new Vector3(0, 0, len * 0.35f), new Vector3(0.05f, 0.08f, len * 0.5f));                     // badan
            Part.Make(Mats.Cyl, Metal, g, new Vector3(0, 0.015f, len * 0.75f), new Vector3(0.025f, len * 0.25f, 0.025f), new Vector3(90, 0, 0)); // laras
            Part.Make(Mats.Cube, Metal, g, new Vector3(0, -0.07f, len * 0.08f), new Vector3(0.035f, 0.09f, 0.04f), new Vector3(-15, 0, 0));  // pegangan
            if (D.kind != "pistol")
            {
                Part.Make(Mats.Cube, body, g, new Vector3(0, -0.015f, -0.12f), new Vector3(0.045f, 0.09f, 0.26f));                       // popor
                Part.Make(Mats.Cube, body, g, new Vector3(0, -0.01f, len * 0.5f), new Vector3(0.055f, 0.06f, len * 0.25f));              // handguard
            }
            if (D.kind == "rifle" || D.kind == "smg" || D.kind == "dmr")
                Part.Make(Mats.Cube, Metal, g, new Vector3(0, -0.1f, len * 0.3f), new Vector3(0.03f, 0.14f, 0.06f), new Vector3(D.id == "rk7" ? 20 : 8, 0, 0)); // magasin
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
            helmet.gameObject.SetActive(e.helmet > 0);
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
