import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
} from 'fs';
import { dirname, join } from 'path';
import { pipeline } from 'stream/promises';
import { Readable } from 'stream';
import { randomUUID } from 'crypto';

export type StoredObjectRef = {
  storageKey: string;
  storageUrl: string;
  uploadUrl: string;
};

/**
 * Abstraction over local disk (dev) and S3-compatible storage (prod).
 * Binaries never live in Postgres — only keys/URLs.
 */
@Injectable()
export class FileStorageService {
  private readonly s3: S3Client | null;
  private readonly bucket: string;
  private readonly publicUrl: string;
  private readonly localRoot: string;
  private readonly apiUrl: string;

  constructor(private readonly config: ConfigService) {
    this.bucket = this.config.get<string>('S3_BUCKET') ?? 'agencyflow-media';
    this.apiUrl = this.config.get<string>('API_URL') ?? 'http://localhost:4000';
    this.publicUrl =
      this.config.get<string>('S3_PUBLIC_URL') ?? `${this.apiUrl}/media/file`;
    this.localRoot = join(process.cwd(), 'storage');
    if (!existsSync(this.localRoot)) {
      mkdirSync(this.localRoot, { recursive: true });
    }
    const endpoint = this.config.get<string>('S3_ENDPOINT');
    const accessKey = this.config.get<string>('S3_ACCESS_KEY_ID');
    const secret = this.config.get<string>('S3_SECRET_ACCESS_KEY');
    if (endpoint && accessKey && secret) {
      this.s3 = new S3Client({
        region: this.config.get<string>('S3_REGION') ?? 'auto',
        endpoint,
        credentials: { accessKeyId: accessKey, secretAccessKey: secret },
        forcePathStyle: true,
      });
    } else {
      this.s3 = null;
    }
  }

  get backend(): 's3' | 'local' {
    return this.s3 ? 's3' : 'local';
  }

  buildKey(
    agencyId: string,
    workspaceId: string,
    filename: string,
  ): string {
    const safe = filename.replace(/[^a-zA-Z0-9._-]/g, '_');
    return `${agencyId}/${workspaceId}/${randomUUID()}-${safe}`;
  }

  async createUploadTarget(key: string, contentType: string): Promise<StoredObjectRef> {
    if (this.s3) {
      const command = new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: contentType,
      });
      const uploadUrl = await getSignedUrl(this.s3, command, {
        expiresIn: 3600,
      });
      return {
        storageKey: key,
        storageUrl: `${this.publicUrl}/${key}`,
        uploadUrl,
      };
    }
    return {
      storageKey: key,
      storageUrl: `${this.apiUrl}/media/file?key=${encodeURIComponent(key)}`,
      uploadUrl: `${this.apiUrl}/media/local-upload?key=${encodeURIComponent(key)}`,
    };
  }

  async writeLocalStream(key: string, stream: Readable) {
    const full = join(this.localRoot, key);
    mkdirSync(dirname(full), { recursive: true });
    await pipeline(stream, createWriteStream(full));
  }

  readLocal(key: string): Buffer {
    const full = join(this.localRoot, key);
    if (!existsSync(full)) {
      throw new Error('File not found');
    }
    return readFileSync(full);
  }

  localPath(key: string): string {
    return join(this.localRoot, key);
  }

  existsLocal(key: string): boolean {
    return existsSync(join(this.localRoot, key));
  }
}
