import { useState } from "react";

interface BrandLogoProps {
  size?: "sm" | "lg";
}

export function BrandLogo({ size = "sm" }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const dims =
    size === "lg"
      ? "w-16 h-16 rounded-2xl"
      : "w-9 h-9 rounded-xl";

  return (
    <div
      className={`${dims} relative overflow-hidden shrink-0 bg-[#0D0F17] border border-white/15 flex items-center justify-center shadow-lg`}
    >
      {!imgFailed ? (
        <img
          src="/src/assets/images/vesper_brand_logo_1797559682412.jpg"
          alt="Yogisha emblem logo"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <svg
          viewBox="0 0 36 36"
          fill="none"
          className="w-3/5 h-3/5"
          aria-hidden="true"
        >
          <path
            d="M22 6C15.373 6 10 11.373 10 18C10 24.627 15.373 30 22 30C17.582 30 14 24.627 14 18C14 11.373 17.582 6 22 6Z"
            fill="#E2E8F0"
          />
          <path
            d="M12 18H15L17.5 11L20.5 25L23.5 14L25.5 18H28"
            stroke="#38BDF8"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      )}
    </div>
  );
}
