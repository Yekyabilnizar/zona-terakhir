// Efek visual: jejak peluru (tracer), percikan, kilatan moncong senjata, dan dinding zona.
// Port dari js/fx.js.
using System.Collections.Generic;
using UnityEngine;

namespace ZonaTerakhir
{
    public static class Fx
    {
        static ParticleSystem ps;
        static readonly List<Transform> tracers = new List<Transform>();
        static readonly List<Transform> flashes = new List<Transform>();
        static readonly float[] flashT = new float[12];
        static int flashIdx;
        static Light flashLight; static float flashLightT;
        static Transform root;

        public static void Init(Transform parent)
        {
            root = new GameObject("Efek").transform;
            root.SetParent(parent, false);
            tracers.Clear(); flashes.Clear();
            var trMat = Mats.Emissive(new Color(1f, 0.88f, 0.6f));
            for (int i = 0; i < 160; i++)
            {
                var t = Part.Make(Mats.Cube, trMat, root, Vector3.zero, new Vector3(0.025f, 0.025f, 1), null, false);
                t.gameObject.SetActive(false);
                tracers.Add(t);
            }
            var flMat = Mats.Emissive(new Color(1f, 0.75f, 0.35f));
            for (int i = 0; i < flashT.Length; i++)
            {
                var t = Part.Make(Mats.Sphere, flMat, root, Vector3.zero, Vector3.one * 0.18f, null, false);
                t.gameObject.SetActive(false);
                flashes.Add(t); flashT[i] = 0;
            }
            var lgo = new GameObject("KilatanCahaya");
            lgo.transform.SetParent(root, false);
            flashLight = lgo.AddComponent<Light>();
            flashLight.type = LightType.Point; flashLight.range = 8; flashLight.intensity = 0; flashLight.color = new Color(1, 0.8f, 0.5f);
            flashLight.shadows = LightShadows.None;

            var pgo = new GameObject("Percikan");
            pgo.transform.SetParent(root, false);
            ps = pgo.AddComponent<ParticleSystem>();
            ps.Stop(true, ParticleSystemStopBehavior.StopEmittingAndClear);
            var main = ps.main;
            main.loop = true; main.playOnAwake = false; main.maxParticles = 1500;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.gravityModifier = 1f;
            main.startSize = 0.07f;
            var em = ps.emission; em.enabled = false;
            var sh = ps.shape; sh.enabled = false;
            var r = pgo.GetComponent<ParticleSystemRenderer>();
            r.sharedMaterial = Mats.Particle;
            r.renderMode = ParticleSystemRenderMode.Billboard;
            r.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            ps.Play();
        }

        public static void Spark(float x, float y, float h, Color c, int n, float life = 0.3f, float spd = 3)
        {
            if (!ps) return;
            var ep = new ParticleSystem.EmitParams { position = new Vector3(x, h, y), startColor = c, applyShapeToPosition = false };
            for (int i = 0; i < n; i++)
            {
                ep.velocity = new Vector3(U.Rand(-1, 1) * spd, U.Rand(0.2f, 1.2f) * spd, U.Rand(-1, 1) * spd);
                ep.startLifetime = life * U.Rand(0.6f, 1.2f);
                ep.startSize = spd > 4 ? U.Rand(0.15f, 0.4f) : U.Rand(0.04f, 0.09f);
                ps.Emit(ep, 1);
            }
        }

        public static void Flash(float x, float h, float y)
        {
            if (flashes.Count == 0) return;
            flashIdx = (flashIdx + 1) % flashes.Count;
            var t = flashes[flashIdx];
            t.position = new Vector3(x, h, y);
            t.localScale = Vector3.one * U.Rand(0.14f, 0.24f);
            t.gameObject.SetActive(true);
            flashT[flashIdx] = 0.05f;
            var cam = GameManager.I.cam.transform.position;
            if ((cam - t.position).sqrMagnitude < 60 * 60) { flashLight.transform.position = t.position; flashLight.intensity = 3; flashLightT = 0.05f; }
        }

        public static void Tick(float dt)
        {
            for (int i = 0; i < flashes.Count; i++)
                if (flashT[i] > 0) { flashT[i] -= dt; if (flashT[i] <= 0) flashes[i].gameObject.SetActive(false); }
            if (flashLightT > 0) { flashLightT -= dt; if (flashLightT <= 0) flashLight.intensity = 0; }
        }

        // tracer: garis pendek di belakang setiap peluru
        public static void Sync()
        {
            var bl = GameManager.I.bullets;
            int n = 0;
            for (int i = 0; i < bl.Count && n < tracers.Count; i++)
            {
                var b = bl[i];
                if (b.dist < 2.5f) continue;
                var v = new Vector3(b.vx, b.vh, b.vy);
                float len = Mathf.Min(b.dist - 1.5f, Mathf.Min(6f, v.magnitude * 0.012f));
                var dir = v.normalized;
                var head = new Vector3(b.x, b.h, b.y);
                var t = tracers[n++];
                t.SetPositionAndRotation(head - dir * len * 0.5f, Quaternion.LookRotation(dir));
                t.localScale = new Vector3(0.025f, 0.025f, len);
                if (!t.gameObject.activeSelf) t.gameObject.SetActive(true);
            }
            for (int i = n; i < tracers.Count; i++) if (tracers[i].gameObject.activeSelf) tracers[i].gameObject.SetActive(false);
        }
    }

    // dinding zona (ungu) dan lingkaran zona berikutnya (putih)
    public static class ZoneVisual
    {
        static Transform wall, next;
        static Mesh cylMesh;

        public static void Init(Transform parent)
        {
            if (!cylMesh) cylMesh = OpenCylinder(96);
            wall = Make("DindingZona", parent, new Color(0.35f, 0.24f, 1f, 0.2f));
            next = Make("ZonaBerikutnya", parent, new Color(1, 1, 1, 0.12f));
        }
        static Transform Make(string name, Transform parent, Color c)
        {
            var go = new GameObject(name);
            go.transform.SetParent(parent, false);
            go.AddComponent<MeshFilter>().sharedMesh = cylMesh;
            var mr = go.AddComponent<MeshRenderer>();
            mr.sharedMaterial = Mats.Transparent(c);
            mr.shadowCastingMode = UnityEngine.Rendering.ShadowCastingMode.Off;
            mr.receiveShadows = false;
            return go.transform;
        }
        // silinder terbuka setinggi 1 (y 0..1), jari-jari 1, sisi dalam & luar
        static Mesh OpenCylinder(int seg)
        {
            var v = new List<Vector3>(); var tri = new List<int>();
            for (int i = 0; i <= seg; i++)
            {
                float a = i * Mathf.PI * 2 / seg;
                v.Add(new Vector3(Mathf.Cos(a), 0, Mathf.Sin(a))); v.Add(new Vector3(Mathf.Cos(a), 1, Mathf.Sin(a)));
            }
            for (int i = 0; i < seg; i++)
            {
                int a = i * 2, b = a + 1, c = a + 2, d = a + 3;
                tri.AddRange(new[] { a, b, c, c, b, d });   // satu sisi
                tri.AddRange(new[] { a, c, b, c, d, b });   // sisi sebaliknya
            }
            var m = new Mesh { name = "SilinderZona" };
            m.SetVertices(v); m.SetTriangles(tri, 0);
            m.RecalculateNormals(); m.bounds = new Bounds(new Vector3(0, 0.5f, 0), new Vector3(2, 1, 2));
            return m;
        }
        public static void Sync(Zone z, bool show)
        {
            if (!wall || z == null) return;
            wall.gameObject.SetActive(show);
            next.gameObject.SetActive(show && z.stage != "done");
            if (!show) return;
            float r = Mathf.Max(z.r, 0.01f);
            wall.SetPositionAndRotation(new Vector3(z.x, -1, z.y), Quaternion.identity);
            wall.localScale = new Vector3(r, 120, r);
            next.position = new Vector3(z.toX, -1, z.toY);
            next.localScale = new Vector3(Mathf.Max(z.toR, 0.01f), 60, Mathf.Max(z.toR, 0.01f));
        }
    }
}
