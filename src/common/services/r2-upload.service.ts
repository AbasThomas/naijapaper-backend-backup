import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class R2UploadService {
  private readonly logger = new Logger(R2UploadService.name);
  private s3: S3Client;
  private bucket: string;
  private publicUrl: string;

  constructor(private config: ConfigService) {
    const accountId = config.get('R2_ACCOUNT_ID');
    this.bucket = config.get('R2_BUCKET_NAME', 'naijapaper');
    this.publicUrl = config.get('R2_PUBLIC_URL', '');

    if (accountId) {
      this.s3 = new S3Client({
        region: 'auto',
        endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
        credentials: {
          accessKeyId: config.get('R2_ACCESS_KEY_ID', ''),
          secretAccessKey: config.get('R2_SECRET_ACCESS_KEY', ''),
        },
      });
    }
  }

  async uploadBuffer(
    buffer: Buffer,
    mimeType: string,
    folder = 'uploads',
  ): Promise<string> {
    if (!this.s3) {
      this.logger.warn('R2 not configured — returning placeholder URL');
      return `${this.publicUrl}/placeholder.jpg`;
    }

    const ext = mimeType.split('/')[1] || 'jpg';
    const key = `${folder}/${uuidv4()}.${ext}`;

    await this.s3.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
      }),
    );

    return `${this.publicUrl}/${key}`;
  }

  async getPresignedUploadUrl(
    folder = 'avatars',
    mimeType = 'image/jpeg',
  ): Promise<{ uploadUrl: string; publicUrl: string }> {
    if (!this.s3) {
      return { uploadUrl: '', publicUrl: `${this.publicUrl}/placeholder.jpg` };
    }

    const ext = mimeType.split('/')[1] || 'jpg';
    const key = `${folder}/${uuidv4()}.${ext}`;

    const uploadUrl = await getSignedUrl(
      this.s3,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: mimeType,
      }),
      { expiresIn: 300 }, // 5 minutes
    );

    return { uploadUrl, publicUrl: `${this.publicUrl}/${key}` };
  }
}
