import { useEffect, useRef, useState, type ReactNode } from "react";
import { QRCodeSVG } from "qrcode.react";
import "./qr.css";

export type Language = "th" | "en" | "zh";
export type Pass = { code: string; validForMs: number };
export type RollResult = {
  title: string;
  startsAt: string;
  venue: string;
  displayName: string;
  studentId: string | null;
  status: "present" | "late" | "absent" | "excused" | null;
  recorded: boolean;
};
const labels = {
  th: {
    refresh: "เปลี่ยนรหัสใน",
    retry: "ลองอีกครั้ง",
    error: "เปิด QR ไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อ",
    loading: "กำลังสร้าง QR…",
    camera: "วาง QR ให้อยู่ในกรอบ",
    denied: "เปิดกล้องไม่ได้ กรุณาอนุญาตกล้องในเบราว์เซอร์ หรือเลือกรูป QR",
    file: "เลือกรูป QR จากเครื่อง",
    invalid: "อ่าน QR ไม่ได้ ลองใช้รูปที่เห็นครบทั้งสี่มุม",
    wait: "กำลังอ่านรูป…",
    pause: "กล้องหยุดเมื่อออกจากหน้าจอ",
  },
  en: {
    refresh: "New code in",
    retry: "Try again",
    error: "Could not load QR. Check your connection.",
    loading: "Creating QR…",
    camera: "Place the QR code inside the frame",
    denied:
      "Camera unavailable. Allow camera access in your browser or choose an image.",
    file: "Choose QR image",
    invalid: "Could not read QR. Make sure all four corners are visible.",
    wait: "Reading image…",
    pause: "Camera paused while away",
  },
  zh: {
    refresh: "距刷新还有",
    retry: "重试",
    error: "无法加载二维码，请检查网络连接",
    loading: "正在生成二维码…",
    camera: "请将二维码放入框内",
    denied: "无法打开相机。请在浏览器中允许使用相机或选择图片。",
    file: "从相册选择二维码",
    invalid: "无法识别二维码，请确保四角完整可见",
    wait: "正在读取图片…",
    pause: "切换屏幕后相机已暂停",
  },
};
export function RollingQr({
  language,
  issue,
  revoke,
  alt,
  hidden,
  check,
  onChecked,
}: {
  language: Language;
  issue: () => Promise<Pass | { hidden: true }>;
  revoke?: (code: string) => void;
  alt: string;
  hidden?: ReactNode;
  check?: (code: string) => Promise<{ title: string | null }>;
  onChecked?: (title: string) => void;
}) {
  const t = labels[language];
  const [key, retry] = useState(0);
  const [state, set] = useState<Pass | "loading" | "hidden" | "failed">(
    "loading",
  );
  const [seconds, time] = useState(0);
  useEffect(() => {
    let active = true;
    let timer: number | undefined;
    let displayed: string | undefined;
    async function load() {
      try {
        const start = Date.now();
        const data = await issue();
        if (!active) {
          if ("code" in data) revoke?.(data.code);
          return;
        }
        if ("hidden" in data) {
          set("hidden");
          return;
        }
        displayed = data.code;
        const expiresAt = start + data.validForMs;
        const tick = () => {
          const left = Math.ceil((expiresAt - Date.now()) / 1000);
          if (left <= 0) {
            window.clearInterval(timer);
            set("loading");
            void load();
          } else time(left);
        };
        if (expiresAt <= Date.now()) {
          set("failed");
          return;
        }
        set(data);
        timer = window.setInterval(tick, 1000);
        tick();
      } catch {
        if (active) set("failed");
      }
    }
    const initial = window.setTimeout(load, 0);
    return () => {
      window.clearTimeout(initial);
      active = false;
      window.clearInterval(timer);
      if (displayed) revoke?.(displayed);
    };
  }, [key, issue, revoke]);
  useEffect(() => {
    if (!check || !onChecked || typeof state === "string") return;
    let busy = false,
      active = true;
    const timer = window.setInterval(async () => {
      if (busy || document.hidden) return;
      busy = true;
      try {
        const result = await check(state.code);
        if (active && result.title) onChecked(result.title);
      } catch {
        /* A failed status read never changes attendance. */
      } finally {
        busy = false;
      }
    }, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [state, check, onChecked]);
  if (state === "hidden") return hidden;
  if (state === "failed")
    return (
      <div className="c2t-qr-message">
        <p role="alert">{t.error}</p>
        <button
          type="button"
          onClick={() => {
            set("loading");
            retry((k) => k + 1);
          }}
        >
          {t.retry}
        </button>
      </div>
    );
  if (state === "loading")
    return (
      <div className="c2t-qr-message" role="status">
        {t.loading}
      </div>
    );
  return (
    <div className="c2t-qr-code">
      <QRCodeSVG
        value={state.code}
        size={320}
        level="M"
        marginSize={4}
        fgColor="#0b1c35"
        bgColor="#ffffff"
        role="img"
        aria-label={alt}
      />
      <div className="c2t-qr-timer">
        <span aria-hidden /> {t.refresh} {Math.floor(seconds / 60)}:
        {String(seconds % 60).padStart(2, "0")}
      </div>
    </div>
  );
}

async function scan(
  source: CanvasImageSource,
  width: number,
  height: number,
  limit: number,
) {
  const { default: decode } = await import("jsqr");
  const canvas = document.createElement("canvas");
  const scale = Math.min(1, limit / Math.max(width, height));
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx || !canvas.width || !canvas.height) return;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return decode(data, canvas.width, canvas.height, {
    inversionAttempts: "dontInvert",
  })?.data;
}

export function QrScanner({
  language,
  onRead,
}: {
  language: Language;
  onRead: (code: string) => void;
}) {
  const t = labels[language];
  const video = useRef<HTMLVideoElement>(null);
  const file = useRef<HTMLInputElement>(null);
  const reading = useRef(false);
  const [problem, setProblem] = useState<"denied" | "pause">();
  const [fileState, setFile] = useState<"wait" | "invalid">();
  const [attempt, again] = useState(0);
  const callback = useRef(onRead);
  useEffect(() => {
    callback.current = onRead;
  }, [onRead]);
  useEffect(() => {
    let stopped = false,
      stream: MediaStream | undefined,
      timer: number | undefined;
    const player = video.current;
    function stop() {
      stopped = true;
      window.clearTimeout(timer);
      stream?.getTracks().forEach((track) => track.stop());
      if (player) player.srcObject = null;
    }
    function hide() {
      if (document.hidden) {
        stop();
        setProblem("pause");
      }
    }
    async function frame() {
      if (stopped || !player) return;
      if (player.readyState >= 2 && !reading.current) {
        try {
          const found = await scan(
            player,
            player.videoWidth,
            player.videoHeight,
            800,
          );
          if (found && !stopped && !reading.current) {
            stop();
            callback.current(found);
            return;
          }
        } catch {
          stop();
          setProblem("denied");
          return;
        }
      }
      if (!stopped) timer = window.setTimeout(frame, 280);
    }
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: "environment" } },
        });
        if (!player || stopped) {
          stop();
          return;
        }
        player.srcObject = stream;
        await player.play();
        void frame();
      } catch {
        if (!stopped) {
          stop();
          setProblem("denied");
        }
      }
    }
    document.addEventListener("visibilitychange", hide);
    const initial = window.setTimeout(start, 0);
    return () => {
      window.clearTimeout(initial);
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, [attempt]);
  async function upload(image: File) {
    if (reading.current) return;
    reading.current = true;
    setFile("wait");
    try {
      const bitmap = await createImageBitmap(image);
      try {
        const value = await scan(bitmap, bitmap.width, bitmap.height, 1800);
        if (value && file.current) {
          callback.current(value);
          return;
        }
      } finally {
        bitmap.close();
      }
    } catch {
      /* Invalid or unsupported image. */
    } finally {
      reading.current = false;
    }
    setFile("invalid");
  }
  return (
    <div className="c2t-qr-scan">
      <div hidden={!!problem} className="c2t-qr-camera">
        <video ref={video} muted playsInline aria-label={t.camera} />
      </div>
      {problem ? (
        <div className="c2t-qr-message">
          <p role="status">{t[problem]}</p>
          <button
            type="button"
            onClick={() => {
              setProblem(undefined);
              again((n) => n + 1);
            }}
          >
            {t.retry}
          </button>
        </div>
      ) : (
        <p>{t.camera}</p>
      )}
      {fileState && <p role="status">{t[fileState]}</p>}
      <input
        ref={file}
        hidden
        type="file"
        accept="image/*"
        aria-label={t.file}
        onChange={(e) => {
          const image = e.target.files?.[0];
          e.target.value = "";
          if (image) void upload(image);
        }}
      />
      <button
        type="button"
        disabled={fileState === "wait"}
        onClick={() => file.current?.click()}
      >
        {t.file}
      </button>
    </div>
  );
}
