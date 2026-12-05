import { describe, expect, it } from "vitest";
import { renderTemplate } from "@/server/templates/render";

describe("テンプレート変数の展開", () => {
  it("変数・条件ブロックを展開し、未定義の変数を報告する", () => {
    const r = renderTemplate("{{a}} {{#if b}}B={{b}}{{/if}}{{#if c}}C{{/if}} {{zzz}}", { a: "A", b: "x", c: "" });
    expect(r.text).toBe("A B=x");
    expect(r.unknownVariables).toEqual(["zzz"]);
  });
  it("変数値に含まれるテンプレート構文は再展開しない", () => {
    const r = renderTemplate("{{a}}", { a: "{{b}}", b: "NG" });
    expect(r.text).toBe("{{b}}");
  });
});
