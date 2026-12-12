// Model mobil (sedan, pikap, jip) dari bentuk dasar + model loot di tanah.
// Ganti dengan prefab mobil dari Asset Store: cukup buat prefab di Build() dan
// isi body/wheels supaya Sync() tetap bisa memutar roda (lihat PANDUAN.md).
using System.Collections.Generic;
using UnityEngine;

namespace ZonaTerakhir
{
    public class CarModel : MonoBehaviour
    {
        Transform body;
        readonly List<Transform> wheels = new List<Transform>();
        readonly List<Transform> frontPivots = new List<Transform>();
        readonly List<MeshRenderer> paintParts = new List<MeshRenderer>();

        public static CarModel Build(string kind, Color color, Transform parent)
        {
            var go = new GameObject("Mobil_" + kind);
            go.transform.SetParent(parent, false);
            var c = go.AddComponent<CarModel>();
            c.Create(kind, color);
            return c;
        }

        void Create(string kind, Color color)
        {
            var paint = Mats.Get(color, 0.8f, 0.35f);
            var glass = Mats.Get(new Color(0.12f, 0.16f, 0.2f), 0.95f, 0.4f);
            var dark = Mats.Get(new Color(0.08f, 0.08f, 0.08f), 0.3f);
            var chrome = Mats.Get(new Color(0.8f, 0.8f, 0.8f), 0.9f, 1);
            var tire = Mats.Get(new Color(0.06f, 0.06f, 0.06f), 0.15f);
            var rim = Mats.Get(new Color(0.6f, 0.6f, 0.62f), 0.7f, 0.8f);
            var headL = Mats.Emissive(new Color(1f, 0.95f, 0.8f));
            var tailL = Mats.Emissive(new Color(0.8f, 0.05f, 0.05f));
            body = Part.Group("bodi", transform, Vector3.zero);
            void P(Mesh m, Material mat, Vector3 pos, Vector3 size, Vector3? e = null)
            {
                var t = Part.Make(m, mat, body, pos, size, e);
                if (mat == paint) paintParts.Add(t.GetComponent<MeshRenderer>());
            }
            float len = kind == "pickup" ? 4.7f : kind == "jeep" ? 4.0f : 4.4f;
            float wid = 1.8f, hl = len / 2;
            float floorH = kind == "jeep" ? 0.55f : 0.4f;
            // bodi bawah
            P(Mats.Cube, paint, new Vector3(0, floorH + 0.3f, 0), new Vector3(wid, 0.6f, len));
            P(Mats.Cube, dark, new Vector3(0, floorH + 0.05f, 0), new Vector3(wid - 0.05f, 0.12f, len - 0.1f));
            // bemper
            P(Mats.Cube, kind == "jeep" ? dark : chrome, new Vector3(0, floorH + 0.12f, hl + 0.04f), new Vector3(wid, 0.18f, 0.12f));
            P(Mats.Cube, kind == "jeep" ? dark : chrome, new Vector3(0, floorH + 0.12f, -hl - 0.04f), new Vector3(wid, 0.18f, 0.12f));
            // lampu
            P(Mats.Cube, headL, new Vector3(0.62f, floorH + 0.42f, hl + 0.01f), new Vector3(0.32f, 0.12f, 0.04f));
            P(Mats.Cube, headL, new Vector3(-0.62f, floorH + 0.42f, hl + 0.01f), new Vector3(0.32f, 0.12f, 0.04f));
            P(Mats.Cube, tailL, new Vector3(0.7f, floorH + 0.45f, -hl - 0.01f), new Vector3(0.25f, 0.12f, 0.04f));
            P(Mats.Cube, tailL, new Vector3(-0.7f, floorH + 0.45f, -hl - 0.01f), new Vector3(0.25f, 0.12f, 0.04f));
            P(Mats.Cube, dark, new Vector3(0, floorH + 0.35f, hl + 0.02f), new Vector3(0.7f, 0.18f, 0.03f)); // gril
            // kabin
            if (kind == "sedan")
            {
                P(Mats.Cube, glass, new Vector3(0, floorH + 0.88f, -0.15f), new Vector3(wid - 0.15f, 0.56f, 2.0f));
                P(Mats.Cube, paint, new Vector3(0, floorH + 1.18f, -0.2f), new Vector3(wid - 0.2f, 0.06f, 1.7f));
                P(Mats.Cube, glass, new Vector3(0, floorH + 0.85f, 0.95f), new Vector3(wid - 0.2f, 0.06f, 0.75f), new Vector3(-38, 0, 0));
                P(Mats.Cube, glass, new Vector3(0, floorH + 0.85f, -1.25f), new Vector3(wid - 0.2f, 0.06f, 0.65f), new Vector3(40, 0, 0));
            }
            else if (kind == "pickup")
            {
                P(Mats.Cube, glass, new Vector3(0, floorH + 0.9f, 0.45f), new Vector3(wid - 0.12f, 0.6f, 1.6f));
                P(Mats.Cube, paint, new Vector3(0, floorH + 1.22f, 0.4f), new Vector3(wid - 0.15f, 0.06f, 1.4f));
                // bak terbuka
                P(Mats.Cube, paint, new Vector3(wid / 2 - 0.05f, floorH + 0.72f, -1.35f), new Vector3(0.08f, 0.28f, 1.9f));
                P(Mats.Cube, paint, new Vector3(-wid / 2 + 0.05f, floorH + 0.72f, -1.35f), new Vector3(0.08f, 0.28f, 1.9f));
                P(Mats.Cube, paint, new Vector3(0, floorH + 0.72f, -hl + 0.05f), new Vector3(wid, 0.28f, 0.08f));
                P(Mats.Cube, dark, new Vector3(0, floorH + 0.61f, -1.35f), new Vector3(wid - 0.1f, 0.03f, 1.9f));
            }
            else
            {
                P(Mats.Cube, glass, new Vector3(0, floorH + 0.95f, 0.75f), new Vector3(wid - 0.1f, 0.6f, 0.06f), new Vector3(-12, 0, 0));
                // rangka atap terbuka (rollbar)
                foreach (float sx in new[] { -0.82f, 0.82f })
                {
                    P(Mats.Cube, dark, new Vector3(sx, floorH + 1.05f, 0.1f), new Vector3(0.06f, 0.8f, 0.06f));
                    P(Mats.Cube, dark, new Vector3(sx, floorH + 1.05f, -0.9f), new Vector3(0.06f, 0.8f, 0.06f));
                    P(Mats.Cube, dark, new Vector3(sx, floorH + 1.45f, -0.4f), new Vector3(0.06f, 0.06f, 1.05f));
                }
                P(Mats.Cube, dark, new Vector3(0, floorH + 1.45f, -0.9f), new Vector3(wid - 0.1f, 0.06f, 0.06f));
                P(Mats.Cyl, tire, new Vector3(0, floorH + 0.6f, -hl - 0.25f), new Vector3(0.7f, 0.12f, 0.7f), new Vector3(90, 0, 0)); // ban serep
            }
            // kursi & setir (pengemudi di kanan)
            P(Mats.Cube, dark, new Vector3(0.42f, floorH + 0.75f, -0.35f), new Vector3(0.5f, 0.15f, 0.5f));
            P(Mats.Cube, dark, new Vector3(0.42f, floorH + 1.0f, -0.6f), new Vector3(0.5f, 0.55f, 0.1f));
            P(Mats.Cyl, dark, new Vector3(0.42f, floorH + 1.0f, 0.3f), new Vector3(0.36f, 0.02f, 0.36f), new Vector3(60, 0, 0));
            // roda
            float wr = kind == "jeep" ? 0.42f : 0.36f;
            foreach (float sz in new[] { hl - 0.8f, -hl + 0.8f })
                foreach (float sx in new[] { -wid / 2, wid / 2 })
                {
                    var pivot = Part.Group("poros", body, new Vector3(sx, wr, sz));
                    var wheel = Part.Group("roda", pivot, Vector3.zero);
                    Part.Make(Mats.Cyl, tire, wheel, Vector3.zero, new Vector3(wr * 2, 0.12f, wr * 2), new Vector3(0, 0, 90));
                    Part.Make(Mats.Cyl, rim, wheel, new Vector3(Mathf.Sign(sx) * 0.02f, 0, 0), new Vector3(wr * 1.2f, 0.11f, wr * 1.2f), new Vector3(0, 0, 90));
                    Part.Make(Mats.Cube, tire, wheel, Vector3.zero, new Vector3(0.24f, wr * 0.5f, wr * 1.4f));   // agar putaran terlihat
                    wheels.Add(wheel);
                    if (sz > 0) frontPivots.Add(pivot);
                }
        }

        public void Sync(Car c)
        {
            float x = c.x, y = c.y;
            float fx = Mathf.Cos(c.angle), fy = Mathf.Sin(c.angle);
            float rx = fy, ry = -fx;   // kanan
            float hf = World.HAt(x + fx * 1.4f, y + fy * 1.4f), hb = World.HAt(x - fx * 1.4f, y - fy * 1.4f);
            float hr = World.HAt(x + rx * 0.8f, y + ry * 0.8f), hl = World.HAt(x - rx * 0.8f, y - ry * 0.8f);
            var fwd = new Vector3(fx * 2.8f, hf - hb, fy * 2.8f).normalized;
            var right = new Vector3(rx * 1.6f, hr - hl, ry * 1.6f).normalized;
            var up = Vector3.Cross(fwd, right);
            transform.SetPositionAndRotation(new Vector3(x, World.HAt(x, y), y), Quaternion.LookRotation(fwd, up));
            // body roll (miring saat belok) & pitch (mengangguk saat gas/rem)
            float bob = Mathf.Abs(c.speed) > 1 && !World.OnRoad(x, y) ? Mathf.Sin(Time.time * 14) * 0.015f : 0;
            body.localPosition = new Vector3(0, bob, 0);
            body.localRotation = Quaternion.Euler(-c.pitchA * Mathf.Rad2Deg, 0, c.roll * Mathf.Rad2Deg);
            foreach (var w in wheels) w.localRotation = Quaternion.Euler(c.wheelRot * Mathf.Rad2Deg, 0, 0);
            foreach (var p in frontPivots) p.localRotation = Quaternion.Euler(0, c.steer * Mathf.Rad2Deg, 0);
        }

        public void SetWrecked()
        {
            var burnt = Mats.Get(new Color(0.12f, 0.1f, 0.09f), 0.02f);
            foreach (var r in paintParts) r.sharedMaterial = burnt;
        }
    }

    public static class LootModel
    {
        static Material ringMat;
        public static GameObject Build(Loot l, Transform parent)
        {
            var root = new GameObject("Loot_" + l.type);
            root.transform.SetParent(parent, false);
            var t = root.transform;
            switch (l.type)
            {
                case "weapon":
                    {
                        var g = HumanModel.BuildGun(l.id, t);
                        g.localPosition = new Vector3(0, 0.05f, -0.3f);
                        g.localRotation = Quaternion.Euler(0, 0, 90);
                        break;
                    }
                case "ammo":
                    {
                        var col = Data.AMMO[l.ammo].color;
                        Part.Make(Mats.Cube, Mats.Get(new Color(0.3f, 0.32f, 0.22f), 0.2f), t, new Vector3(0, 0.1f, 0), new Vector3(0.3f, 0.2f, 0.18f));
                        Part.Make(Mats.Cube, Mats.Emissive(col * 0.6f), t, new Vector3(0, 0.205f, 0), new Vector3(0.2f, 0.015f, 0.1f), null, false);
                        break;
                    }
                case "heal":
                    {
                        var col = Data.HEALS[l.id].color;
                        if (l.id == "drink")
                            Part.Make(Mats.Cyl, Mats.Get(col, 0.7f, 0.5f), t, new Vector3(0, 0.1f, 0), new Vector3(0.08f, 0.1f, 0.08f));
                        else
                        {
                            float s = l.id == "medkit" ? 0.4f : l.id == "fak" ? 0.3f : 0.18f;
                            Part.Make(Mats.Cube, Mats.Get(col, 0.3f), t, new Vector3(0, s * 0.25f, 0), new Vector3(s, s * 0.5f, s * 0.7f));
                            var red = Mats.Emissive(new Color(0.9f, 0.1f, 0.1f));
                            Part.Make(Mats.Cube, red, t, new Vector3(0, s * 0.5f + 0.005f, 0), new Vector3(s * 0.5f, 0.01f, s * 0.15f), null, false);
                            Part.Make(Mats.Cube, red, t, new Vector3(0, s * 0.5f + 0.005f, 0), new Vector3(s * 0.15f, 0.01f, s * 0.5f), null, false);
                        }
                        break;
                    }
                case "helmet":
                    Part.Make(Mats.Sphere, Mats.Get(l.level == 3 ? new Color(0.2f, 0.2f, 0.2f) : new Color(0.3f, 0.33f, 0.23f), 0.45f), t, new Vector3(0, 0.08f, 0), new Vector3(0.28f, 0.2f, 0.3f));
                    break;
                case "vest":
                    Part.Make(Mats.Cube, Mats.Get(l.level == 3 ? new Color(0.2f, 0.2f, 0.2f) : new Color(0.35f, 0.39f, 0.28f), 0.1f, 0, Mats.TexFabric), t, new Vector3(0, 0.05f, 0), new Vector3(0.45f, 0.1f, 0.55f));
                    break;
                default:
                    Part.Make(Mats.Cyl, Mats.Get(new Color(0.12f, 0.12f, 0.13f), 0.6f, 0.6f), t, new Vector3(0, 0.05f, 0), new Vector3(0.06f, 0.08f + l.level * 0.012f, 0.06f), new Vector3(90, 0, 0));
                    break;
            }
            // cincin bercahaya supaya loot mudah terlihat
            if (!ringMat) ringMat = Mats.Transparent(new Color(1f, 0.9f, 0.5f, 0.25f));
            var ring = Part.Make(Mats.Cyl, ringMat, t, new Vector3(0, 0.01f, 0), new Vector3(0.7f, 0.005f, 0.7f), null, false);
            ring.name = "cahaya";
            return root;
        }
    }
}
