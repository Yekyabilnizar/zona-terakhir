// Kelas data untuk pemain/bot, senjata, loot, mobil, peluru, dan rintangan.
using System.Collections.Generic;
using UnityEngine;

namespace ZonaTerakhir
{
    public class WeaponInst
    {
        public string id; public int mag; public bool auto;
        public WeaponDef D => Data.WEAPONS[id];
    }

    public enum Posture { Stand, Crouch, Prone, Sit, Dead }

    // Pemain dan bot memakai kelas yang sama (seperti makeEntity di versi JS).
    public class Fighter
    {
        public float x, y, r = 0.42f, jy, jv, hp = 100, boost;
        public Dictionary<string, int> ammo = new Dictionary<string, int>();
        public Dictionary<string, int> heals = new Dictionary<string, int>();
        public int helmet, vest, scope;
        public float helmetDur, vestDur;
        public WeaponInst[] weapons = new WeaponInst[3];
        public int slot = -1;
        public Posture posture = Posture.Stand;
        public float stamina = 100;
        public bool sprinting, wantSprint, ads;
        public float angle, pitch, cool, reloadT, healT, hitT, punchT;
        public string healId;
        public string name; public bool isPlayer, alive = true;
        public int kills;
        public bool moving, inBush;
        public float deadT, walkPh, vx, vy, mvx, mvy, spd, turnRate, prevAngle = float.NaN;
        public Car vehicle;
        public Fighter lastAttacker;
        // AI
        public Fighter target, alert;
        public float react, thinkT, wanderT, strafe = 1, strafeT, postureT, alertT, stuckT, unstickT, unstickAng, lastX, lastY;
        public float aimNoise, aimNoiseP, aimNoiseT;
        public Vector2? wander;
        public Loot lootGoal;
        // tampilan
        public HumanModel model;
        public Look look;

        public Fighter(float x, float y, string name, bool isPlayer)
        {
            this.x = x; this.y = y; this.name = name; this.isPlayer = isPlayer;
            lastX = x; lastY = y;
            angle = U.Rand(-Mathf.PI, Mathf.PI);
            thinkT = U.Rand(0, 0.3f);
            foreach (var a in Data.AmmoIds) ammo[a] = 0;
            foreach (var h in Data.HealIds) heals[h] = 0;
        }
        public WeaponInst Cur => slot >= 0 ? weapons[slot] : null;
    }

    public class Loot
    {
        public float x, y, cool;
        public string type;      // weapon, ammo, heal, helmet, vest, scope
        public string id;        // id senjata / obat
        public string ammo;      // jenis peluru
        public int amount, level, mag;
        public GameObject go;
    }

    public class Car
    {
        public float x, y, angle, tp, tr, slip, speed, vx, vy, roll, pitchA, steer, prevSpeed;
        public float hp = 500, maxHp = 500, burnT, wheelRot;
        public Fighter driver; public string kind; public bool wreck; public Fighter lastHit;
        public CarModel model;
    }

    public class Bullet
    {
        public float x, y, h, vx, vy, vh, dmg, life, sx, sy, sh, dist, range;
        public Fighter owner;
    }

    public enum ObsKind { Rect, Circle }

    // Rintangan untuk tabrakan 2D + tinggi (base..ht di atas tanah gy).
    public class Obstacle
    {
        public ObsKind kind;
        public float x, y, w, h, r;      // rect: x,y,w,h ; circle: x,y,r
        public float baseH, ht, gy;      // base & ht relatif terhadap tanah gy
        public string type, mat;
        public bool solid;
        public Color color;
        public float scale = 1; public bool pine, horiz;
    }

    public class Building
    {
        public float x, y, w, h, gz; public string mat;
        public List<Obstacle> obs = new List<Obstacle>();
        public List<Obstacle> wins = new List<Obstacle>();
    }

    public class Road { public float x, y, w, h; public bool horiz; }
    public class Bush { public float x, y, r; }

    public class Look
    {
        public Color skin = U.Hex("#d8a47c"), shirt = U.Hex("#5a6a48"), pants = U.Hex("#4a4f5a"), hair = U.Hex("#1a1410");
        public Color scarf = U.Hex("#7a3b2a");
        public bool gloves = true, helmetAlways;
    }

    public class FeedItem { public string text; public float t; public bool mine; }
    public class Announce { public string text; public float t; }
    public class ShotPing { public Fighter e; public float x, y, t; public bool big; }
}
