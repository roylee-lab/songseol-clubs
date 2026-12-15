import postgres from 'postgres';
import { SCHEMA_SQL } from './schema.js';
import { fail } from './http.js';

let sqlInstance = null;
let schemaReady = null;

export function getSql() {
  if (sqlInstance) return sqlInstance;
  const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!url) fail(500, '데이터베이스가 연결되지 않았습니다. (DATABASE_URL 환경변수 없음)');
  sqlInstance = postgres(url, {
    max: 1, // 서버리스 함수 하나당 연결 1개면 충분
    idle_timeout: 20,
    connect_timeout: 15,
    prepare: false, // Neon 등 커넥션 풀러(pgbouncer)와 호환
    onnotice: () => {},
    types: {
      // date 컬럼은 'YYYY-MM-DD' 문자열 그대로 받기 (시간대 문제 방지)
      date: { to: 1082, from: [1082], serialize: (x) => x, parse: (x) => x },
    },
  });
  return sqlInstance;
}

// 테이블이 없으면 만들고, 새 컬럼이 생기면 추가한다. 서버가 켜질 때 한 번만 실행.
export function ensureSchema(sql) {
  if (!schemaReady) {
    schemaReady = sql.unsafe(SCHEMA_SQL).catch((e) => {
      schemaReady = null;
      throw e;
    });
  }
  return schemaReady;
}
