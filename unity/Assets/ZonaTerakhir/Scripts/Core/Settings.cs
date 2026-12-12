// Opsi, statistik, nama, dan tata letak tombol sentuh. Disimpan di PlayerPrefs.
// Port dari js/lobby.js (bagian store / opsi / statistik).
using System;
using System.Collections.Generic;
using UnityEngine;

namespace ZonaTerakhir
{
    [Serializable]
    public class BtnPos { public string id; public float x, y, s = 1; }

    [Serializable]
    public class Options
    {
        public float sens = 1, ads = 1, vol = 80;
        public string gfx = "high";        // low / mid / high
        public float btnSize = 1, btnAlpha = 0.9f;
        public List<BtnPos> layout = new List<BtnPos>();
    }

    [Serializable]
    public class Stats { public int games, wins, kills, best, xp; }

    public static class Settings
    {
        public static Options opts = new Options();
        public static Stats stats = new Stats();
        public const int XP_LVL = 150;
        public static bool muted;

        public static void Load()
        {
            try { var s = PlayerPrefs.GetString("zt_opts", ""); if (s != "") opts = JsonUtility.FromJson<Options>(s); } catch { opts = new Options(); }
            if (string.IsNullOrEmpty(PlayerPrefs.GetString("zt_opts", ""))) opts.gfx = Application.isMobilePlatform ? "mid" : "high";
            try { var s = PlayerPrefs.GetString("zt_stats", ""); if (s != "") stats = JsonUtility.FromJson<Stats>(s); } catch { stats = new Stats(); }
            if (opts.layout == null) opts.layout = new List<BtnPos>();
        }
        public static void SaveOpts() { PlayerPrefs.SetString("zt_opts", JsonUtility.ToJson(opts)); PlayerPrefs.Save(); }

        public static string PlayerName
        {
            get { var n = PlayerPrefs.GetString("zt_name", "Pemain").Trim(); if (n.Length > 14) n = n.Substring(0, 14); return n == "" ? "Pemain" : n; }
            set { PlayerPrefs.SetString("zt_name", value); PlayerPrefs.Save(); }
        }

        public static int Level => 1 + stats.xp / XP_LVL;

        public static int RecordMatch(bool win, int rank, int kills)
        {
            stats.games++;
            if (win) stats.wins++;
            stats.kills += kills;
            if (stats.best == 0 || rank < stats.best) stats.best = rank;
            int gain = kills * 20 + Mathf.Max(0, 40 - rank) * 3 + (win ? 100 : 0);
            stats.xp += gain;
            PlayerPrefs.SetString("zt_stats", JsonUtility.ToJson(stats)); PlayerPrefs.Save();
            return gain;
        }

        // ---------- tampilan karakter (ganti baju di lobi) ----------
        public static readonly string[] SHIRTS = { "#cfc4a8", "#5a6a48", "#2f4f7a", "#e4e0d6", "#7a2f2f", "#2a2a2a", "#b0843a" };
        public static readonly string[] PANTS = { "#2c3e56", "#4a4f5a", "#3a3226", "#55603e", "#1e1e1e" };
        public static readonly string[] SCARVES = { "#7a3b2a", "#2b3a4a", "#5a5a2a", "#3a2a2a", "#8a6a3a" };
        public static readonly string[] SKINS = { "#f0c8a0", "#d8a47c", "#b07a52", "#7a4e30" };
        public static Look PlayerLook()
        {
            return new Look
            {
                skin = U.Hex(SKINS[PlayerPrefs.GetInt("zt_skin", 1) % SKINS.Length]),
                shirt = U.Hex(SHIRTS[PlayerPrefs.GetInt("zt_shirt", 0) % SHIRTS.Length]),
                pants = U.Hex(PANTS[PlayerPrefs.GetInt("zt_pants", 0) % PANTS.Length]),
                scarf = U.Hex(SCARVES[PlayerPrefs.GetInt("zt_scarf", 0) % SCARVES.Length]),
                helmetAlways = true,   // karakter pemain selalu memakai helm (helm loot tetap menentukan perlindungan)
            };
        }
        public static void Cycle(string key, int n) { PlayerPrefs.SetInt(key, (PlayerPrefs.GetInt(key, key == "zt_skin" ? 1 : 0) + 1) % n); PlayerPrefs.Save(); }

        public static void ApplyGfx()
        {
            string q = opts.gfx;
            int level = q == "low" ? 0 : q == "mid" ? 1 : 2;
            int count = QualitySettings.names.Length;
            if (count > 0) QualitySettings.SetQualityLevel(Mathf.Clamp(Mathf.RoundToInt(level / 2f * (count - 1)), 0, count - 1), true);
            QualitySettings.shadows = level == 0 ? ShadowQuality.Disable : ShadowQuality.All;
            QualitySettings.shadowDistance = level == 0 ? 0 : level == 1 ? 45 : 90;
            if (GameManager.I && GameManager.I.sun) GameManager.I.sun.shadows = level == 0 ? LightShadows.None : LightShadows.Soft;
            AudioListener.volume = muted ? 0 : opts.vol / 100f;
            PostFx.Apply(level);
        }

        public static BtnPos GetBtn(string id)
        {
            foreach (var b in opts.layout) if (b.id == id) return b;
            return null;
        }
    }
}
