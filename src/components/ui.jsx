import { useEffect, useState } from 'react';
import { STATUS_LABEL } from '../lib/format.js';
import { logoUrl, posterUrl } from '../api.js';
import emblemSvg from '../assets/emblem.svg?raw';

// 동아리 썸네일: 로고 → 홍보물 → 이름 첫 글자 순서
export function Thumb({ club, className = '' }) {
  const logo = logoUrl(club);
  const src = logo || posterUrl(club);
  return (
    <span className={`thumb${logo ? ' logo' : ''} ${className}`} aria-hidden="true">
      {src ? <img src={src} alt="" loading="lazy" /> : (club.name || '?').trim()[0].toUpperCase()}
    </span>
  );
}

// ───────── 선 아이콘 (필요한 것만) ─────────
const PATHS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm10 17-4.35-4.35',
  bookmark: 'M6 3h12v18l-6-4-6 4V3Z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  back: 'M15 18l-6-6 6-6',
  download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  upload: 'M12 21V9M7 14l5-5 5 5M4 3h16',
  edit: 'M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  key: 'M14 7a4 4 0 1 1-3.4 6.1L4 19.5V21h3v-2h2v-2h2l1.2-1.2A4 4 0 0 1 14 7Z',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  check: 'M5 12l5 5L20 7',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4',
  print: 'M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z',
  mail: 'M3 6h18v12H3zM3 7l9 7 9-7',
  pin: 'M9 3h6l-1 6 4 4H6l4-4-1-6ZM12 13v8',
  chevron: 'M9 6l6 6-6 6',
};

export function Icon({ name, size = 18, stroke = 1.8, fill = 'none' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth={stroke}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

// 김천고 교표 (SVG). 색은 글자색(color)을 따라감
export function Emblem({ size, className = '', style }) {
  return (
    <span className={`emblem ${className}`} style={{ ...(size ? { width: size } : null), ...style }} aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: emblemSvg }} />
  );
}

export function StatusTag({ status }) {
  return <span className={`tag status-${status}`}>{STATUS_LABEL[status]}</span>;
}

export function Loading({ text = '불러오는 중입니다' }) {
  return (
    <div className="loading" role="status">
      <div><Emblem />{text}</div>
    </div>
  );
}

export function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`field ${className}`}>
      {label && <span>{label}</span>}
      {children}
      {hint && <small>{hint}</small>}
    </label>
  );
}

export function Toggle({ checked, onChange, label, disabled }) {
  return (
    <label className="toggle" style={disabled ? { opacity: 0.5 } : undefined}>
      <input type="checkbox" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="knob" />
      {label}
    </label>
  );
}

export function Dialog({ open = true, onClose, title, subtitle, children, footer, size = '' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`dialog ${size}`} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
        <div className="dialog-head">
          <div className="grow">
            <h2>{title}</h2>
            {subtitle && <p className="muted small" style={{ marginTop: 6 }}>{subtitle}</p>}
          </div>
          {onClose && (
            <button className="icon-btn" onClick={onClose} aria-label="닫기"><Icon name="close" /></button>
          )}
        </div>
        <div className="dialog-body">{children}</div>
        {footer && <div className="dialog-foot">{footer}</div>}
      </div>
    </div>
  );
}

// 한 번만 보여주는 값 (임시 비밀번호 등)
export function Secret({ label, value }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="secret">
      <span className="small muted">{label}</span>
      <code>{value}</code>
      <button className="btn sm" onClick={() => navigator.clipboard?.writeText(value).then(() => setCopied(true))}>
        {copied ? '복사됨' : '복사'}
      </button>
    </div>
  );
}

export function IssuedDialog({ issued, onClose }) {
  if (!issued) return null;
  return (
    <Dialog size="narrow" title="발급된 계정" subtitle="창을 닫으면 비밀번호를 다시 볼 수 없습니다. 본인에게 직접 전달하세요." onClose={onClose}
      footer={<button className="btn primary" onClick={onClose}>확인</button>}>
      <div className="stack">
        <Secret label="아이디" value={issued.username} />
        <Secret label="임시 비밀번호" value={issued.password} />
        <p className="small muted">처음 로그인할 때 비밀번호를 변경하도록 안내됩니다.</p>
      </div>
    </Dialog>
  );
}
