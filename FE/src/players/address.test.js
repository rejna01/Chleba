import assert from "node:assert/strict";
import { test } from "node:test";
import { addressFrom, homeLink, openLink, playerLink, rememberPlayer, rememberedPlayer, suggestAddress } from "./address.js";

test("an address from a name", () => {
  const of = { "Beth Groß": "BethGross", "Žluťoučký Kůň": "ZlutouckyKun", "Kaz \"Tesák\" Volkan": "KazTesakVolkan", "Yllieth Va'athan": "YlliethVaathan", "a_b-c": "a_b-c", "🐉": "", "": "", "Łukasz Ørn": "LukaszOrn" };
  assert.deepEqual(Object.fromEntries(Object.keys(of).map((n) => [n, suggestAddress(n)])), of);
  assert.equal(suggestAddress("x".repeat(90)).length, 40);
});

test("an address as it is pasted", () => {
  assert.deepEqual(["Obr", " Obr ", "https://x.cz/Obr?sheet=new&page=a", "x.cz/Obr/", "/jm%C3%A9no#a", "100%", ""].map(addressFrom), ["Obr", "Obr", "Obr", "Obr", "jméno", "100%", ""]);
});

test("links", () => {
  assert.deepEqual([openLink("Obr", false), openLink("Ruth\n", true), playerLink("Žofie M.")], ["/Obr", "/Ruth%0A?sheet=new", "/player/%C5%BDofie%20M."]);
});

test("the player is remembered in this browser", () => {
  const kept = new Map();
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  assert.deepEqual([rememberedPlayer(), homeLink()], [null, "/"]);
  rememberPlayer("Alex");
  assert.deepEqual([rememberedPlayer(), homeLink()], ["Alex", "/player/Alex"]);
  globalThis.localStorage = { getItem: () => { throw new Error("private"); }, setItem: () => { throw new Error("private"); } };
  rememberPlayer("Alex");
  assert.equal(homeLink(), "/");
  delete globalThis.localStorage;
});
