import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { IStorageProvider, StorageFileInput, StorageUploadResult } from './interface';

export class LocalStorageProvider implements IStorageProvider {
  private publicDir: string;
  private privateDir: string;

  constructor() {
    this.publicDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), 'public', 'uploads');
    this.privateDir = path.resolve(/*turbopackIgnore: true*/ process.cwd(), '.vassgo-data', 'private_documents');
  }

  private ensureDirs(isPrivate: boolean): string {
    const targetDir = isPrivate ? this.privateDir : this.publicDir;
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    return targetDir;
  }

  public async uploadFile(input: StorageFileInput): Promise<StorageUploadResult> {
    if (process.env.VERCEL === '1') {
      throw new Error('Local filesystem storage cannot be used on Vercel serverless functions.');
    }

    const ext = path.extname(input.originalFilename) || '.jpg';
    const cleanBase = path
      .basename(input.originalFilename, ext)
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .substring(0, 30);
    const uniqueName = `vsg_${Date.now()}_${Math.random().toString(36).substring(2, 6)}_${cleanBase}${ext}`;

    const targetDir = this.ensureDirs(Boolean(input.isPrivate));
    const filePath = path.join(targetDir, uniqueName);

    fs.writeFileSync(filePath, input.fileBuffer);

    const checksumSha256 = crypto.createHash('sha256').update(input.fileBuffer).digest('hex');
    const storageKey = input.isPrivate ? `/private_documents/${uniqueName}` : `/uploads/${uniqueName}`;
    const url = input.isPrivate ? `/api/documents/${uniqueName}` : `/uploads/${uniqueName}`;

    return {
      url,
      provider: 'local',
      storageKey,
      byteSize: input.fileBuffer.length,
      checksumSha256,
    };
  }

  public async deleteFile(storageKey: string): Promise<boolean> {
    const fileName = path.basename(storageKey);
    const isPrivate = storageKey.includes('private');
    const targetDir = isPrivate ? this.privateDir : this.publicDir;
    const filePath = path.join(targetDir, fileName);

    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
      return true;
    }
    return false;
  }

  public getPublicUrl(storageKey: string): string {
    if (storageKey.startsWith('http://') || storageKey.startsWith('https://')) {
      return storageKey;
    }
    return storageKey;
  }

  public async checkHealth(): Promise<boolean> {
    return fs.existsSync(this.publicDir) && fs.existsSync(this.privateDir);
  }
}

export const localFileStorage = new LocalStorageProvider();
