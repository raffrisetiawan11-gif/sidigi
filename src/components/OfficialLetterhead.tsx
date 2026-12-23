import React from 'react';
import { resolveLetterheadDisplay } from '../lib/letterheadUtils';
import type { LetterheadConfigRecord, SchoolProfileRecord } from '../types/portal';

interface OfficialLetterheadProps {
  letterhead?: LetterheadConfigRecord;
  schoolProfile?: SchoolProfileRecord;
  documentTitle?: string;
  compact?: boolean;
}

export const OfficialLetterhead: React.FC<OfficialLetterheadProps> = ({
  letterhead,
  schoolProfile,
  documentTitle,
  compact = false,
}) => {
  const kop = resolveLetterheadDisplay(letterhead, schoolProfile);

  if (!kop.useOfficialKop) {
    return (
      <header className="text-center border-b-2 border-slate-900 pb-4 mb-5">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-700">
          {kop.schoolLine}
          {schoolProfile?.npsn ? ` · NPSN ${schoolProfile.npsn}` : ''}
        </p>
        {documentTitle && (
          <h1 className="text-lg sm:text-xl font-bold text-slate-900 mt-0.5">
            {documentTitle}
          </h1>
        )}
        {(kop.addressLine || kop.contactLine) && (
          <p className="text-[11px] text-slate-600 mt-0.5">
            {[kop.addressLine, kop.contactLine].filter(Boolean).join(' · ')}
          </p>
        )}
      </header>
    );
  }

  const reserveSideSlots = kop.showLeftLogo || kop.showRightLogo;
  const logoSizeClass = compact
    ? 'w-14 h-14 sm:w-16 sm:h-16'
    : 'w-16 h-16 sm:w-20 sm:h-20';

  return (
    <header className={compact ? 'mb-3' : 'mb-5'}>
      <div className="flex items-center justify-between gap-3 sm:gap-4 pb-2.5">
        {/* Left Logo: Pemerintah Kabupaten / Pemkab */}
        {reserveSideSlots && (
          <div className={`${logoSizeClass} shrink-0 flex items-center justify-center`}>
            {kop.showLeftLogo && (
              <img
                src={kop.leftLogo}
                alt="Logo Pemerintah Kabupaten"
                className="max-w-full max-h-full object-contain"
              />
            )}
          </div>
        )}

        {/* Center Text Stack */}
        <div className="flex-1 min-w-0 text-center leading-tight text-slate-900">
          {kop.line1 && (
            <p
              className={`${
                compact ? 'text-[11px] sm:text-xs' : 'text-xs sm:text-sm'
              } font-semibold uppercase tracking-wide`}
            >
              {kop.line1}
            </p>
          )}
          {kop.line2 && (
            <p
              className={`${
                compact ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'
              } font-bold uppercase tracking-wide mt-0.5`}
            >
              {kop.line2}
            </p>
          )}
          {kop.schoolLine && (
            <p
              className={`${
                compact ? 'text-sm sm:text-base' : 'text-base sm:text-xl'
              } font-extrabold uppercase tracking-tight mt-0.5`}
            >
              {kop.schoolLine}
            </p>
          )}
          {kop.addressLine && (
            <p className="text-[11px] text-slate-700 mt-1">{kop.addressLine}</p>
          )}
          {kop.contactLine && (
            <p className="text-[11px] text-slate-700 mt-0.5">{kop.contactLine}</p>
          )}
          {kop.extraLine && (
            <p className="text-[11px] text-slate-700 mt-0.5">{kop.extraLine}</p>
          )}
        </div>

        {/* Right Logo: Sekolah */}
        {reserveSideSlots && (
          <div className={`${logoSizeClass} shrink-0 flex items-center justify-center`}>
            {kop.showRightLogo && (
              <img
                src={kop.rightLogo}
                alt="Logo Sekolah"
                className="max-w-full max-h-full object-contain"
              />
            )}
          </div>
        )}
      </div>

      {/* Official Letterhead Horizontal Rule */}
      {kop.borderStyle === 'thick_thin' && (
        <div className="space-y-[2px]">
          <div className="h-[3px] bg-slate-900 w-full" />
          <div className="h-[1px] bg-slate-900 w-full" />
        </div>
      )}
      {kop.borderStyle === 'double' && (
        <div className="space-y-[2.5px]">
          <div className="h-[1.5px] bg-slate-900 w-full" />
          <div className="h-[1.5px] bg-slate-900 w-full" />
        </div>
      )}
      {kop.borderStyle === 'single' && <div className="h-[2px] bg-slate-900 w-full" />}

      {documentTitle && (
        <h1 className="text-center text-base sm:text-lg font-bold uppercase tracking-wide text-slate-900 mt-4">
          {documentTitle}
        </h1>
      )}
    </header>
  );
};
