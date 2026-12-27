import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import files, { signedLink, uploadForm } from "../functions/files/index.mjs";

const id = "00000000-0000-4000-8000-000000000001";
const pass = `Bearer ${"a".repeat(40)}`;
const post = (path: string, body: unknown, { origin = "https://vengngy-s.github.io", authorization = pass } = {}) =>
  files.fetch(new Request(`https://files.test${path}`, { method: "POST", headers: { origin, authorization }, body: JSON.stringify(body) }));

it("signs links as in Amazon's published example", () => {
  const keys = { id: "AKIAIOSFODNN7EXAMPLE", secret: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", region: "us-east-1" };
  expect(signedLink(keys, "GET", "https://examplebucket.s3.amazonaws.com/test.txt", 86400, new Date("2013-05-24T00:00:00Z"))).toMatch(/&X-Amz-Signature=aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404$/);
});

it("lets an upload form take one file, of one type and size", () => {
  const { url, fields } = uploadForm({ id: "k", secret: "s", region: "r" }, "https://storage.test", id, "image/jpeg", 1234, new Date("2027-01-01T00:00:00Z"));
  const policy = JSON.parse(Buffer.from(fields.policy, "base64").toString());
  expect(url).toBe("https://storage.test/chat");
  expect(policy.expiration).toBe("2027-01-01T00:05:00.000Z");
  expect(policy.conditions).toEqual(expect.arrayContaining([["content-length-range", 1, 1234], { key: id }, { "Content-Type": "image/jpeg" }, { bucket: "chat" }]));
});

describe("requests", () => {
  const network = vi.fn<typeof fetch>();
  const asked = () => network.mock.calls.map(([url, options]) => [String(url).split("?")[0], options?.method]);
  beforeEach(() => {
    vi.stubGlobal("fetch", network);
    vi.stubEnv("AWS_ENDPOINT_URL_S3", "https://storage.test"); vi.stubEnv("AWS_ACCESS_KEY_ID", "k"); vi.stubEnv("AWS_SECRET_ACCESS_KEY", "very-secret"); vi.stubEnv("AWS_REGION", "r"); vi.stubEnv("DATA_API_URL", "https://data.test");
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); network.mockReset(); });

  it("answers only Tosder, and only with a pass", async () => {
    expect((await post("/open", {}, { origin: "https://evil.test" })).status).toBe(403);
    expect((await post("/open", {}, { authorization: "" })).status).toBe(401);
    expect((await post("/else", {})).status).toBe(404);
    expect((await post("/upload", { file: "../other" })).status).toBe(400);
    expect(network).not.toHaveBeenCalled();
  });
  it("gives links only to the files the database allows", async () => {
    network.mockResolvedValue(Response.json([id]));
    const links = await (await post("/open", { files: [id, id.replace("1", "2")], small: true })).json();
    expect(Object.keys(links)).toEqual([id]);
    expect(links[id]).toContain(`https://storage.test/chat/${id}-small?`);
    expect(links[id]).not.toContain("very-secret");
    expect(network.mock.calls[0][1]?.headers).toMatchObject({ authorization: pass });
  });
  it("passes on a refusal, without an upload form", async () => {
    network.mockResolvedValue(Response.json({ code: "TS400", message: "No room." }, { status: 400 }));
    const answer = await post("/upload", { trip: id, file: id, fields: { type: "image/jpeg", size: 1 } });
    expect([answer.status, await answer.json()]).toEqual([400, { code: "TS400", message: "No room." }]);
  });
  it("forgets a file only once storage has removed it", async () => {
    const other = id.replace(/1$/, "2");
    network.mockImplementation(async (url) => (String(url).endsWith("unused_files") ? Response.json([id, other]) : String(url).includes(other) ? new Response(null, { status: 500 }) : new Response(null, { status: 204 })));
    expect(await (await post("/clean", {})).json()).toEqual({ removed: 1 });
    expect(asked().at(-1)).toEqual(["https://data.test/rpc/forget_files", "POST"]);
    expect(network.mock.calls.at(-1)![1]?.body).toBe(JSON.stringify({ files: [id] }));
  });
});
