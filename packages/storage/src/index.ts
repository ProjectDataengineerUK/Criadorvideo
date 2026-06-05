import { Storage } from "@google-cloud/storage";

export interface ObjectStore {
  put(key: string, data: Uint8Array, contentType?: string): Promise<string>;
  get(key: string): Promise<Uint8Array>;
  signedUrl(key: string, expiresInSeconds: number): Promise<string>;
  uri(key: string): string;
}

export function gcsKey(jobId: string, ...parts: string[]): string {
  return [`jobs/${jobId}`, ...parts].join("/");
}

export function createGcsStore(bucket: string): ObjectStore {
  const storage = new Storage();
  const bkt = storage.bucket(bucket);

  return {
    uri: (key) => `gs://${bucket}/${key}`,

    async put(key, data, contentType = "application/octet-stream") {
      const file = bkt.file(key);
      await file.save(Buffer.from(data), { contentType, resumable: false });
      return `gs://${bucket}/${key}`;
    },

    async get(key) {
      const [contents] = await bkt.file(key).download();
      return new Uint8Array(contents);
    },

    async signedUrl(key, expiresInSeconds) {
      const [url] = await bkt.file(key).getSignedUrl({
        action: "read",
        expires: Date.now() + expiresInSeconds * 1000,
      });
      return url;
    },
  };
}

export function getGcsStore(): ObjectStore {
  const bucket = process.env.GCS_BUCKET;
  if (!bucket) throw new Error("GCS_BUCKET is required");
  return createGcsStore(bucket);
}
