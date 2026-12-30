import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const s3Client = new S3Client({
  region: import.meta.env.VITE_AWS_REGION || "eu-north-1",
  credentials: {
    accessKeyId: import.meta.env.VITE_AWS_ACCESS_KEY_ID,
    secretAccessKey: import.meta.env.VITE_AWS_SECRET_ACCESS_KEY,
  },
});

export const uploadFileToS3WithProgress = async (file, bucketName, folder = "media", onProgress, abortSignal) => {
  if (!file) return "";

  const cleanFileName = file.name ? file.name.replace(/\s+/g, '_') : 'file';
  const fileName = `${folder}/${Date.now()}_${cleanFileName}`;

  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: fileName,
    ContentType: file.type || "application/octet-stream",
  });

  try {
    // 1. Generate a pre-signed PUT URL valid for 15 minutes
    const signedUrl = await getSignedUrl(s3Client, command, { expiresIn: 900 });

    // 2. Upload using XMLHttpRequest to track live byte progress, speed, and ETA
    return await new Promise((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", signedUrl, true);
      xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");

      // Handle cancellation via AbortSignal
      if (abortSignal) {
        if (abortSignal.aborted) {
          xhr.abort();
          return reject(new Error("Cancelled"));
        }
        abortSignal.addEventListener("abort", () => {
          xhr.abort();
          reject(new Error("Cancelled"));
        });
      }

      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable && onProgress) {
          onProgress(event.loaded, event.total);
        }
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          // Return the clean public URL of the uploaded file
          const publicUrl = `https://${bucketName}.s3.amazonaws.com/${fileName}`;
          resolve(publicUrl);
        } else {
          reject(new Error(`S3 Upload failed with status ${xhr.status}`));
        }
      };

      xhr.onerror = () => reject(new Error("Network error occurred during S3 upload."));
      xhr.onabort = () => reject(new Error("Cancelled"));

      xhr.send(file);
    });
  } catch (error) {
    if (error.message === "Cancelled" || abortSignal?.aborted) {
      console.warn("AWS S3 Upload was cancelled by user.");
      throw new Error("Cancelled");
    }
    console.error("AWS S3 Upload Error:", error);
    throw error;
  }
};