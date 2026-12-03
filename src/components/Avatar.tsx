import React from 'react';
import { getInitials, stringToAvatarColor } from '../utils/encoding';

interface AvatarProps {
  name: string;
  size?: number;
  className?: string;
}

export const Avatar = React.memo(function Avatar({
  name,
  size = 40,
  className = ''
}: AvatarProps) {
  const initials = getInitials(name);
  const bg = stringToAvatarColor(name || '?');

  return (
    <div
      className={`rounded-full flex items-center justify-center text-white font-bold shrink-0 select-none ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: Math.max(10, Math.floor(size * 0.38)),
        backgroundColor: bg
      }}
      aria-hidden="true"
    >
      {initials}
    </div>
  );
});
