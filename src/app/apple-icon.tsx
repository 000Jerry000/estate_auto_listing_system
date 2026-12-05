import { ImageResponse } from "next/og";

/** iOS ホーム画面用アイコン（角丸は端末側で付くため全面塗り） */
export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #2a78e4, #0055c6)",
        }}
      >
        <svg width="132" height="132" viewBox="8 8 48 48">
          <path d="M32 12 L53 30 H47 V51 H17 V30 H11 Z" fill="#ffffff" stroke="#ffffff" strokeWidth="3" strokeLinejoin="round" />
          <rect x="27.5" y="37" width="9" height="15.5" rx="1.5" fill="#1565d7" />
        </svg>
      </div>
    ),
    { ...size },
  );
}
