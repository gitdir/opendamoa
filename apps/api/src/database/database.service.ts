import { Injectable, Logger, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Kysely, MysqlDialect, sql } from 'kysely';
import { createPool } from 'mysql2';

@Injectable()
export class DatabaseService implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger(DatabaseService.name);
  readonly db: Kysely<Record<string, never>>;

  constructor(private readonly config: ConfigService) {
    const pool = createPool({
      host: this.config.getOrThrow<string>('DB_HOST'),
      port: Number(this.config.getOrThrow<string>('DB_PORT')),
      user: this.config.getOrThrow<string>('DB_USER'),
      password: this.config.getOrThrow<string>('DB_PASSWORD'),
      database: this.config.getOrThrow<string>('DB_NAME'),
      waitForConnections: true,
      connectionLimit: 10,
      // 운영 DB의 20초 유휴 연결 제한보다 먼저 정리해 종료된 연결의 재사용 가능성을 줄인다.
      idleTimeout: 10000,
      maxIdle: 5,
    });
    this.db = new Kysely({ dialect: new MysqlDialect({ pool }) });
  }

  // 시작 전에 연결을 확인해 설정 오류를 즉시 알리되 드라이버 오류와 접속 정보는 노출하지 않는다.
  async onModuleInit(): Promise<void> {
    try { await this.ping(); }
    catch { this.logger.error('데이터베이스 연결에 실패했습니다. 로컬 DB 설정과 서버 상태를 확인하세요.'); throw new Error('Database connection failed'); }
  }

  async ping(): Promise<void> { await sql`SELECT 1`.execute(this.db); }

  async onApplicationShutdown(): Promise<void> { await this.db.destroy(); }
}
