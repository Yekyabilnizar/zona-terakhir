// Pembungkus input: bekerja dengan Input System baru (bawaan Unity 6) maupun Input Manager lama.
// Posisi sentuhan dikembalikan dalam koordinat GUI (0,0 = kiri atas layar).
using System.Collections.Generic;
using UnityEngine;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
using UnityEngine.InputSystem.EnhancedTouch;
using ETouch = UnityEngine.InputSystem.EnhancedTouch.Touch;
#endif

namespace ZonaTerakhir
{
    public enum K { W, A, S, D, Up, Down, Left, Right, Shift, Space, C, Z, R, B, F, X, V, N, M, Tab, Esc, D1, D2, D3, D7, D8, D9, D0, COUNT }

    public enum TPhase { Began, Moved, Ended }

    public struct TouchP { public int id; public Vector2 pos; public TPhase phase; }

    public static class InputWrap
    {
        static readonly bool[] held = new bool[(int)K.COUNT];
        static readonly bool[] down = new bool[(int)K.COUNT];
        public static Vector2 MouseDelta;
        public static bool MouseLeft, MouseLeftDown, MouseLeftUp, MouseRight, MouseRightDown, MouseRightUp;
        public static float Scroll;
        public static readonly List<TouchP> Touches = new List<TouchP>();
        public static bool IsTouch;
        // ketukan/klik baru frame ini (koordinat GUI, 0,0 = kiri atas) + teks yang diketik frame ini.
        // Dipakai HUD sebagai cadangan jika IMGUI tidak menerima event (mis. hanya Input System baru).
        public static bool PointerDown;
        public static Vector2 PointerPos, MousePos;
        public static string Typed = "";
        static readonly System.Text.StringBuilder typedBuf = new System.Text.StringBuilder();
        static bool inited;

        public static bool Key(K k) => held[(int)k];
        public static bool KeyDown(K k) => down[(int)k];

        static void Init()
        {
            inited = true;
            IsTouch = Application.isMobilePlatform;
#if ENABLE_INPUT_SYSTEM
            EnhancedTouchSupport.Enable();
            if (Keyboard.current != null) Keyboard.current.onTextInput += c => typedBuf.Append(c);
#endif
        }

#if ENABLE_INPUT_SYSTEM
        static readonly Key[] map =
        {
            UnityEngine.InputSystem.Key.W, UnityEngine.InputSystem.Key.A, UnityEngine.InputSystem.Key.S, UnityEngine.InputSystem.Key.D,
            UnityEngine.InputSystem.Key.UpArrow, UnityEngine.InputSystem.Key.DownArrow, UnityEngine.InputSystem.Key.LeftArrow, UnityEngine.InputSystem.Key.RightArrow,
            UnityEngine.InputSystem.Key.LeftShift, UnityEngine.InputSystem.Key.Space, UnityEngine.InputSystem.Key.C, UnityEngine.InputSystem.Key.Z,
            UnityEngine.InputSystem.Key.R, UnityEngine.InputSystem.Key.B, UnityEngine.InputSystem.Key.F, UnityEngine.InputSystem.Key.X,
            UnityEngine.InputSystem.Key.V, UnityEngine.InputSystem.Key.N, UnityEngine.InputSystem.Key.M, UnityEngine.InputSystem.Key.Tab,
            UnityEngine.InputSystem.Key.Escape, UnityEngine.InputSystem.Key.Digit1, UnityEngine.InputSystem.Key.Digit2, UnityEngine.InputSystem.Key.Digit3,
            UnityEngine.InputSystem.Key.Digit7, UnityEngine.InputSystem.Key.Digit8, UnityEngine.InputSystem.Key.Digit9, UnityEngine.InputSystem.Key.Digit0,
        };

        public static void Tick()
        {
            if (!inited) Init();
            var kb = Keyboard.current;
            for (int i = 0; i < (int)K.COUNT; i++)
            {
                bool h = kb != null && kb[map[i]].isPressed;
                if (i == (int)K.Shift && kb != null) h |= kb[UnityEngine.InputSystem.Key.RightShift].isPressed;
                down[i] = h && !held[i];
                held[i] = h;
            }
            var ms = Mouse.current;
            if (ms != null)
            {
                MouseDelta = ms.delta.ReadValue();
                bool l = ms.leftButton.isPressed, r = ms.rightButton.isPressed;
                MouseLeftDown = l && !MouseLeft; MouseLeftUp = !l && MouseLeft; MouseLeft = l;
                MouseRightDown = r && !MouseRight; MouseRightUp = !r && MouseRight; MouseRight = r;
                Scroll = ms.scroll.ReadValue().y;
            }
            Touches.Clear();
            foreach (var t in ETouch.activeTouches)
            {
                var ph = t.phase;
                TPhase p = ph == UnityEngine.InputSystem.TouchPhase.Began ? TPhase.Began
                    : (ph == UnityEngine.InputSystem.TouchPhase.Ended || ph == UnityEngine.InputSystem.TouchPhase.Canceled) ? TPhase.Ended : TPhase.Moved;
                var sp = t.screenPosition;
                Touches.Add(new TouchP { id = t.touchId, pos = new Vector2(sp.x, Screen.height - sp.y), phase = p });
                IsTouch = true;
            }
            PointerDown = false;
            foreach (var t in Touches) if (t.phase == TPhase.Began) { PointerDown = true; PointerPos = t.pos; break; }
            if (ms != null) { var mp0 = ms.position.ReadValue(); MousePos = new Vector2(mp0.x, Screen.height - mp0.y); }
            if (!PointerDown && ms != null && MouseLeftDown) { var mp = ms.position.ReadValue(); PointerDown = true; PointerPos = new Vector2(mp.x, Screen.height - mp.y); }
            if (kb != null && kb[UnityEngine.InputSystem.Key.Backspace].wasPressedThisFrame) typedBuf.Append('\b');
            if (kb != null && (kb[UnityEngine.InputSystem.Key.Enter].wasPressedThisFrame || kb[UnityEngine.InputSystem.Key.NumpadEnter].wasPressedThisFrame)) typedBuf.Append('\n');
            Typed = typedBuf.ToString(); typedBuf.Clear();
            // pada perangkat sentuh, abaikan "mouse" tiruan dari sentuhan
            if (IsTouch && Touches.Count > 0) { MouseLeft = MouseLeftDown = MouseRight = MouseRightDown = false; MouseDelta = Vector2.zero; }
        }
#else
        static readonly KeyCode[] map =
        {
            KeyCode.W, KeyCode.A, KeyCode.S, KeyCode.D, KeyCode.UpArrow, KeyCode.DownArrow, KeyCode.LeftArrow, KeyCode.RightArrow,
            KeyCode.LeftShift, KeyCode.Space, KeyCode.C, KeyCode.Z, KeyCode.R, KeyCode.B, KeyCode.F, KeyCode.X, KeyCode.V, KeyCode.N,
            KeyCode.M, KeyCode.Tab, KeyCode.Escape, KeyCode.Alpha1, KeyCode.Alpha2, KeyCode.Alpha3, KeyCode.Alpha7, KeyCode.Alpha8,
            KeyCode.Alpha9, KeyCode.Alpha0,
        };
        public static void Tick()
        {
            if (!inited) Init();
            for (int i = 0; i < (int)K.COUNT; i++)
            {
                bool h = Input.GetKey(map[i]) || (i == (int)K.Shift && Input.GetKey(KeyCode.RightShift));
                down[i] = h && !held[i];
                held[i] = h;
            }
            MouseDelta = new Vector2(Input.GetAxisRaw("Mouse X"), Input.GetAxisRaw("Mouse Y")) * 10f;
            bool l = Input.GetMouseButton(0), r = Input.GetMouseButton(1);
            MouseLeftDown = l && !MouseLeft; MouseLeftUp = !l && MouseLeft; MouseLeft = l;
            MouseRightDown = r && !MouseRight; MouseRightUp = !r && MouseRight; MouseRight = r;
            Scroll = Input.mouseScrollDelta.y;
            Touches.Clear();
            for (int i = 0; i < Input.touchCount; i++)
            {
                var t = Input.GetTouch(i);
                TPhase p = t.phase == UnityEngine.TouchPhase.Began ? TPhase.Began
                    : (t.phase == UnityEngine.TouchPhase.Ended || t.phase == UnityEngine.TouchPhase.Canceled) ? TPhase.Ended : TPhase.Moved;
                Touches.Add(new TouchP { id = t.fingerId, pos = new Vector2(t.position.x, Screen.height - t.position.y), phase = p });
                IsTouch = true;
            }
            PointerDown = false;
            foreach (var t in Touches) if (t.phase == TPhase.Began) { PointerDown = true; PointerPos = t.pos; break; }
            MousePos = new Vector2(Input.mousePosition.x, Screen.height - Input.mousePosition.y);
            if (!PointerDown && MouseLeftDown) { PointerDown = true; PointerPos = new Vector2(Input.mousePosition.x, Screen.height - Input.mousePosition.y); }
            Typed = Input.inputString.Replace('\r', '\n');
            if (IsTouch && Touches.Count > 0) { MouseLeft = MouseLeftDown = MouseRight = MouseRightDown = false; MouseDelta = Vector2.zero; }
        }
#endif
    }
}
