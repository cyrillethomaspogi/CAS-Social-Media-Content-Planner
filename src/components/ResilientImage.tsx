import React, { useState } from 'react';
import { FileImage } from 'lucide-react';

interface ResilientImageProps {
  src?: string;
  alt: string;
  title?: string;
  className?: string;
  fallbackClassName?: string;
}

export const ResilientImage: React.FC<ResilientImageProps> = ({
  src,
  alt,
  title,
  className = 'h-full w-full object-cover',
  fallbackClassName = 'flex h-full w-full flex-col items-center justify-center bg-[#F3F1EC] text-[#686B74]',
}) => {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div className={fallbackClassName} role="img" aria-label={alt}>
        <FileImage className="h-5 w-5 text-[#7A1C24]/70" />
        {title && (
          <span className="mt-1.5 max-w-[16ch] truncate px-2 text-center text-[11px] font-medium text-[#4A4E5A]">
            {title}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};
