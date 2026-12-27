// Gives out short-lived links to photos and voice messages. It decides nothing itself: each request goes to the database
// with the person's own pass, and the database says which files they may add or open (db/migrations/0012_chat_files.sql).
import { createHash, createHmac } from "node:crypto";

const origins = (process.env.ALLOWED_ORIGINS || "https://vengngy-s.github.io").split(",");
const bucket = "chat";
const uuid = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
const encode = (text) => encodeURIComponent(text).replace(/[!'()*]/g, (c) => "%" + c.charCodeAt(0).toString(16).toUpperCase());
const hmac = (key, text) => createHmac("sha256", key).update(text).digest();

/** Amazon's signature, version 4, which Neon's storage understands. */
function signer({ id, secret, region }, now) {
  const time = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const scope = [time.slice(0, 8), region, "s3", "aws4_request"];
  const key = scope.reduce(hmac, "AWS4" + secret);
  return { time, scope: scope.join("/"), credential: id + "/" + scope.join("/"), sign: (text) => hmac(key, text).toString("hex") };
}

/** A link that does one thing with one file, for `seconds`. */
export function signedLink(keys, method, address, seconds, now = new Date()) {
  const { time, scope, credential, sign } = signer(keys, now);
  const { host, pathname, origin } = new URL(address);
  const query = Object.entries({ "X-Amz-Algorithm": "AWS4-HMAC-SHA256", "X-Amz-Credential": credential, "X-Amz-Date": time, "X-Amz-Expires": seconds, "X-Amz-SignedHeaders": "host" }).map(([name, value]) => name + "=" + encode(value)).join("&");
  const request = [method, pathname, query, "host:" + host, "", "host", "UNSIGNED-PAYLOAD"].join("\n");
  const signature = sign(["AWS4-HMAC-SHA256", time, scope, createHash("sha256").update(request).digest("hex")].join("\n"));
  return origin + pathname + "?" + query + "&X-Amz-Signature=" + signature;
}

/** A form that accepts one file, of exactly this type and at most this size. */
export function uploadForm(keys, endpoint, key, type, size, now = new Date()) {
  const { time, credential, sign } = signer(keys, now);
  const fields = { key, "Content-Type": type, "x-amz-algorithm": "AWS4-HMAC-SHA256", "x-amz-credential": credential, "x-amz-date": time };
  const conditions = [{ bucket }, ["content-length-range", 1, size], ...Object.entries(fields).map(([name, value]) => ({ [name]: value }))];
  const policy = Buffer.from(JSON.stringify({ expiration: new Date(now.getTime() + 300_000).toISOString(), conditions })).toString("base64");
  return { url: endpoint + "/" + bucket, fields: { ...fields, policy, "x-amz-signature": sign(policy) } };
}

const files = {
  async fetch(request) {
    const origin = request.headers.get("origin");
    if (!origins.includes(origin)) return new Response("Forbidden", { status: 403 });
    const headers = { "access-control-allow-origin": origin, "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "POST", "access-control-max-age": "86400", "cache-control": "no-store", vary: "origin" };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const reply = (status, body) => Response.json(body, { status, headers });
    const authorization = request.headers.get("authorization") || "";
    if (!/^Bearer [\w.-]{20,4000}$/.test(authorization)) return reply(401, { code: "UNAUTHORIZED" });
    const text = await request.text();
    if (text.length > 5000) return reply(413, { code: "TOO_LARGE" });

    const endpoint = process.env.AWS_ENDPOINT_URL_S3;
    const keys = { id: process.env.AWS_ACCESS_KEY_ID, secret: process.env.AWS_SECRET_ACCESS_KEY, region: process.env.AWS_REGION };
    const link = (method, key) => signedLink(keys, method, endpoint + "/" + bucket + "/" + key, 600);
    const ask = async (name, body) => {
      const answer = await fetch(process.env.DATA_API_URL + "/rpc/" + name, { method: "POST", headers: { authorization, "content-type": "application/json" }, body: JSON.stringify(body) });
      const data = await answer.json().catch(() => null);
      if (!answer.ok) throw { status: answer.status, data };
      return data;
    };
    try {
      const body = JSON.parse(text);
      switch (request.method + " " + new URL(request.url).pathname) {
        case "POST /upload": {
          const { trip, file, fields } = body;
          if (!uuid.test(file)) return reply(400, { code: "BAD_REQUEST" });
          await ask("new_file", { trip, file, fields });
          return reply(200, { full: uploadForm(keys, endpoint, file, fields.type, fields.size), ...(fields.small_size && { small: uploadForm(keys, endpoint, file + "-small", fields.type, fields.small_size) }) });
        }
        case "POST /open": {
          const { files, small } = body;
          const open = await ask("open_files", { files, small: Boolean(small) });
          return reply(200, Object.fromEntries(open.map((id) => [id, link("GET", small ? id + "-small" : id)])));
        }
        case "POST /clean": {
          const gone = [];
          for (const id of await ask("unused_files", {})) {
            const results = await Promise.all([id, id + "-small"].map((key) => fetch(link("DELETE", key), { method: "DELETE" })));
            if (results.every(({ ok, status }) => ok || status === 404)) gone.push(id);
          }
          if (gone.length) await ask("forget_files", { files: gone });
          return reply(200, { removed: gone.length });
        }
        default: return reply(404, { code: "NOT_FOUND" });
      }
    } catch (error) {
      if (error?.status) return reply(error.status, error.data ?? { code: "UNAVAILABLE" });
      if (error instanceof SyntaxError) return reply(400, { code: "BAD_REQUEST" });
      console.error(error);
      return reply(502, { code: "UNAVAILABLE" });
    }
  },
};

export default files;
