import { expect, test } from "bun:test";
import { Type } from "typebox";
import { manifest } from "../src/manifest.js";

test("settings are a typebox 1.x object schema", () => {
  expect(Type.IsObject(manifest.settings)).toBe(true);
});

test("every tool input is a typebox 1.x schema", () => {
  const tools = manifest.tools;
  if (!tools) throw new Error("manifest declares no tools");
  const names = Object.keys(tools);
  expect(names.length).toBeGreaterThan(0);
  for (const name of names) {
    const tool = tools[name];
    if (!tool) throw new Error(`tool ${name} is missing`);
    expect({
      name,
      typebox: Type.IsObject(tool.input) || Type.IsUnion(tool.input),
    }).toEqual({ name, typebox: true });
  }
});
