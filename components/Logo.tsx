import React from 'react';

interface LogoProps {
  variant?: 'navigation' | 'hero' | 'footer';
  size?: 'small' | 'medium' | 'large';
  showText?: boolean;
  className?: string;
}

// Resolved against the Vite base so the mark survives both deploy targets:
// '/' on Vercel and '/Football-Freestyle/' on GitHub Pages.
const LOGO_SRC = `${import.meta.env.BASE_URL}favicon.svg`;

const Logo: React.FC<LogoProps> = ({
  variant = 'navigation',
  size = 'medium',
  showText = true,
  className = '',
}) => {
  const sizeClasses = {
    small: 'w-6 h-6 sm:w-8 sm:h-8 md:w-10 md:h-10',
    medium: 'w-8 h-8 sm:w-10 sm:h-10 md:w-12 md:h-12',
    large: 'w-12 h-12 sm:w-16 sm:h-16 md:w-20 md:h-20',
  };

  const textSizes = {
    small: 'text-sm sm:text-lg md:text-xl',
    medium: 'text-lg sm:text-xl md:text-2xl',
    large: 'text-xl sm:text-2xl md:text-4xl',
  };

  const variantClasses = {
    navigation: 'group cursor-pointer',
    hero: 'group',
    footer: 'group opacity-80 hover:opacity-100',
  };

  return (
    <div className={`flex items-center gap-4 ${variantClasses[variant]} ${className}`}>
      <div
        className={`
          relative ${sizeClasses[size]}
          bg-black flex items-center justify-center
          text-[#CCFF00] font-display font-bold ${textSizes[size]}
          transition-all duration-500
          border border-white/10
          group-hover:border-[#CCFF00]
          group-hover:glow-green
          ${variant === 'navigation' ? 'rounded-sm' : 'rounded-lg'}
        `}
      >
        <img
          src={LOGO_SRC}
          alt=""
          aria-hidden="true"
          width={64}
          height={64}
          className="w-full h-full object-contain"
        />
        <div className="absolute -top-1 -left-1 w-2 h-2 bg-[#CCFF00] group-hover:animate-ping" />
      </div>

      {showText && (
        <div className="flex flex-col">
          <span
            className={`
              font-display font-black tracking-tighter uppercase italic text-white
              ${textSizes[size]}
              ${variant === 'navigation' ? 'hidden sm:block' : ''}
            `}
          >
            Mattathias <span className="text-white/40">Abraham</span>
          </span>
          {variant === 'hero' && (
            <span className="text-[#CCFF00] font-mono text-xs uppercase tracking-[0.3em] mt-1">
              Football Creator
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default Logo;
