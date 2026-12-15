import { useEffect, useState } from 'react';
import { initial, STATUS_BADGE, STATUS_LABEL } from '../lib/format.js';

// ───────── 아이콘 (선 아이콘, 외부 라이브러리 없이) ─────────
const PATHS = {
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm10 17-4.35-4.35',
  bookmark: 'M6 3h12v18l-6-4-6 4V3Z',
  shield: 'M12 3 4 6v6c0 4.5 3.4 8.3 8 9 4.6-.7 8-4.5 8-9V6l-8-3Zm-3 9 2 2 4-4',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  users: 'M16 20v-1a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v1M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm13 9v-1a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  user: 'M20 21v-1a5 5 0 0 0-5-5H9a5 5 0 0 0-5 5v1M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
  logout: 'M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4M10 17l5-5-5-5M15 12H3',
  lock: 'M6 11h12v10H6zM8 11V7a4 4 0 0 1 8 0v4',
  check: 'M5 12l5 5L20 7',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  back: 'M19 12H5M11 18l-6-6 6-6',
  download: 'M12 3v12M7 10l5 5 5-5M4 21h16',
  upload: 'M12 21V9M7 14l5-5 5 5M4 3h16',
  image: 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9.5a1 1 0 1 0 0-.01',
  edit: 'M4 20h4L19 9l-4-4L4 16v4ZM13 7l4 4',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  key: 'M14 7a4 4 0 1 1-3.4 6.1L4 19.5V21h3v-2h2v-2h2l1.2-1.2A4 4 0 0 1 14 7Z',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  alert: 'M12 3 2 20h20L12 3Zm0 6v5m0 3h.01',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  spark: 'M12 2v6M12 16v6M2 12h6M16 12h6M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4',
  settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3a7.4 7.4 0 0 0-.1-1.2l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2-1.2L14.5 3h-5l-.4 2.6a7.5 7.5 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.5 7.5 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z',
};

export function Icon({ name, size = 18, stroke = 2, fill = 'none', style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={fill} stroke="currentColor" strokeWidth={stroke}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={style}>
      <path d={PATHS[name]} />
    </svg>
  );
}

// 학교 교표: public/school-emblem.png 가 있으면 그 이미지를, 없으면 대체 마크를 보여줌
export function Emblem({ size = 36 }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <span style={{ width: size, height: size, borderRadius: '50%', background: 'var(--green)', color: '#fff',
        display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: size * 0.42, flexShrink: 0 }}>
        송
      </span>
    );
  }
  return <img src="/school-emblem.png" alt="김천고 교표" width={size} height={size}
    style={{ width: size, height: size, objectFit: 'contain', flexShrink: 0 }} onError={() => setFailed(true)} />;
}

export function Avatar({ name, large }) {
  return <span className={`avatar ${large ? 'lg' : ''}`}>{initial(name)}</span>;
}

export function StatusBadge({ status }) {
  return <span className={`badge ${STATUS_BADGE[status]}`}>{STATUS_LABEL[status]}</span>;
}

export function Spinner() {
  return <div className="spinner" role="progressbar" aria-label="불러오는 중" />;
}

export function Loading({ text = '불러오는 중…' }) {
  return (
    <div className="loading-screen">
      <div className="stack" style={{ alignItems: 'center' }}>
        <Spinner />
        <span className="small">{text}</span>
      </div>
    </div>
  );
}

export function Empty({ children }) {
  return <div className="empty">{children}</div>;
}

export function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`field ${className}`}>
      {label && <span>{label}</span>}
      {children}
      {hint && <small className="hint">{hint}</small>}
    </label>
  );
}

export function Switch({ checked, onChange, label, disabled }) {
  return (
    <label className="switch" style={disabled ? { opacity: 0.5 } : undefined}>
      <input type="checkbox" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="track" />
      {label}
    </label>
  );
}

export function Modal({ open, onClose, title, subtitle, icon, children, footer, size = '' }) {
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
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${size}`} role="dialog" aria-modal="true" aria-label={typeof title === 'string' ? title : undefined}>
        <div className="modal-head">
          {icon}
          <div className="grow">
            <h2 style={{ fontSize: 21, fontWeight: 800 }}>{title}</h2>
            {subtitle && <div className="muted small" style={{ marginTop: 4 }}>{subtitle}</div>}
          </div>
          {onClose && (
            <button className="icon-btn" onClick={onClose} aria-label="닫기">
              <Icon name="close" />
            </button>
          )}
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

// 임시 비밀번호 등 한 번만 보여주는 값
export function SecretBox({ label, value }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="row" style={{ background: '#f3f6f3', borderRadius: 10, padding: '10px 12px' }}>
      <span className="muted small">{label}</span>
      <code style={{ fontSize: 17, fontWeight: 700, letterSpacing: '0.04em' }} className="grow">{value}</code>
      <button className="btn sm" onClick={() => navigator.clipboard?.writeText(value).then(() => setCopied(true))}>
        <Icon name={copied ? 'check' : 'copy'} size={15} /> {copied ? '복사됨' : '복사'}
      </button>
    </div>
  );
}
