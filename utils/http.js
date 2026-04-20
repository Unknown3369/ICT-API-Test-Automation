const http = require("http");
const https = require("https");
const { URL } = require("url");

/**
 * Make an HTTP request
 * @param {object} options
 * @param {string} options.method
 * @param {string} options.url
 * @param {object} [options.headers]
 * @param {object|string|Buffer} [options.body]
 * @returns {Promise<{status: number, headers: object, data: any}>}
 */
function request({ method, url, headers = {}, body }) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const lib = parsed.protocol === "https:" ? https : http;
    const bodyData =
      body instanceof Buffer
        ? body
        : body
        ? Buffer.from(typeof body === "string" ? body : JSON.stringify(body))
        : null;

    const req = lib.request(
      {
        hostname: parsed.hostname,
        port: parsed.port || (parsed.protocol === "https:" ? 443 : 80),
        path: parsed.pathname + parsed.search,
        method: method.toUpperCase(),
        headers: {
          ...headers,
          ...(bodyData ? { "Content-Length": bodyData.length } : {}),
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => {
          const raw = Buffer.concat(chunks).toString();
          let data;
          try {
            data = JSON.parse(raw);
          } catch {
            data = raw;
          }
          resolve({ status: res.statusCode, headers: res.headers, data });
        });
      }
    );

    req.on("error", reject);
    if (bodyData) req.write(bodyData);
    req.end();
  });
}

/**
 * Build a multipart/form-data body manually
 * @param {object} fields - plain string fields
 * @param {Array<{name: string, filename: string, contentType: string, data: Buffer}>} files
 * @returns {{body: Buffer, boundary: string}}
 */
function buildMultipart(fields = {}, files = []) {
  const boundary = "----FormBoundary" + Math.random().toString(36).slice(2);
  const parts = [];

  for (const [key, value] of Object.entries(fields)) {
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="${key}"\r\n\r\n${value}\r\n`
      )
    );
  }

  for (const file of files) {
    parts.push(
      Buffer.concat([
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${file.name}"; filename="${file.filename}"\r\nContent-Type: ${file.contentType}\r\n\r\n`
        ),
        file.data,
        Buffer.from("\r\n"),
      ])
    );
  }

  parts.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(parts), boundary };
}

module.exports = { request, buildMultipart };
