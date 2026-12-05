import { describe, expect, test } from "bun:test";
import { Fami, parse, serialize } from "../src";

const RUNS = Number(Bun.env.FAMI_FUZZ_RUNS ?? 1_000);
if (!Number.isSafeInteger(RUNS) || RUNS <= 0) {
	throw new Error("FAMI_FUZZ_RUNS must be a positive safe integer");
}

const TOKEN_CHARACTERS =
	"!#$%&'*+-.^_`|~0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
const VALUE_CHARACTERS = Array.from(
	`${TOKEN_CHARACTERS} =;,"\\%\r\n\t\0é日本語🍪`,
);

// Fixed seed makes failures reproducible; larger runs extend the same sequence.
function generator() {
	let seed = 0xfacefeed;
	function integer(limit: number): number {
		seed ^= seed << 13;
		seed ^= seed >>> 17;
		seed ^= seed << 5;
		return (seed >>> 0) % limit;
	}
	function text(maxLength: number, alphabet = VALUE_CHARACTERS): string {
		return Array.from(
			{ length: integer(maxLength + 1) },
			() => alphabet[integer(alphabet.length)],
		).join("");
	}
	return {
		text,
		name: () => `c${text(63, Array.from(TOKEN_CHARACTERS))}`,
		headers: () => Array.from({ length: integer(17) }, () => text(256)),
	};
}

describe("seeded randomized checks", () => {
	test("parse accepts generated header input without throwing", () => {
		const random = generator();
		expect(() => parse(null)).not.toThrow();
		expect(() => parse(undefined)).not.toThrow();
		for (let i = 0; i < RUNS; i++) {
			expect(() => parse(random.text(2_048))).not.toThrow();
			expect(() => parse(random.headers())).not.toThrow();
		}
	});

	test("valid names and values round-trip through serialize and parse", () => {
		const random = generator();
		for (let i = 0; i < RUNS; i++) {
			const name = random.name();
			const value = random.text(512);
			const header = serialize(name, value);
			expect(parse(header)[name]).toBe(value);
			expect(header).not.toMatch(/[\r\n;]/);
		}
	});

	test("the first duplicate cookie always wins", () => {
		const random = generator();
		for (let i = 0; i < RUNS; i++) {
			const name = random.name();
			const first = random.text(512);
			const header = `${serialize(name, first)}; ${serialize(name, random.text(512))}`;
			expect(parse(header)[name]).toBe(first);
		}
	});

	test("repeated Cookie fields behave like semicolon-joined fields", () => {
		const random = generator();
		for (let i = 0; i < RUNS; i++) {
			const headers = random.headers();
			expect(parse(headers)).toEqual(parse(headers.join("; ")));
		}
	});

	test("dangerous object property names cannot pollute prototypes", () => {
		const random = generator();
		for (let i = 0; i < RUNS; i++) {
			for (const name of ["__proto__", "constructor", "prototype"]) {
				const value = random.text(512);
				const cookies = parse(serialize(name, value));
				expect(Object.getPrototypeOf(cookies)).toBeNull();
				expect(cookies[name]).toBe(value);
			}
		}
	});

	test("signed values round-trip and signature tampering is rejected", async () => {
		const random = generator();
		const fami = new Fami({ session: { secret: "randomized-test-secret" } });
		for (let i = 0; i < RUNS; i++) {
			const value = `v${random.text(255)}`;
			const header = await fami.serialize("session", value);
			expect(await fami.parse(header).session).toBe(value);

			const signatureStart = header.lastIndexOf(".") + 1;
			const replacement = header[signatureStart] === "A" ? "B" : "A";
			const tampered =
				header.slice(0, signatureStart) +
				replacement +
				header.slice(signatureStart + 1);
			expect(await fami.parse(tampered).session).toBeUndefined();
		}
	});
});
