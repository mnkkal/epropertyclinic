import { getServerEnvironment, RemoteTargetBlockedError } from '../env/server';
import { IStorageProvider, StorageFileInput, StorageUploadResult } from './interface';
import { localFileStorage } from './local-provider';

export * from './interface';
export { localFileStorage } from './local-provider';

/**
 * Returns the active storage provider according to the server environment.
 * If in local mode, strictly enforces the local file storage provider.
 */
export function getStorageProvider(): IStorageProvider {
  const env = getServerEnvironment();

  if (env.isLoopbackOnly || env.mediaProvider === 'local') {
    return localFileStorage;
  }

  // If remote is requested, check if allowed
  if (!env.allowRemoteConnections) {
    throw new RemoteTargetBlockedError('remote_storage', 'Remote storage providers are blocked in local-first mode.');
  }

  return localFileStorage;
}

export async function uploadStorageFile(input: StorageFileInput): Promise<StorageUploadResult> {
  const provider = getStorageProvider();
  return provider.uploadFile(input);
}

export async function deleteStorageFile(storageKey: string): Promise<boolean> {
  const provider = getStorageProvider();
  return provider.deleteFile(storageKey);
}
