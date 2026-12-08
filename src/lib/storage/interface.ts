export interface StorageFileInput {
  fileBuffer: Buffer;
  originalFilename: string;
  mimeType: string;
  folder?: string;
  isPrivate?: boolean;
}

export interface StorageUploadResult {
  url: string;
  provider: 'local' | 'cloudinary' | 'supabase_storage' | 's3';
  storageKey: string;
  byteSize: number;
  checksumSha256: string;
}

export interface IStorageProvider {
  uploadFile(input: StorageFileInput): Promise<StorageUploadResult>;
  deleteFile(storageKey: string): Promise<boolean>;
  getPublicUrl(storageKey: string): string;
  checkHealth(): Promise<boolean>;
}
