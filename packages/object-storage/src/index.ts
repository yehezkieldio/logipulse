import {
  CreateBucketCommand,
  HeadBucketCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client
} from "@aws-sdk/client-s3";
import { loadConfig, type LogipulseConfig } from "@logipulse/config";

export function createObjectStorageClient(config: LogipulseConfig = loadConfig()) {
  return new S3Client({
    region: "us-east-1",
    endpoint: config.MINIO_HOST_ENDPOINT,
    forcePathStyle: true,
    credentials: {
      accessKeyId: config.MINIO_ACCESS_KEY,
      secretAccessKey: config.MINIO_SECRET_KEY
    }
  });
}

export async function ensureBucket(bucket = loadConfig().MINIO_BUCKET, client = createObjectStorageClient()) {
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch {
    await client.send(new CreateBucketCommand({ Bucket: bucket }));
  }
}

export async function listParquetObjects(bucket = loadConfig().MINIO_BUCKET, client = createObjectStorageClient()) {
  const result = await client.send(new ListObjectsV2Command({ Bucket: bucket }));
  return (result.Contents ?? []).filter((object) => object.Key?.endsWith(".parquet"));
}

export async function uploadParquetObject(key: string, body: Uint8Array, bucket = loadConfig().MINIO_BUCKET, client = createObjectStorageClient()) {
  await ensureBucket(bucket, client);
  await client.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: "application/octet-stream" }));
}
