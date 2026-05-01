const OSS = require('ali-oss');

function getOssClient() {
  const region = process.env.OSS_REGION;
  const bucket = process.env.OSS_BUCKET;
  const accessKeyId = process.env.OSS_ACCESS_KEY_ID;
  const accessKeySecret = process.env.OSS_ACCESS_KEY_SECRET;
  if (!region || !bucket || !accessKeyId || !accessKeySecret) {
    return null;
  }

  const options = {
    region,
    accessKeyId,
    accessKeySecret,
    bucket
  };

  if (process.env.OSS_ENDPOINT) {
    options.endpoint = process.env.OSS_ENDPOINT;
  }

  return new OSS(options);
}

function presignPut(client, storageKey, contentType, expiresSeconds = 3600) {
  const ct = contentType || 'application/octet-stream';
  const url = client.signatureUrl(storageKey, {
    method: 'PUT',
    expires: expiresSeconds,
    'Content-Type': ct
  });

  return {
    url,
    headers: {
      'Content-Type': ct
    },
    expiresInSeconds: expiresSeconds
  };
}

module.exports = {
  getOssClient,
  presignPut
};
