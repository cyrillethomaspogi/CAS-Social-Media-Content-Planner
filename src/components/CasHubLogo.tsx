import React, { useId } from 'react';

interface CasHubLogoProps {
  size?: number;
  className?: string;
}

export const CasHubLogo: React.FC<CasHubLogoProps> = ({
  size = 44,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const topArcId = `cas-top-arc-${uid}`;
  const bottomArcId = `cas-bottom-arc-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 400 400"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="College of Arts and Sciences — CAS Content Hub, City College of Cagayan de Oro Logo"
      className={className}
    >
      <defs>
        <path id={topArcId} d="M 52,200 A 148,148 0 1,1 348,200" />
        <path id={bottomArcId} d="M 38,200 A 162,162 0 0,0 362,200" />
      </defs>

      {/* Outer seal background & rings */}
      <circle cx="200" cy="200" r="194" fill="#FBF9F2" stroke="#0F401D" strokeWidth="8" />
      <circle cx="200" cy="200" r="184" fill="none" stroke="#0F401D" strokeWidth="2.5" />

      {/* Outer ring curved text */}
      <text
        fill="#0F401D"
        fontFamily="Georgia, 'Times New Roman', serif"
        fontSize="22"
        fontWeight="700"
        letterSpacing="1.6"
      >
        <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
          COLLEGE OF ARTS AND SCIENCES
        </textPath>
      </text>

      <text
        fill="#0F401D"
        fontFamily="Georgia, 'Times New Roman', serif"
        fontSize="19.5"
        fontWeight="700"
        letterSpacing="1.2"
      >
        <textPath href={`#${bottomArcId}`} startOffset="50%" textAnchor="middle">
          CITY COLLEGE OF CAGAYAN DE ORO
        </textPath>
      </text>

      {/* Left & Right 4-point ring stars */}
      <path d="M35 184 L40 196 L52 200 L40 204 L35 216 L30 204 L18 200 L30 196 Z" fill="#0F401D" />
      <path d="M365 184 L370 196 L382 200 L370 204 L365 216 L360 204 L348 200 L360 196 Z" fill="#0F401D" />

      {/* Inner deep forest green disc */}
      <circle cx="200" cy="200" r="140" fill="#0F401D" stroke="#0F401D" strokeWidth="3" />
      <circle cx="200" cy="200" r="144" fill="none" stroke="#0F401D" strokeWidth="2.5" />

      {/* Gold crescent arcs */}
      <path
        d="M 102 225 C 58 175, 92 86, 200 78 C 228 76, 248 82, 260 90 C 218 76, 128 96, 108 164 C 98 196, 108 214, 122 226 Z"
        fill="#E5AF28"
      />
      <path
        d="M 275 232 C 304 226, 326 204, 332 178 C 330 218, 304 242, 268 242 Z"
        fill="#E5AF28"
      />

      {/* Calendar illustration */}
      <g>
        <rect
          x="128"
          y="118"
          width="106"
          height="108"
          rx="10"
          fill="#F4F4EE"
          stroke="#0F401D"
          strokeWidth="4"
        />
        <rect
          x="128"
          y="118"
          width="106"
          height="24"
          rx="8"
          fill="#0F401D"
        />
        {/* Calendar binder rings */}
        <rect x="152" y="106" width="8" height="22" rx="4" fill="#FBF9F2" stroke="#0F401D" strokeWidth="3" />
        <rect x="198" y="106" width="8" height="22" rx="4" fill="#FBF9F2" stroke="#0F401D" strokeWidth="3" />

        {/* 3x3 Calendar cells */}
        <rect x="142" y="150" width="20" height="16" rx="3" fill="#C9CCC8" />
        <rect x="171" y="150" width="20" height="16" rx="3" fill="#C9CCC8" />
        <rect x="200" y="150" width="20" height="16" rx="3" fill="#C9CCC8" />

        <rect x="142" y="173" width="20" height="16" rx="3" fill="#C9CCC8" />
        <rect x="171" y="173" width="20" height="16" rx="3" fill="#C9CCC8" />
        {/* Highlighted Maroon Checkmark Cell */}
        <rect x="200" y="171" width="22" height="19" rx="3.5" fill="#6B1422" />
        <path
          d="M 205.5 180.5 L 209.5 184.5 L 217 176.5"
          stroke="#FBF9F2"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        <rect x="142" y="196" width="20" height="15" rx="3" fill="#C9CCC8" />
        <rect x="171" y="196" width="20" height="15" rx="3" fill="#C9CCC8" />
        <rect x="200" y="196" width="20" height="15" rx="3" fill="#C9CCC8" />
      </g>

      {/* Angled pencil on left */}
      <g transform="translate(88 152) rotate(-36)">
        <rect x="0" y="0" width="20" height="10" rx="3" fill="#E5AF28" stroke="#FBF9F2" strokeWidth="2" />
        <rect x="0" y="10" width="20" height="44" fill="#0F401D" stroke="#FBF9F2" strokeWidth="2.5" />
        <line x1="7" y1="12" x2="7" y2="52" stroke="#FBF9F2" strokeWidth="1.5" />
        <line x1="13" y1="12" x2="13" y2="52" stroke="#FBF9F2" strokeWidth="1.5" />
        <polygon points="0,54 20,54 10,72" fill="#FBF9F2" stroke="#0F401D" strokeWidth="2" />
        <polygon points="7,66 13,66 10,72" fill="#0F401D" />
      </g>

      {/* Megaphone on upper right */}
      <g transform="translate(226 100) rotate(-14)">
        <rect x="10" y="34" width="12" height="24" rx="4" fill="#FBF9F2" stroke="#0F401D" strokeWidth="2.5" />
        <polygon points="0,20 18,16 18,36 0,32" fill="#0F401D" stroke="#FBF9F2" strokeWidth="2" />
        <polygon points="18,16 54,4 54,48 18,36" fill="#FBF9F2" stroke="#0F401D" strokeWidth="3" />
        <ellipse cx="54" cy="26" rx="7" ry="22" fill="#E9EBE7" stroke="#0F401D" strokeWidth="3" />
        <ellipse cx="54" cy="26" rx="3" ry="9" fill="#E5AF28" stroke="#0F401D" strokeWidth="2" />
        {/* Sound rays */}
        <line x1="68" y1="14" x2="78" y2="8" stroke="#E5AF28" strokeWidth="4" strokeLinecap="round" />
        <line x1="71" y1="26" x2="83" y2="26" stroke="#E5AF28" strokeWidth="4" strokeLinecap="round" />
        <line x1="68" y1="38" x2="78" y2="44" stroke="#E5AF28" strokeWidth="4" strokeLinecap="round" />
      </g>

      {/* Play button badge on middle right */}
      <g>
        <circle cx="288" cy="184" r="30" fill="#FBF9F2" stroke="#E5AF28" strokeWidth="7" />
        <polygon points="281,170 281,198 303,184" fill="#0F401D" />
      </g>

      {/* Sparkles */}
      <path d="M196 92 L199 99 L206 102 L199 105 L196 112 L193 105 L186 102 L193 99 Z" fill="#FBF9F2" />
      <path d="M318 148 L320 153 L325 155 L320 157 L318 162 L316 157 L311 155 L316 153 Z" fill="#FBF9F2" />
      <path d="M78 206 L80 211 L85 213 L80 215 L78 220 L76 215 L71 213 L76 211 Z" fill="#FBF9F2" />

      {/* Bold CAS wordmark */}
      <text
        x="200"
        y="252"
        textAnchor="middle"
        fontFamily="Georgia, 'Times New Roman', serif"
        fontSize="68"
        fontWeight="900"
        fill="#0F401D"
        stroke="#FBF9F2"
        strokeWidth="6"
        paintOrder="stroke"
        letterSpacing="2"
      >
        CAS
      </text>

      {/* Gold Ribbon Banner: CONTENT HUB */}
      <g>
        <polygon points="78,248 106,256 106,290 78,284 88,266" fill="#D49B1A" stroke="#0F401D" strokeWidth="2.5" />
        <polygon points="322,248 294,256 294,290 322,284 312,266" fill="#D49B1A" stroke="#0F401D" strokeWidth="2.5" />
        <path
          d="M 98 248 Q 200 264 302 248 L 298 288 Q 200 304 102 288 Z"
          fill="#E5AF28"
          stroke="#0F401D"
          strokeWidth="3"
        />
        <text
          x="200"
          y="279"
          textAnchor="middle"
          fontFamily="Georgia, 'Times New Roman', serif"
          fontSize="24"
          fontWeight="700"
          fill="#0F401D"
          letterSpacing="1.6"
        >
          CONTENT HUB
        </text>
      </g>

      {/* Open book at bottom */}
      <g>
        <path
          d="M 148 314 L 166 294 Q 186 296 200 306 Q 214 296 234 294 L 252 314 Q 222 312 200 320 Q 178 312 148 314 Z"
          fill="#FBF9F2"
          stroke="#0F401D"
          strokeWidth="2.5"
        />
        <path
          d="M 148 314 Q 176 312 200 321 Q 224 312 252 314 L 248 320 Q 220 318 200 326 Q 180 318 152 320 Z"
          fill="#E5AF28"
          stroke="#0F401D"
          strokeWidth="2"
        />
        <line x1="200" y1="306" x2="200" y2="321" stroke="#0F401D" strokeWidth="2.5" />
      </g>
    </svg>
  );
};
