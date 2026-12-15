import { fail } from './http.js';

// 문자열 정리: 앞뒤 공백 제거 + 길이 제한
export function text(value, { max = 200, required = false, label = '값' } = {}) {
  const v = value == null ? '' : String(value).trim();
  if (required && !v) fail(400, `${label}을(를) 입력해 주세요.`);
  if (v.length > max) fail(400, `${label}은(는) ${max}자 이하로 입력해 주세요.`);
  return v;
}

export function id(value, label = 'ID') {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) fail(400, `${label}가 올바르지 않습니다.`);
  return n;
}

export function optInt(value, { min = 0, max = 100000, label = '숫자' } = {}) {
  if (value === '' || value == null) return null;
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) fail(400, `${label}는 ${min}~${max} 사이 정수여야 합니다.`);
  return n;
}

export function studentNo(value) {
  const v = String(value ?? '').trim();
  if (!/^\d{5}$/.test(v)) fail(400, '학번은 숫자 5자리로 입력해 주세요. (예: 10726)');
  return v;
}

export function optDate(value, label = '날짜') {
  if (!value) return null;
  const v = String(value).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) fail(400, `${label} 형식이 올바르지 않습니다.`);
  return v;
}

export function oneOf(value, list, label = '값') {
  if (!list.includes(value)) fail(400, `${label}이(가) 올바르지 않습니다.`);
  return value;
}

export const bool = (v) => v === true || v === 'true' || v === 1;
