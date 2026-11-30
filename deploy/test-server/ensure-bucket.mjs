// TEST SERVER ONLY (deploy/test-server): create the media bucket on the server's own MinIO and allow anonymous READ of objects only
// (GetObject; no listing, no write or delete), the same policy CI uses. Reads the stack's own S3_* settings. Idempotent.
// Runs inside the jobs image (mounted next to its node_modules), never against an outside service.
import { CreateBucketCommand, HeadBucketCommand, PutBucketPolicyCommand, S3Client } from "@aws-sdk/client-s3";

const { S3_ENDPOINT: endpoint, S3_BUCKET: bucket, S3_ACCESS_KEY_ID: accessKeyId, S3_SECRET_ACCESS_KEY: secretAccessKey, S3_REGION: region = "us-east-1" } = process.env;
if (!endpoint || !bucket || !accessKeyId || !secretAccessKey) throw new Error("S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY are required");
if (new URL(endpoint).hostname !== "minio") throw new Error(`refusing to touch a bucket outside this stack's MinIO (endpoint host: ${new URL(endpoint).hostname})`);

const client = new S3Client({ endpoint, region, forcePathStyle: true, credentials: { accessKeyId, secretAccessKey } });
try {
  await client.send(new HeadBucketCommand({ Bucket: bucket }));
} catch {
  await client.send(new CreateBucketCommand({ Bucket: bucket }));
}
await client.send(
  new PutBucketPolicyCommand({
    Bucket: bucket,
    Policy: JSON.stringify({
      Version: "2012-10-17",
      Statement: [{ Sid: "PublicReadObjects", Effect: "Allow", Principal: "*", Action: ["s3:GetObject"], Resource: [`arn:aws:s3:::${bucket}/*`] }],
    }),
  }),
);
console.log(JSON.stringify({ level: "info", event: "bucket.ready", bucket }));
