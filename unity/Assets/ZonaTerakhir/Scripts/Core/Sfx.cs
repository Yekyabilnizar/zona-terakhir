// Suara buatan kode (tanpa file audio): tembakan, langkah, mesin mobil, decit ban, pintu, ledakan.
// Port sederhana dari js/fx.js. Untuk suara realistis: ganti AudioClip di Clips dengan file .wav/.ogg (lihat PANDUAN.md).
using System.Collections.Generic;
using UnityEngine;

namespace ZonaTerakhir
{
    public static class Sfx
    {
        const int RATE = 22050;
        public static readonly Dictionary<string, AudioClip> Clips = new Dictionary<string, AudioClip>();
        static readonly List<AudioSource> pool = new List<AudioSource>();
        static int poolIdx;
        static AudioSource engine, skid;
        static float rpm = 0.2f, budget;
        static Transform root;
        static readonly float[] GEARS = { 0, 7, 13, 19, 25, 40 };

        public static void Init(GameObject host)
        {
            root = new GameObject("Suara").transform;
            root.SetParent(host.transform, false);
            for (int i = 0; i < 16; i++)
            {
                var go = new GameObject("sumber" + i);
                go.transform.SetParent(root, false);
                var s = go.AddComponent<AudioSource>();
                s.playOnAwake = false; s.rolloffMode = AudioRolloffMode.Linear; s.minDistance = 3; s.maxDistance = 320; s.dopplerLevel = 0;
                pool.Add(s);
            }
            engine = MakeLoop("mesin"); skid = MakeLoop("decit");
            MakeClips();
            engine.clip = Clips["engine"]; skid.clip = Clips["skid"];
        }
        static AudioSource MakeLoop(string name)
        {
            var go = new GameObject(name);
            go.transform.SetParent(root, false);
            var s = go.AddComponent<AudioSource>();
            s.loop = true; s.playOnAwake = false; s.spatialBlend = 0; s.volume = 0;
            return s;
        }

        // ---------- sintesis ----------
        static uint seed = 2463534242;
        static float Noise() { seed ^= seed << 13; seed ^= seed >> 17; seed ^= seed << 5; return (seed & 0xffffff) / 8388607.5f - 1; }
        static AudioClip Synth(string name, float dur, System.Func<float, float> f, bool loop = false)
        {
            int n = Mathf.CeilToInt(dur * RATE);
            var data = new float[n];
            for (int i = 0; i < n; i++) data[i] = Mathf.Clamp(f((float)i / RATE), -1, 1);
            var c = AudioClip.Create(name, n, 1, RATE, false);
            c.SetData(data, 0);
            Clips[name] = c;
            return c;
        }
        // derau yang disaring low-pass satu kutub
        static System.Func<float, float> LpNoise(float cut, System.Func<float, float> env, float thumpF = 0, float thumpA = 0, float thumpTau = 0.05f)
        {
            float y = 0, a = Mathf.Clamp01(cut * 2 * Mathf.PI / RATE);
            return t => { y += (Noise() - y) * a; return y * env(t) * 1.8f + (thumpA > 0 ? Mathf.Sin(t * thumpF * 6.283f) * thumpA * Mathf.Exp(-t / thumpTau) : 0); };
        }
        static void MakeClips()
        {
            Synth("shot_pistol", 0.3f, LpNoise(3500, t => Mathf.Exp(-t / 0.045f), 120, 0.6f, 0.03f));
            Synth("shot_smg", 0.22f, LpNoise(4200, t => Mathf.Exp(-t / 0.035f), 140, 0.5f, 0.025f));
            Synth("shot_rifle", 0.45f, LpNoise(5000, t => Mathf.Exp(-t / 0.06f) + 0.15f * Mathf.Exp(-t / 0.25f), 90, 0.8f, 0.05f));
            Synth("shot_dmr", 0.6f, LpNoise(5000, t => Mathf.Exp(-t / 0.07f) + 0.2f * Mathf.Exp(-t / 0.3f), 80, 0.9f, 0.06f));
            Synth("shot_sniper", 0.9f, LpNoise(4500, t => Mathf.Exp(-t / 0.09f) + 0.25f * Mathf.Exp(-t / 0.4f), 60, 1f, 0.08f));
            Synth("shot_shotgun", 0.6f, LpNoise(2500, t => Mathf.Exp(-t / 0.09f), 70, 1f, 0.07f));
            Synth("step_grass", 0.12f, LpNoise(1800, t => Mathf.Exp(-t / 0.03f) * 0.5f));
            Synth("step_hard", 0.09f, LpNoise(4000, t => Mathf.Exp(-t / 0.015f) * 0.6f, 180, 0.3f, 0.01f));
            Synth("hit", 0.06f, t => Mathf.Sin(t * 2200 * 6.283f) * Mathf.Exp(-t / 0.012f) * 0.6f);
            Synth("reload", 0.55f, t =>
            {
                float s = 0;
                foreach (float c0 in new[] { 0.02f, 0.25f, 0.42f }) { float d = t - c0; if (d > 0) s += Noise() * Mathf.Exp(-d / 0.008f) * 0.8f; }
                return s;
            });
            Synth("pick", 0.12f, t => Mathf.Sin(t * (900 + t * 4000) * 6.283f) * Mathf.Exp(-t / 0.05f) * 0.35f);
            Synth("door", 0.3f, LpNoise(600, t => Mathf.Exp(-t / 0.05f), 90, 0.7f, 0.05f));
            Synth("crash", 0.7f, LpNoise(2500, t => Mathf.Exp(-t / 0.15f), 50, 0.8f, 0.1f));
            Synth("boom", 2.0f, LpNoise(500, t => Mathf.Exp(-t / 0.5f), 40, 1f, 0.4f));
            Synth("death", 0.35f, LpNoise(500, t => Mathf.Exp(-t / 0.08f), 70, 0.6f, 0.08f));
            // loop mesin: gigi gergaji 50 Hz + kotak 25 Hz (bilangan bulat siklus per detik -> loop mulus)
            float lp = 0;
            Synth("engine", 1f, t =>
            {
                float saw = (t * 50 % 1) * 2 - 1, sq = (t * 25 % 1) < 0.5f ? 0.35f : -0.35f;
                lp += (saw + sq - lp) * 0.12f;
                return lp * 0.6f + Noise() * 0.05f;
            });
            float bp1 = 0, bp2 = 0;
            Synth("skid", 1f, t => { bp1 += (Noise() - bp1) * 0.5f; bp2 += (bp1 - bp2) * 0.3f; return (bp1 - bp2) * 1.5f; });
        }

        // ---------- pemutaran ----------
        static Vector3 Listener => GameManager.I && GameManager.I.cam ? GameManager.I.cam.transform.position : Vector3.zero;

        public static void Play(string type, float x = float.NaN, float y = float.NaN, float vol = 1, float pitch = 1)
        {
            if (Settings.muted || !Clips.TryGetValue(type, out var clip)) return;
            if (budget > 12) return;
            budget += 1;
            var s = pool[poolIdx = (poolIdx + 1) % pool.Count];
            if (float.IsNaN(x)) { s.spatialBlend = 0; s.transform.position = Listener; }
            else
            {
                var p = new Vector3(x, World.HAt(x, y) + 1.2f, y);
                if ((p - Listener).sqrMagnitude > 330 * 330) return;
                s.spatialBlend = 1; s.transform.position = p;
            }
            s.clip = clip; s.volume = vol; s.pitch = pitch * U.Rand(0.95f, 1.05f);
            s.Play();
        }
        public static void Shot(float x, float y, string wid)
        {
            var k = Data.WEAPONS[wid].kind;
            string c = k == "pistol" ? "shot_pistol" : k == "smg" ? "shot_smg" : k == "shotgun" ? "shot_shotgun" : k == "sniper" ? "shot_sniper" : k == "dmr" ? "shot_dmr" : "shot_rifle";
            var g = GameManager.I;
            bool mine = g.player != null && U.D2(x, y, g.player.x, g.player.y) < 0.5f;
            if (mine) Play(c, float.NaN, float.NaN, 0.9f, wid == "rk7" ? 0.9f : 1);
            else Play(c, x, y, 1, wid == "rk7" ? 0.9f : 1);
        }
        public static void Footstep(Fighter e)
        {
            var lis = GameManager.I.FocusEntity();
            if (lis == null || U.D2(e.x, e.y, lis.x, lis.y) > 40 * 40) return;
            bool hard = World.OnRoad(e.x, e.y);
            if (!hard) foreach (var b in World.buildings) if (e.x > b.x && e.x < b.x + b.w && e.y > b.y && e.y < b.y + b.h) { hard = true; break; }
            float vol = (e.sprinting ? 0.7f : e.posture == Posture.Crouch ? 0.25f : e.posture == Posture.Prone ? 0.15f : 0.45f);
            if (e == lis) Play(hard ? "step_hard" : "step_grass", float.NaN, float.NaN, vol * 0.7f);
            else Play(hard ? "step_hard" : "step_grass", e.x, e.y, vol);
        }

        public static void StartEngine()
        {
            if (!engine || engine.isPlaying) return;
            rpm = 0.2f; engine.volume = 0; engine.Play(); skid.volume = 0; skid.Play();
        }
        public static void StopEngine()
        {
            if (!engine) return;
            engine.Stop(); skid.Stop();
        }
        public static void UpdateEngine(float dt)
        {
            budget = Mathf.Max(0, budget - dt * 40);
            var p = GameManager.I.player;
            if (!engine || !engine.isPlaying || p == null || p.vehicle == null) return;
            var c = p.vehicle; float s = Mathf.Abs(c.speed);
            int g = 1;
            while (g < GEARS.Length - 1 && s > GEARS[g]) g++;
            float lo = GEARS[g - 1], hi = GEARS[g];
            PlayerControl.DriveInput(out float thr, out _, out _);
            float throttle = thr > 0 ? 1 : 0;
            float target = 0.18f + 0.82f * Mathf.Clamp01((s - lo) / (hi - lo));
            if (g == 1) target = 0.18f + 0.7f * Mathf.Clamp01(s / hi) + throttle * 0.12f;
            rpm += (target - rpm) * Mathf.Min(1, dt * 6);
            float f = 32 + rpm * 95;
            engine.pitch = f / 50f;
            engine.volume = Settings.muted ? 0 : 0.35f + rpm * 0.3f + throttle * 0.1f;
            float sk = c.slip > 2.5f && s > 6 ? Mathf.Clamp01((c.slip - 2.5f) / 6) * 0.5f : 0;
            skid.volume = Settings.muted ? 0 : sk;
        }
    }
}
