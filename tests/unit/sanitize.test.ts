import { describe, expect, it } from "vitest";
import { REDACTED, redactString, sanitize } from "@/server/logging/sanitize";

describe("ログの秘匿化", () => {
  it("パスワード・APIキー・トークン等のキーを入れ子・配列内でも伏せる", () => {
    const out = sanitize({
      email: "a@example.com",
      password: "p@ss",
      nested: { apiKey: "k", list: [{ token: "t" }, { authorization: "Bearer x" }], clientSecret: "s" },
    });
    expect(out.email).toBe("a@example.com");
    expect(out.password).toBe(REDACTED);
    expect(out.nested.apiKey).toBe(REDACTED);
    expect(out.nested.list[0].token).toBe(REDACTED);
    expect(out.nested.list[1].authorization).toBe(REDACTED);
    expect(out.nested.clientSecret).toBe(REDACTED);
  });
  it("文字列中の API キー・パスワード・Bearer トークンを伏せる", () => {
    const s = redactString("key=sk-ant-api03-abcdefghijklmnop password=hunter2 Authorization: Bearer abc.def.ghi");
    expect(s).not.toContain("sk-ant-api03-abcdefghijklmnop");
    expect(s).not.toContain("hunter2");
    expect(s).not.toContain("abc.def.ghi");
  });
});
